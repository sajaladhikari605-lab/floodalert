const Alert = require('../../models/alertModel');
const { expireOutdatedAlerts } = require('../../services/floodAlertService');
const { getEmergencyInstructions } = require('../../services/emergencyInstructions');
const { presentAlert } = require('../../services/alertPresentation');

const buildAlertSyncMetadata = (alerts, forwardCursor, query, serverTime) => {
  const syncAlert = forwardCursor ? alerts[alerts.length - 1] : alerts[0];
  return {
    syncTimestamp: syncAlert ? syncAlert.updatedAt : query.updatedSince || serverTime,
    syncCursor: syncAlert
      ? {
        updatedSince: syncAlert.updatedAt,
        afterId: syncAlert._id.toString(),
      }
      : forwardCursor
        ? { updatedSince: query.updatedSince, afterId: query.afterId }
        : null,
  };
};

const buildAlertFilter = (query, options = {}) => {
  const filter = {};
  if (options.locationId || query.locationId) {
    filter.locationId = options.locationId || query.locationId;
  }
  if (options.activeOnly) {
    filter.status = 'active';
  } else if (query.status) {
    filter.status = query.status;
  }

  if (options.activeOnly) {
    filter.expiresAt = { $gt: options.now };
  }
  if (query.updatedSince) {
    filter.$or = query.afterId
      ? [
        { updatedAt: { $gt: query.updatedSince } },
        { updatedAt: query.updatedSince, _id: { $gt: query.afterId } },
      ]
      : [{ updatedAt: { $gt: query.updatedSince } }];
  } else if (query.beforeUpdatedAt) {
    filter.$or = [
      { updatedAt: { $lt: query.beforeUpdatedAt } },
      { updatedAt: query.beforeUpdatedAt, _id: { $lt: query.beforeId } },
    ];
  }
  return filter;
};

const listAlerts = async (req, res, { locationId, activeOnly } = {}) => {
  const query = req.validated.query;
  const now = new Date();
  await expireOutdatedAlerts(now);

  const forwardCursor = Boolean(query.updatedSince);
  const sort = forwardCursor
    ? { updatedAt: 1, _id: 1 }
    : { updatedAt: -1, _id: -1 };
  const alerts = await Alert.find(buildAlertFilter(query, { locationId, activeOnly, now }))
    .populate('locationId', 'locationName district province riverName')
    .sort(sort)
    .limit(query.limit + 1)
    .lean();
  const hasMore = alerts.length > query.limit;
  const data = alerts.slice(0, query.limit);
  const lastAlert = data[data.length - 1];
  let nextCursor = null;
  if (hasMore && lastAlert) {
    nextCursor = forwardCursor
      ? {
        updatedSince: lastAlert.updatedAt,
        afterId: lastAlert._id.toString(),
      }
      : {
        beforeUpdatedAt: lastAlert.updatedAt,
        beforeId: lastAlert._id.toString(),
      };
  }
  const syncMetadata = buildAlertSyncMetadata(data, forwardCursor, query, now);

  return res.status(200).json({
    data: data.map(presentAlert),
    meta: {
      serverTime: now,
      count: data.length,
      limit: query.limit,
      hasMore,
      nextCursor,
      ...syncMetadata,
    },
  });
};

const getAlerts = async (req, res) => listAlerts(req, res);

const getActiveAlerts = async (req, res) => listAlerts(req, res, { activeOnly: true });

const getAlertsByLocation = async (req, res) => listAlerts(
  req,
  res,
  { locationId: req.validated.params.locationId }
);

const getAlertById = async (req, res) => {
  await expireOutdatedAlerts();
  const alert = await Alert.findById(req.validated.params.alertId)
    .populate('locationId', 'locationName district province riverName')
    .lean();

  if (!alert) {
    return res.status(404).json({ message: 'Alert not found' });
  }

  return res.status(200).json({
    alert: presentAlert(alert),
    serverTime: new Date(),
  });
};

const getInstructions = (req, res) => res.status(200).json({
  ...getEmergencyInstructions(),
  serverTime: new Date(),
});

module.exports = {
  getAlerts,
  getActiveAlerts,
  getAlertsByLocation,
  getAlertById,
  getInstructions,
  buildAlertSyncMetadata,
};
