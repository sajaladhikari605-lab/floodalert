const Alert = require('../models/alertModel');
const AuditLog = require('../models/auditLogModel');
const Location = require('../models/locationModel');
const NotificationDelivery = require('../models/notificationDeliveryModel');
const Reading = require('../models/readingModel');
const Report = require('../models/reportModel');
const User = require('../models/userModel');
const {
  EMERGENCY_INSTRUCTIONS,
  expireOutdatedAlerts,
} = require('./floodAlertService');
const { recordAdminAction } = require('./auditLogService');
const { notifyLocationAlert } = require('./realtimeNotificationService');
const { presentAlert } = require('./alertPresentation');

const serviceError = (statusCode, code, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const listWithCursor = async ({
  model,
  filter,
  limit,
  beforeId,
  dateField,
  populate,
}) => {
  let cursorFilter = filter;
  if (beforeId) {
    const cursor = await model.findOne({ ...filter, _id: beforeId })
      .select(`_id ${dateField}`)
      .lean();
    if (!cursor) {
      throw serviceError(404, 'CURSOR_UNAVAILABLE', 'Page cursor is not available for this result set');
    }
    cursorFilter = {
      ...filter,
      $or: [
        { [dateField]: { $lt: cursor[dateField] } },
        { [dateField]: cursor[dateField], _id: { $lt: cursor._id } },
      ],
    };
  }

  let query = model.find(cursorFilter)
    .sort({ [dateField]: -1, _id: -1 })
    .limit(limit + 1);
  if (populate) {
    query = query.populate(populate);
  }
  const rows = await query.lean();
  const hasMore = rows.length > limit;
  const data = rows.slice(0, limit);
  return {
    data,
    hasMore,
    nextBeforeId: hasMore && data.length ? data[data.length - 1]._id.toString() : null,
  };
};

const getOverview = async () => {
  const [
    users,
    verifiedUsers,
    monitoredLocations,
    pendingReports,
    activeAlerts,
    readingsLast24Hours,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isVerified: true }),
    Location.countDocuments({ monitored: true }),
    Report.countDocuments({ verificationStatus: 'pending' }),
    Alert.countDocuments({ status: 'active', expiresAt: { $gt: new Date() } }),
    Reading.countDocuments({ recordedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }),
  ]);

  return {
    users,
    verifiedUsers,
    monitoredLocations,
    pendingReports,
    activeAlerts,
    readingsLast24Hours,
    generatedAt: new Date(),
  };
};

const listUsers = async ({ userRole, isVerified, limit, beforeId }) => {
  const filter = {};
  if (userRole) filter.userRole = userRole;
  if (isVerified !== undefined) filter.isVerified = isVerified;
  const page = await listWithCursor({
    model: User,
    filter,
    limit,
    beforeId,
    dateField: 'createdAt',
  });
  return {
    ...page,
    data: page.data.map((user) => ({
      _id: user._id,
      userName: user.userName,
      userEmail: user.userEmail,
      userPhoneNumber: user.userPhoneNumber,
      userAddress: user.userAddress,
      userRole: user.userRole,
      isVerified: user.isVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    })),
    serverTime: new Date(),
  };
};

const listLocations = async ({ province, district, monitored, limit, beforeId }) => {
  const filter = {};
  if (province) filter.province = province;
  if (district) filter.district = district;
  if (monitored !== undefined) filter.monitored = monitored;
  const page = await listWithCursor({
    model: Location,
    filter,
    limit,
    beforeId,
    dateField: 'createdAt',
  });
  return { ...page, serverTime: new Date() };
};

const createLocation = async (actorId, input) => {
  const location = await Location.create(input);
  await recordAdminAction({
    actorId,
    action: 'location.created',
    targetType: 'location',
    targetId: location._id,
    details: { changedFields: Object.keys(input) },
  });
  return location;
};

const updateLocation = async (actorId, locationId, input) => {
  const location = await Location.findById(locationId);
  if (!location) {
    throw serviceError(404, 'LOCATION_NOT_FOUND', 'Location not found');
  }

  const changedFields = [];
  for (const [field, value] of Object.entries(input)) {
    if (location[field] !== value) {
      location[field] = value;
      changedFields.push(field);
    }
  }
  if (changedFields.length) {
    await location.save();
    await recordAdminAction({
      actorId,
      action: 'location.updated',
      targetType: 'location',
      targetId: location._id,
      details: { changedFields },
    });
  }
  return location;
};

const listReports = async ({ verificationStatus, reportType, limit, beforeId }) => {
  const filter = {};
  if (verificationStatus) filter.verificationStatus = verificationStatus;
  if (reportType) filter.reportType = reportType;
  const page = await listWithCursor({
    model: Report,
    filter,
    limit,
    beforeId,
    dateField: 'createdAt',
    populate: { path: 'userId', select: 'userName userEmail' },
  });
  return { ...page, serverTime: new Date() };
};

const reviewReport = async (actorId, reportId, verificationStatus) => {
  const report = await Report.findById(reportId);
  if (!report) {
    throw serviceError(404, 'REPORT_NOT_FOUND', 'Report not found');
  }
  if (report.reportType === 'sos') {
    throw serviceError(409, 'SOS_REQUIRES_RESOLUTION', 'SOS reports must be resolved, not reviewed');
  }
  const fromStatus = report.verificationStatus;
  if (fromStatus !== verificationStatus) {
    report.verificationStatus = verificationStatus;
    await report.save();
    await recordAdminAction({
      actorId,
      action: 'report.reviewed',
      targetType: 'report',
      targetId: report._id,
      details: { fromStatus, toStatus: verificationStatus },
    });
  }
  return report;
};

