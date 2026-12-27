const { getPublicMonitoringSummary } = require('../../services/publicMonitoringService');

const getMonitoringSummary = async (req, res) => (
  res.status(200).json(await getPublicMonitoringSummary())
);

module.exports = {
  getMonitoringSummary,
};
