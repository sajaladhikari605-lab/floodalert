const { z } = require('zod');

const objectId = z.string()
  .regex(/^[a-f\d]{24}$/i, 'A valid MongoDB ID is required')
  .transform((value) => value.toLowerCase());
const clientMessageId = z.string().uuid().transform((value) => value.toLowerCase());

const chatMessageInputSchema = z.object({
  conversationId: objectId,
  clientMessageId,
  messageType: z.enum(['text']).default('text'),
  messageContent: z.string().trim().min(1).max(5000),
  guestId: z.string().uuid().transform((value) => value.toLowerCase()).optional(),
  guestName: z.string().trim().min(1).max(40).optional(),
}).strict().superRefine((message, context) => {
  if (message.guestName && !message.guestId) {
    context.addIssue({
      code: 'custom',
      path: ['guestId'],
      message: 'A guest identity is required with a guest name',
    });
  }
});

const sendMessageSchema = chatMessageInputSchema;

const syncMessagesSchema = z.object({
  messages: z.array(chatMessageInputSchema).min(1).max(100),
}).strict().superRefine(({ messages }, context) => {
  const seenIds = new Set();
  messages.forEach((message, index) => {
    if (seenIds.has(message.clientMessageId)) {
      context.addIssue({
        code: 'custom',
        path: ['messages', index, 'clientMessageId'],
        message: 'Each clientMessageId must be unique in a sync request',
      });
    }
    seenIds.add(message.clientMessageId);
  });
});

const conversationListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  updatedSince: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  beforeId: objectId.optional(),
}).strict();

const messageListParamsSchema = z.object({
  conversationId: objectId,
}).strict();

const messageListQuerySchema = z.object({
  after: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  afterMessageId: objectId.optional(),
  beforeMessageId: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
}).strict().superRefine((query, context) => {
  const cursorCount = [query.after, query.afterMessageId, query.beforeMessageId]
    .filter(Boolean)
    .length;
  if (cursorCount > 1) {
    context.addIssue({
      code: 'custom',
      path: ['after'],
      message: 'Use only one message cursor at a time',
    });
  }
});

module.exports = {
  sendMessageSchema,
  syncMessagesSchema,
  conversationListQuerySchema,
  messageListParamsSchema,
  messageListQuerySchema,
};
