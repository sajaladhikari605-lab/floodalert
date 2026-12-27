const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  getConversations,
  getConversationMessages,
  sendMessage,
  synchronizeMessages,
} = require('../../controllers/user/chatController');
const { optionalAuthenticate } = require('../../middleware/authMiddleware');
const validateRequest = require('../../middleware/validateRequest');
const {
  sendMessageSchema,
  syncMessagesSchema,
  conversationListQuerySchema,
  messageListParamsSchema,
  messageListQuerySchema,
} = require('../../validation/chatSchemas');

const router = express.Router();

const messageLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many chat requests. Try again later.' },
});

const syncLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many chat synchronization requests. Try again later.' },
});

const guestMessageLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => Boolean(req.user),
  message: { message: 'Guest chat is temporarily rate-limited. Try again later.' },
});

const readLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many chat requests. Try again later.' },
});

router.use(optionalAuthenticate);
router.get('/conversations', readLimiter, validateRequest(conversationListQuerySchema, 'query'), getConversations);
router.post('/send', messageLimiter, guestMessageLimiter, validateRequest(sendMessageSchema), sendMessage);
router.post('/sync', syncLimiter, guestMessageLimiter, validateRequest(syncMessagesSchema), synchronizeMessages);
router.get(
  '/:conversationId/messages',
  readLimiter,
  validateRequest(messageListParamsSchema, 'params'),
  validateRequest(messageListQuerySchema, 'query'),
  getConversationMessages
);
module.exports = router;
