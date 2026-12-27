const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { createReport, synchronizeReports } = require('../../controllers/user/reportController');
const { authenticate } = require('../../middleware/authMiddleware');
const validateRequest = require('../../middleware/validateRequest');
const { createReportSchema, syncReportsSchema } = require('../../validation/reportSchemas');

const router = express.Router();

const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many report submissions. Try again later.' },
});

router.post(
  '/',
  authenticate,
  reportLimiter,
  validateRequest(createReportSchema),
  createReport
);
router.post(
  '/sync',
  authenticate,
  reportLimiter,
  validateRequest(syncReportsSchema),
  synchronizeReports
);

module.exports = router;
