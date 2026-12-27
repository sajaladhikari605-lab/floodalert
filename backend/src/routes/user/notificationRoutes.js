const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  listSubscriptions,
  updateSubscription,
  removeSubscription,
} = require('../../controllers/user/notificationController');
const { authenticate } = require('../../middleware/authMiddleware');
const validateRequest = require('../../middleware/validateRequest');
const {
  updateNotificationSubscriptionSchema,
  locationIdParamsSchema,
} = require('../../validation/notificationSchemas');

const router = express.Router();
const subscriptionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many notification preference changes. Try again later.' },
});

router.use(authenticate);
router.get('/locations', listSubscriptions);
router.put(
  '/locations/:locationId',
  subscriptionLimiter,
  validateRequest(locationIdParamsSchema, 'params'),
  validateRequest(updateNotificationSubscriptionSchema),
  updateSubscription
);
router.delete(
  '/locations/:locationId',
  subscriptionLimiter,
  validateRequest(locationIdParamsSchema, 'params'),
  removeSubscription
);

module.exports = router;
