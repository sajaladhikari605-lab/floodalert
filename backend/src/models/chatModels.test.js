const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Conversation = require('./conversationModel');
const Message = require('./messageModel');

test('the shared emergency room has no participant list and messages validate', async () => {
  const senderId = new mongoose.Types.ObjectId();
  const recipientId = new mongoose.Types.ObjectId();
  const conversation = new Conversation({
    type: 'public',
    title: 'Emergency chat',
    participants: [],
  });
  await assert.doesNotReject(conversation.validate());

  conversation.participants.push(recipientId);
  await assert.rejects(conversation.validate(), (error) => Boolean(error.errors.participants));

  const message = new Message({
    conversationId: new mongoose.Types.ObjectId(),
    senderId,
    messageType: 'text',
    messageContent: 'Test message',
    clientMessageId: 'd2719d6a-7d8e-4e50-9bb1-cc561778839f',
    receipts: [{ userId: recipientId }],
  });
  await assert.doesNotReject(message.validate());

  const guestMessage = new Message({
    conversationId: new mongoose.Types.ObjectId(),
    guestId: '4e9b37c0-7c89-41d5-93a5-0123456789ab',
    guestName: 'Nearby resident',
    messageContent: 'Water is rising near the bridge.',
    clientMessageId: 'd2719d6a-7d8e-4e50-9bb1-cc561778839f',
  });
  await assert.doesNotReject(guestMessage.validate());
  guestMessage.senderId = senderId;
  await assert.rejects(guestMessage.validate(), (error) => Boolean(error.errors.senderId));
});
