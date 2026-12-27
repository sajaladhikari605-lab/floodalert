const {
  getConversations: getConversationsService,
  getConversationMessages: getConversationMessagesService,
  submitMessage,
  syncMessages: syncMessagesService,
} = require('../../services/chatService');

const getConversations = async (req, res) => {
  const result = await getConversationsService(req.user?.id, req.validated.query);
  return res.status(200).json(result);
};

const getConversationMessages = async (req, res) => {
  const result = await getConversationMessagesService(
    req.user?.id,
    req.validated.params.conversationId,
    req.validated.query
  );
  return res.status(200).json(result);
};

const sendMessage = async (req, res) => {
  const result = await submitMessage(req.user?.id, req.body);
  return res.status(result.status === 'created' ? 201 : 200).json({
    message: result.status === 'created' ? 'Message sent' : 'Message was already synchronized',
    chatMessage: result.message,
    serverTime: new Date(),
  });
};

const synchronizeMessages = async (req, res) => {
  const result = await syncMessagesService(req.user?.id, req.body.messages);
  return res.status(200).json(result);
};

module.exports = {
  getConversations,
  getConversationMessages,
  sendMessage,
  synchronizeMessages,
};
