const express = require('express');
const { listLocations, getLocation } = require('../../controllers/global/locationController');
const validateRequest = require('../../middleware/validateRequest');
const {
  locationListQuerySchema,
  locationIdParamsSchema,
} = require('../../validation/locationSchemas');

const router = express.Router();

router.get('/', validateRequest(locationListQuerySchema, 'query'), listLocations);
router.get('/:locationId', validateRequest(locationIdParamsSchema, 'params'), getLocation);

module.exports = router;
