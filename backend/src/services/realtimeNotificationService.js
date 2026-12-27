let socketServer = null;
const { presentAlert } = require('./alertPresentation');
const alertNotificationService = require('./alertNotificationService');

const setSocketServer = (io) => {
  socketServer = io;
};

const clearSocketServer = () => {
  socketServer = null;
};

const requireSocketServer = () => {
  if (!socketServer) {
    throw new Error('Socket.IO server has not been initialized');
  }
  return socketServer;
};

const notifyLocationAlert = (alert, eventName) => {
  const io = requireSocketServer();
  const payload = typeof alert.toObject === 'function' ? alert.toObject() : alert;
  const location = payload.locationId;
  const locationId = location && location._id ? location._id : location;
  const presentedAlert = presentAlert(payload);
  io.to(`location:${locationId.toString()}`).emit(eventName, presentedAlert);
  io.to('alerts:public').emit('alert:published', presentedAlert);
  alertNotificationService.dispatchAlertNotifications(presentedAlert, eventName).catch((error) => {
    console.error(`Alert notification dispatch failed: ${error.name || 'Error'}`);
  });
};

const notifyAdminsOfReport = (report) => {
  const io = requireSocketServer();
  io.to('admins').emit('report:new', {
    reportId: report._id.toString(),
    reportType: report.reportType,
    location: report.location,
    verificationStatus: report.verificationStatus,
    createdAt: report.createdAt,
  });
};

const notifyAdminsOfSos = (report, eventName = 'sos:location') => {
  const io = requireSocketServer();
  const payload = {
    reportId: report._id.toString(),
    location: report.location,
    sosStatus: report.sosStatus,
    lastLocationAt: report.lastLocationAt,
  };
  io.to('admins').emit(eventName, payload);
  if (eventName === 'sos:resolved') {
    const userId = report.userId && report.userId._id
      ? report.userId._id
      : report.userId;
    if (userId) {
      io.to(`user:${userId.toString()}`).emit(eventName, {
        reportId: payload.reportId,
        sosStatus: payload.sosStatus,
      });
    }
  }
};

const getPlainObject = (document) => (
  typeof document.toObject === 'function' ? document.toObject() : document
);

const notifyPublicChatMessage = (message) => {
  const io = requireSocketServer();
  io.to('chat:public').emit('chat:message', {
    message: getPlainObject(message),
  });
};

module.exports = {
  setSocketServer,
  clearSocketServer,
  notifyLocationAlert,
  notifyAdminsOfReport,
  notifyAdminsOfSos,
  notifyPublicChatMessage,
};
