const express = require('express');
const { getMonitoringSummary } = require('../../controllers/global/monitoringController');

const router = express.Router();

router.get('/', getMonitoringSummary);

module.exports = router;