const listReadings = async ({
  locationId,
  recordedAfter,
  recordedBefore,
  limit,
  beforeId,
}) => {
  const filter = {};
  if (locationId) filter.locationId = locationId;
  if (recordedAfter || recordedBefore) {
    filter.recordedAt = {};
    if (recordedAfter) filter.recordedAt.$gte = recordedAfter;
    if (recordedBefore) filter.recordedAt.$lt = recordedBefore;
  }
  const page = await listWithCursor({
    model: Reading,
    filter,
    limit,
    beforeId,
    dateField: 'recordedAt',
    populate: { path: 'locationId', select: 'locationName district province riverName' },
  });
  return { ...page, serverTime: new Date() };
};

const listAlerts = async ({ status, locationId, limit, beforeId }) => {
  const now = new Date();
  await expireOutdatedAlerts(now);
  const filter = {};
  if (status) filter.status = status;
  if (locationId) filter.locationId = locationId;
  const page = await listWithCursor({
    model: Alert,
    filter,
    limit,
    beforeId,
    dateField: 'updatedAt',
    populate: { path: 'locationId', select: 'locationName district province riverName' },
  });
  return {
    ...page,
    data: page.data.map(presentAlert),
    serverTime: now,
  };
};

const createAlert = async (actorId, input) => {
  const location = await Location.findById(input.locationId);
  if (!location) {
    throw serviceError(404, 'LOCATION_NOT_FOUND', 'Location not found');
  }

  const generatedAt = new Date();
  const alert = await Alert.create({
    title: input.title,
    description: input.description,
    locationId: location._id,
    severity: input.severity,
    status: 'active',
    source: 'admin',
    generatedAt,
    expiresAt: new Date(generatedAt.getTime() + input.expiresInHours * 60 * 60 * 1000),
    safetyInstructions: input.safetyInstructions || EMERGENCY_INSTRUCTIONS,
  });
  await recordAdminAction({
    actorId,
    action: 'alert.created',
    targetType: 'alert',
    targetId: alert._id,
    details: { changedFields: ['title', 'description', 'locationId', 'severity', 'expiresAt'] },
  });
  notifyLocationAlert({
    ...alert.toObject(),
    locationId: {
      _id: location._id,
      locationName: location.locationName,
      district: location.district,
      province: location.province,
      riverName: location.riverName,
    },
  }, 'alert:created');
  return alert;
};

const resolveAlert = async (actorId, alertId, reason) => {
  const alert = await Alert.findById(alertId);
  if (!alert) {
    throw serviceError(404, 'ALERT_NOT_FOUND', 'Alert not found');
  }
  if (alert.status !== 'active') {
    throw serviceError(409, 'ALERT_NOT_ACTIVE', 'Only active alerts can be resolved');
  }

  const now = new Date();
  alert.status = 'resolved';
  alert.resolvedAt = now;
  await alert.save();
  await recordAdminAction({
    actorId,
    action: 'alert.resolved',
    targetType: 'alert',
    targetId: alert._id,
    details: { fromStatus: 'active', toStatus: 'resolved', reason },
  });
  notifyLocationAlert(alert, 'alert:resolved');
  return alert;
};

const correctAlert = async (actorId, alertId, correctionFields) => {
  const alert = await Alert.findById(alertId);
  if (!alert) {
    throw serviceError(404, 'ALERT_NOT_FOUND', 'Alert not found');
  }

  const priorCorrection = alert.adminCorrection
    ? alert.adminCorrection.toObject()
    : {};
  const changedFields = Object.entries(correctionFields)
    .filter(([field, value]) => JSON.stringify(priorCorrection[field]) !== JSON.stringify(value))
    .map(([field]) => field);
  if (changedFields.length === 0) {
    return alert;
  }
  alert.adminCorrection = {
    ...priorCorrection,
    ...correctionFields,
    correctedBy: actorId,
    correctedAt: new Date(),
  };
  await alert.save();
  await recordAdminAction({
    actorId,
    action: 'alert.corrected',
    targetType: 'alert',
    targetId: alert._id,
    details: { changedFields },
  });
  notifyLocationAlert(alert, 'alert:updated');
  return alert;
};

const listActivity = async ({ targetType, limit, beforeId }) => {
  const filter = {};
  if (targetType) filter.targetType = targetType;
  const page = await listWithCursor({
    model: AuditLog,
    filter,
    limit,
    beforeId,
    dateField: 'createdAt',
    populate: { path: 'actorId', select: 'userName' },
  });
  return { ...page, serverTime: new Date() };
};

const listNotificationDeliveries = async ({ channel, status, limit, beforeId }) => {
  const filter = {};
  if (channel) filter.channel = channel;
  if (status) filter.status = status;
  const page = await listWithCursor({
    model: NotificationDelivery,
    filter,
    limit,
    beforeId,
    dateField: 'createdAt',
    populate: { path: 'userId', select: 'userName' },
  });
  return { ...page, serverTime: new Date() };
};

module.exports = {
  getOverview,
  listUsers,
  listLocations,
  createLocation,
  updateLocation,
  listReports,
  reviewReport,
  listReadings,
  listAlerts,
  createAlert,
  resolveAlert,
  correctAlert,
  listActivity,
  listNotificationDeliveries,
};
