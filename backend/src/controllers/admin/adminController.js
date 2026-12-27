const adminService = require('../../services/adminService');
const { presentAlert } = require('../../services/alertPresentation');
const { resolveSos } = require('../../services/sosService');

const getOverview = async (req, res) => res.status(200).json({
  overview: await adminService.getOverview(),
});

const listUsers = async (req, res) => res.status(200).json(
  await adminService.listUsers(req.validated.query)
);

const listLocations = async (req, res) => res.status(200).json(
  await adminService.listLocations(req.validated.query)
);

const createLocation = async (req, res) => {
  const location = await adminService.createLocation(req.user.id, req.body);
  return res.status(201).json({ location, serverTime: new Date() });
};

const updateLocation = async (req, res) => {
  const location = await adminService.updateLocation(
    req.user.id,
    req.validated.params.locationId,
    req.body
  );
  return res.status(200).json({ location, serverTime: new Date() });
};

const listReports = async (req, res) => res.status(200).json(
  await adminService.listReports(req.validated.query)
);

const reviewReport = async (req, res) => {
  const report = await adminService.reviewReport(
    req.user.id,
    req.validated.params.reportId,
    req.body.verificationStatus
  );
  return res.status(200).json({ report, serverTime: new Date() });
};

const resolveSosReport = async (req, res) => {
  const report = await resolveSos({
    actorId: req.user.id,
    reportId: req.validated.params.reportId,
  });
  return res.status(200).json({ report, serverTime: new Date() });
};

const listReadings = async (req, res) => res.status(200).json(
  await adminService.listReadings(req.validated.query)
);

const listAlerts = async (req, res) => res.status(200).json(
  await adminService.listAlerts(req.validated.query)
);

const createAlert = async (req, res) => {
  const alert = await adminService.createAlert(req.user.id, req.body);
  return res.status(201).json({
    alert: presentAlert(alert.toObject()),
    serverTime: new Date(),
  });
};

const resolveAlert = async (req, res) => {
  const alert = await adminService.resolveAlert(
    req.user.id,
    req.validated.params.alertId,
    req.body.reason
  );
  return res.status(200).json({
    alert: presentAlert(alert.toObject()),
    serverTime: new Date(),
  });
};

const correctAlert = async (req, res) => {
  const alert = await adminService.correctAlert(
    req.user.id,
    req.validated.params.alertId,
    req.body
  );
  return res.status(200).json({
    alert: presentAlert(alert.toObject()),
    serverTime: new Date(),
  });
};

const listActivity = async (req, res) => res.status(200).json(
  await adminService.listActivity(req.validated.query)
);

const listNotificationDeliveries = async (req, res) => res.status(200).json(
  await adminService.listNotificationDeliveries(req.validated.query)
);

module.exports = {
  getOverview,
  listUsers,
  listLocations,
  createLocation,
  updateLocation,
  listReports,
  reviewReport,
  resolveSosReport,
  listReadings,
  listAlerts,
  createAlert,
  resolveAlert,
  correctAlert,
  listActivity,
  listNotificationDeliveries,
};
