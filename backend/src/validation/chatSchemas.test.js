const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sendMessageSchema,
  syncMessagesSchema,
  messageListQuerySchema,
} = require('./chatSchemas');

const conversationId = '64b000000000000000000001';
const clientMessageId = 'd2719d6a-7d8e-4e50-9bb1-cc561778839f';
const otherClientMessageId = 'd2719d6a-7d8e-4e50-9bb1-cc561778839e';

test('chat messages reject client-supplied sender identity and malformed content', () => {
  const validMessage = {
    conversationId,
    clientMessageId,
    messageType: 'text',
    messageContent: 'Water is rising near the bridge.',
  };
  assert.equal(sendMessageSchema.safeParse(validMessage).success, true);
  assert.equal(sendMessageSchema.safeParse({ ...validMessage, senderId: conversationId }).success, false);
  assert.equal(sendMessageSchema.safeParse({ ...validMessage, messageContent: '  ' }).success, false);
});

test('guest chat identity accepts a bounded display name and rejects a name without its guest ID', () => {
  const guestMessage = {
    conversationId,
    clientMessageId,
    messageType: 'text',
    messageContent: 'Water is rising near the bridge.',
    guestId: '4e9b37c0-7c89-41d5-93a5-0123456789ab',
    guestName: 'Nearby resident',
  };
  assert.equal(sendMessageSchema.safeParse(guestMessage).success, true);
  assert.equal(sendMessageSchema.safeParse({ ...guestMessage, guestId: undefined }).success, false);
  assert.equal(sendMessageSchema.safeParse({ ...guestMessage, guestName: 'x'.repeat(41) }).success, false);
});

test('message sync rejects duplicate client IDs and mixed retrieval cursors', () => {
  const message = {
    conversationId,
    clientMessageId,
    messageType: 'text',
    messageContent: 'Report one.',
  };
  assert.equal(syncMessagesSchema.safeParse({
    messages: [message, { ...message, messageContent: 'Report two.' }],
  }).success, false);
  assert.equal(messageListQuerySchema.safeParse({
    after: '2026-12-25T00:00:00.000Z',
    beforeMessageId: conversationId,
  }).success, false);
  assert.equal(syncMessagesSchema.safeParse({
    messages: [message, { ...message, clientMessageId: otherClientMessageId }],
  }).success, true);
});
