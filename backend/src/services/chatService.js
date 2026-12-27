const Conversation = require('../models/conversationModel');
const Message = require('../models/messageModel');
const { notifyPublicChatMessage } = require('./realtimeNotificationService');

const serviceError = (statusCode, code, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const populateConversation = (query) => query
  .populate('participants', 'userName')
  .populate({
    path: 'lastMessage',
    select: 'messageType messageContent senderId sentAt',
    populate: { path: 'senderId', select: 'userName' },
  })
  .lean();

const getPublicConversation = async () => {
  const existing = await Conversation.findOne({ type: 'public' });
  if (existing) return existing;

  try {
    return await Conversation.create({
      type: 'public',
      title: 'Emergency chat',
      participants: [],
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const concurrentRoom = await Conversation.findOne({ type: 'public' });
    if (!concurrentRoom) throw error;
    return concurrentRoom;
  }
};

const getConversations = async () => {
  const conversation = await getPublicConversation();
  const populated = await populateConversation(Conversation.findById(conversation._id));
  return {
    conversations: populated ? [populated] : [],
    hasMore: false,
    nextBeforeId: null,
    syncedAt: new Date(),
  };
};

const findPublicConversation = async (conversationId) => {
  const conversation = await Conversation.findOne({
    _id: conversationId,
    type: 'public',
  }).select('_id participants type').lean();
  if (!conversation) {
    throw serviceError(404, 'CONVERSATION_UNAVAILABLE', 'Emergency chat is unavailable');
  }
  return conversation;
};

const getMessageCursor = async (conversationId, messageId) => {
  const cursor = await Message.findOne({ _id: messageId, conversationId })
    .select('_id sentAt')
    .lean();
  if (!cursor) {
    throw serviceError(404, 'MESSAGE_CURSOR_UNAVAILABLE', 'Message cursor not found in this conversation');
  }
  return cursor;
};

const getMessagesForConversation = async (conversationId, query) => {
  const filter = { conversationId };
  let sort = { sentAt: -1, _id: -1 };
  let olderMessages = true;
  if (query.afterMessageId) {
    const cursor = await getMessageCursor(conversationId, query.afterMessageId);
    filter.$or = [
      { sentAt: { $gt: cursor.sentAt } },
      { sentAt: cursor.sentAt, _id: { $gt: cursor._id } },
    ];
    sort = { sentAt: 1, _id: 1 };
    olderMessages = false;
  } else if (query.after) {
    filter.sentAt = { $gt: query.after };
    sort = { sentAt: 1, _id: 1 };
    olderMessages = false;
  } else if (query.beforeMessageId) {
    const cursor = await getMessageCursor(conversationId, query.beforeMessageId);
    filter.$or = [
      { sentAt: { $lt: cursor.sentAt } },
      { sentAt: cursor.sentAt, _id: { $lt: cursor._id } },
    ];
  }

  let messages = await Message.find(filter)
    .sort(sort)
    .limit(query.limit + 1)
    .populate('senderId', 'userName')
    .lean();
  const hasMore = messages.length > query.limit;
  if (hasMore) {
    messages.pop();
  }
  if (sort.sentAt < 0) {
    messages = messages.reverse();
  }

  return {
    messages,
    hasMore,
    nextAfterMessageId: messages.length
      ? messages[messages.length - 1]._id.toString()
      : null,
    nextBeforeMessageId: hasMore && olderMessages && messages.length
      ? messages[0]._id.toString()
      : null,
    serverTime: new Date(),
  };
};

const populateMessageSender = (messageId) => Message.findById(messageId)
  .populate('senderId', 'userName')
  .lean();

const getConversationMessages = async (userId, conversationId, query) => {
  await findPublicConversation(conversationId);
  return getMessagesForConversation(conversationId, query);
};

const getSenderIdentity = (userId, input) => {
  if (userId) return { senderId: userId };
  if (!input.guestId) {
    throw serviceError(400, 'GUEST_ID_REQUIRED', 'A guest chat identity is required');
  }
  return {
    guestId: input.guestId,
    guestName: input.guestName || 'Guest',
  };
};

const getSenderFilter = (identity) => (
  identity.senderId ? { senderId: identity.senderId } : { guestId: identity.guestId }
);

const classifyDuplicateMessage = (existing, identity, input) => {
  const senderMatches = identity.senderId
    ? existing.senderId?.toString() === identity.senderId
    : existing.guestId === identity.guestId;
  const matches = existing.conversationId.toString() === input.conversationId
    && senderMatches
    && existing.messageType === input.messageType
    && existing.messageContent === input.messageContent;
  if (!matches) {
    throw serviceError(409, 'CLIENT_MESSAGE_ID_CONFLICT', 'clientMessageId was already used for different message content');
  }
  return existing;
};

const updateConversationLatestMessage = async (conversationId, message) => {
  await Conversation.updateOne(
    {
      _id: conversationId,
      $or: [
        { lastMessageAt: { $exists: false } },
        { lastMessageAt: null },
        { lastMessageAt: { $lt: message.sentAt } },
        {
          lastMessageAt: message.sentAt,
          $or: [
            { lastMessage: { $lt: message._id } },
            { lastMessage: { $exists: false } },
            { lastMessage: null },
          ],
        },
      ],
    },
    { $set: { lastMessage: message._id, lastMessageAt: message.sentAt } }
  );
};

const submitMessage = async (userId, input) => {
  const conversation = await findPublicConversation(input.conversationId);
  const identity = getSenderIdentity(userId, input);
  const senderFilter = getSenderFilter(identity);
  const existing = await Message.findOne({
    ...senderFilter,
    clientMessageId: input.clientMessageId,
  }).select('+guestId').lean();
  if (existing) {
    const message = classifyDuplicateMessage(existing, identity, input);
    await updateConversationLatestMessage(conversation._id, message);
    return { message: await populateMessageSender(message._id), status: 'duplicate' };
  }

  let message;
  try {
    message = await Message.create({
      conversationId: conversation._id,
      ...identity,
      clientMessageId: input.clientMessageId,
      messageType: input.messageType,
      messageContent: input.messageContent,
      receipts: [],
      syncStatus: 'synced',
    });
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
    const duplicate = await Message.findOne({
      ...senderFilter,
      clientMessageId: input.clientMessageId,
    }).select('+guestId').lean();
    if (!duplicate) {
      throw error;
    }
    message = classifyDuplicateMessage(duplicate, identity, input);
    await updateConversationLatestMessage(conversation._id, message);
    return { message: await populateMessageSender(message._id), status: 'duplicate' };
  }

  await updateConversationLatestMessage(conversation._id, message);
  const populatedMessage = await populateMessageSender(message._id);
  notifyPublicChatMessage(populatedMessage);
  return { message: populatedMessage, status: 'created' };
};

const syncMessages = async (userId, inputs) => {
  const results = [];
  for (const input of inputs) {
    try {
      const result = await submitMessage(userId, input);
      results.push({
        clientMessageId: input.clientMessageId,
        messageId: result.message._id.toString(),
        status: result.status,
        sentAt: result.message.sentAt,
      });
    } catch (error) {
      if (error.code === 'CONVERSATION_UNAVAILABLE') {
        results.push({
          clientMessageId: input.clientMessageId,
          status: 'rejected',
          reason: 'conversation_unavailable',
        });
        continue;
      }
      if (error.code === 'CLIENT_MESSAGE_ID_CONFLICT') {
        results.push({
          clientMessageId: input.clientMessageId,
          status: 'conflict',
          reason: 'client_message_id_reused',
        });
        continue;
      }
      throw error;
    }
  }

  return {
    syncedAt: new Date(),
    createdCount: results.filter((result) => result.status === 'created').length,
    duplicateCount: results.filter((result) => result.status === 'duplicate').length,
    conflictCount: results.filter((result) => result.status === 'conflict').length,
    rejectedCount: results.filter((result) => result.status === 'rejected').length,
    results,
  };
};

module.exports = {
  getConversations,
  getConversationMessages,
  submitMessage,
  syncMessages,
};
