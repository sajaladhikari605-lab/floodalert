const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  createReport,
  synchronizeReports,
  createSos,
  getActiveSosReport,
  updateSosReportLocation,
  resolveUserSos,
} = require('../../controllers/user/reportController');
const { authenticate } = require('../../middleware/authMiddleware');
const validateRequest = require('../../middleware/validateRequest');
const {
  createReportSchema,
  syncReportsSchema,
  sosLocationSchema,
  sosReportIdParamsSchema,
} = require('../../validation/reportSchemas');

const router = express.Router();

const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many report submissions. Try again later.' },
});

const sosLocationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many SOS location updates. Try again later.' },
});

router.post(
  '/',
  authenticate,
  reportLimiter,
  validateRequest(createReportSchema),
  createReport
);
router.post(
  '/sos',
  authenticate,
  reportLimiter,
  validateRequest(sosLocationSchema),
  createSos
);
router.get('/sos/active', authenticate, getActiveSosReport);
router.put(
  '/sos/:reportId/location',
  authenticate,
  sosLocationLimiter,
  validateRequest(sosReportIdParamsSchema, 'params'),
  validateRequest(sosLocationSchema),
  updateSosReportLocation
);
router.put(
  '/sos/:reportId/resolve',
  authenticate,
  reportLimiter,
  validateRequest(sosReportIdParamsSchema, 'params'),
  resolveUserSos
);
router.post(
  '/sync',
  authenticate,
  reportLimiter,
  validateRequest(syncReportsSchema),
  synchronizeReports
);

module.exports = router;
