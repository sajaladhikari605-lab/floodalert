const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const mongoose = require('mongoose');

const conversationModelPath = require.resolve('../models/conversationModel');
const messageModelPath = require.resolve('../models/messageModel');
const realtimeServicePath = require.resolve('./realtimeNotificationService');
const chatServicePath = require.resolve('./chatService');

const createMockModule = (filename, exports) => {
  const mock = new Module(filename);
  mock.filename = filename;
  mock.loaded = true;
  mock.exports = exports;
  return mock;
};

test('guest messages are stored under a guest identity and retries are idempotent', async (context) => {
  const originals = new Map([
    [conversationModelPath, require.cache[conversationModelPath]],
    [messageModelPath, require.cache[messageModelPath]],
    [realtimeServicePath, require.cache[realtimeServicePath]],
    [chatServicePath, require.cache[chatServicePath]],
  ]);
  const conversationId = new mongoose.Types.ObjectId();
  const messages = new Map();
  let notifications = 0;
  const conversation = {
    findOne: () => ({
      select() { return this; },
      lean: async () => ({ _id: conversationId, type: 'public', participants: [] }),
    }),
    updateOne: async () => ({ modifiedCount: 1 }),
  };
  const message = {
    findOne: (filter) => ({
      select() { return this; },
      lean: async () => messages.get(`${filter.guestId}:${filter.clientMessageId}`) || null,
    }),
    create: async (input) => {
      const record = {
        ...input,
        _id: new mongoose.Types.ObjectId(),
        sentAt: new Date(),
      };
      messages.set(`${input.guestId}:${input.clientMessageId}`, record);
      return record;
    },
    findById: (id) => ({
      populate() { return this; },
      lean: async () => {
        const record = [...messages.values()].find((item) => item._id.toString() === id.toString());
        if (!record) return record;
        const { guestId, ...publicRecord } = record;
        return publicRecord;
      },
    }),
  };

  require.cache[conversationModelPath] = createMockModule(conversationModelPath, conversation);
  require.cache[messageModelPath] = createMockModule(messageModelPath, message);
  require.cache[realtimeServicePath] = createMockModule(realtimeServicePath, {
    notifyPublicChatMessage: () => { notifications += 1; },
  });
  delete require.cache[chatServicePath];
  const { submitMessage } = require('./chatService');

  context.after(() => {
    for (const [filename, original] of originals) {
      if (original) require.cache[filename] = original;
      else delete require.cache[filename];
    }
  });

  const input = {
    conversationId: conversationId.toString(),
    clientMessageId: 'd2719d6a-7d8e-4e50-9bb1-cc561778839f',
    messageType: 'text',
    messageContent: 'Water is rising near the bridge.',
    guestId: '4e9b37c0-7c89-41d5-93a5-0123456789ab',
    guestName: 'Nearby resident',
  };

  const first = await submitMessage(undefined, input);
  const replay = await submitMessage(undefined, input);

  assert.equal(first.status, 'created');
  assert.equal(first.message.senderId, undefined);
  assert.equal(first.message.guestId, undefined);
  assert.equal(first.message.guestName, input.guestName);
  assert.equal(replay.status, 'duplicate');
  assert.equal(messages.size, 1);
  assert.equal(notifications, 1);
  await assert.rejects(
    submitMessage(undefined, { ...input, guestId: undefined }),
    (error) => error.code === 'GUEST_ID_REQUIRED'
  );
});
