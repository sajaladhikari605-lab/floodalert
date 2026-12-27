const express = require('express');
const {
  getAlerts,
  getActiveAlerts,
  getAlertsByLocation,
  getAlertById,
  getInstructions,
} = require('../../controllers/global/alertController');
const validateRequest = require('../../middleware/validateRequest');
const {
  alertIdParamsSchema,
  locationIdParamsSchema,
  alertQuerySchema,
  activeAlertQuerySchema,
} = require('../../validation/alertSchemas');

const router = express.Router();

router.get('/', validateRequest(alertQuerySchema, 'query'), getAlerts);
router.get('/active', validateRequest(activeAlertQuerySchema, 'query'), getActiveAlerts);
router.get('/instructions', getInstructions);
router.get(
  '/location/:locationId',
  validateRequest(locationIdParamsSchema, 'params'),
  validateRequest(alertQuerySchema, 'query'),
  getAlertsByLocation
);
router.get(
  '/:alertId',
  validateRequest(alertIdParamsSchema, 'params'),
  getAlertById
);

module.exports = router;
