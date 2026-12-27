const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  getOverview,
  listUsers,
  listLocations,
  createLocation,
  updateLocation,
  listReports,
  reviewReport,
  resolveSosReport,
  listReadings,
  listAlerts,
  createAlert,
  resolveAlert,
  correctAlert,
  listActivity,
  listNotificationDeliveries,
} = require('../../controllers/admin/adminController');
const { authenticate, authorizeRoles } = require('../../middleware/authMiddleware');
const validateRequest = require('../../middleware/validateRequest');
const {
  createLocationSchema,
  updateLocationSchema,
  usersQuerySchema,
  locationsQuerySchema,
  reportsQuerySchema,
  reportReviewSchema,
  resolveSosSchema,
  readingsQuerySchema,
  alertsQuerySchema,
  createAlertSchema,
  reportIdParamsSchema,
  locationIdParamsSchema,
  alertIdParamsSchema,
  resolveAlertSchema,
  correctAlertSchema,
  activityQuerySchema,
  notificationDeliveriesQuerySchema,
} = require('../../validation/adminSchemas');

const router = express.Router();

const adminWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many administrative changes. Try again later.' },
});

router.use(authenticate, authorizeRoles('admin'));
router.get('/overview', getOverview);
router.get('/users', validateRequest(usersQuerySchema, 'query'), listUsers);
router.get('/locations', validateRequest(locationsQuerySchema, 'query'), listLocations);
router.post(
  '/locations',
  adminWriteLimiter,
  validateRequest(createLocationSchema),
  createLocation
);
router.put(
  '/locations/:locationId',
  adminWriteLimiter,
  validateRequest(locationIdParamsSchema, 'params'),
  validateRequest(updateLocationSchema),
  updateLocation
);
router.get('/reports', validateRequest(reportsQuerySchema, 'query'), listReports);
router.put(
  '/reports/:reportId/review',
  adminWriteLimiter,
  validateRequest(reportIdParamsSchema, 'params'),
  validateRequest(reportReviewSchema),
  reviewReport
);
router.put(
  '/reports/:reportId/sos/resolve',
  adminWriteLimiter,
  validateRequest(reportIdParamsSchema, 'params'),
  validateRequest(resolveSosSchema),
  resolveSosReport
);
router.get('/readings', validateRequest(readingsQuerySchema, 'query'), listReadings);
router.get('/alerts', validateRequest(alertsQuerySchema, 'query'), listAlerts);
router.post(
  '/alerts',
  adminWriteLimiter,
  validateRequest(createAlertSchema),
  createAlert
);
router.put(
  '/alerts/:alertId/resolve',
  adminWriteLimiter,
  validateRequest(alertIdParamsSchema, 'params'),
  validateRequest(resolveAlertSchema),
  resolveAlert
);
router.put(
  '/alerts/:alertId/correction',
  adminWriteLimiter,
  validateRequest(alertIdParamsSchema, 'params'),
  validateRequest(correctAlertSchema),
  correctAlert
);
router.get('/activity', validateRequest(activityQuerySchema, 'query'), listActivity);
router.get(
  '/notification-deliveries',
  validateRequest(notificationDeliveriesQuerySchema, 'query'),
  listNotificationDeliveries
);
module.exports = router;
