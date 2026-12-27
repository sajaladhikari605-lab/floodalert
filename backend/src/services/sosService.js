const { randomUUID } = require('node:crypto');
const Report = require('../models/reportModel');
const { recordAdminAction } = require('./auditLogService');
const {
  notifyAdminsOfReport,
  notifyAdminsOfSos,
} = require('./realtimeNotificationService');

const serviceError = (statusCode, code, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const startSos = async (userId, location) => {
  const activeSos = await Report.findOne({
    userId,
    reportType: 'sos',
    sosStatus: 'active',
  });
  if (activeSos) return activeSos;

  const now = new Date();
  try {
    const report = await Report.create({
      userId,
      clientReportId: randomUUID(),
      location,
      description: 'User requested emergency assistance.',
      reportType: 'sos',
      sosStatus: 'active',
      lastLocationAt: now,
    });
    notifyAdminsOfReport(report);
    notifyAdminsOfSos(report);
    return report;
  } catch (error) {
    if (error.code !== 11000) throw error;
    const racedSos = await Report.findOne({
      userId,
      reportType: 'sos',
      sosStatus: 'active',
    });
    if (!racedSos) throw error;
    return racedSos;
  }
};

const getActiveSos = (userId) => Report.findOne({
  userId,
  reportType: 'sos',
  sosStatus: 'active',
}).lean();

const updateSosLocation = async (userId, reportId, location) => {
  const report = await Report.findOne({
    _id: reportId,
    userId,
    reportType: 'sos',
    sosStatus: 'active',
  });
  if (!report) {
    throw serviceError(404, 'ACTIVE_SOS_NOT_FOUND', 'Active SOS report not found');
  }

  report.location = location;
  report.lastLocationAt = new Date();
  await report.save();
  notifyAdminsOfSos(report);
  return report;
};

const resolveSos = async ({ reportId, userId, actorId }) => {
  const filter = {
    _id: reportId,
    reportType: 'sos',
    sosStatus: 'active',
  };
  if (userId) filter.userId = userId;

  const report = await Report.findOne(filter);
  if (!report) {
    throw serviceError(404, 'ACTIVE_SOS_NOT_FOUND', 'Active SOS report not found');
  }

  report.sosStatus = 'resolved';
  await report.save();
  if (actorId) {
    await recordAdminAction({
      actorId,
      action: 'report.sos_resolved',
      targetType: 'report',
      targetId: report._id,
      details: { fromStatus: 'active', toStatus: 'resolved' },
    });
  }
  notifyAdminsOfSos(report, 'sos:resolved');
  return report;
};

module.exports = {
  startSos,
  getActiveSos,
  updateSosLocation,
  resolveSos,
};
