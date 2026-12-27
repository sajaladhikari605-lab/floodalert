const { submitFloodReport, syncFloodReports } = require('../../services/reportService');
const {
  startSos,
  getActiveSos,
  updateSosLocation,
  resolveSos,
} = require('../../services/sosService');

const createReport = async (req, res) => {
  const result = await submitFloodReport(req.user.id, req.body);
  if (result.status === 'conflict') {
    return res.status(409).json({
      message: 'clientReportId was already used for a different report',
      reportId: result.report._id,
    });
  }

  return res.status(result.status === 'created' ? 201 : 200).json({
    message: result.status === 'created' ? 'Flood report received' : 'Report was already synchronized',
    report: result.report,
    receivedAt: new Date(),
  });
};

const synchronizeReports = async (req, res) => {
  const summary = await syncFloodReports(req.user.id, req.body.reports);
  return res.status(200).json(summary);
};

const createSos = async (req, res) => {
  const report = await startSos(req.user.id, req.body);
  return res.status(201).json({ report, serverTime: new Date() });
};

const getActiveSosReport = async (req, res) => res.status(200).json({
  report: await getActiveSos(req.user.id),
});

const updateSosReportLocation = async (req, res) => {
  const report = await updateSosLocation(
    req.user.id,
    req.validated.params.reportId,
    req.body
  );
  return res.status(200).json({ report, serverTime: new Date() });
};

const resolveUserSos = async (req, res) => {
  const report = await resolveSos({
    userId: req.user.id,
    reportId: req.validated.params.reportId,
  });
  return res.status(200).json({ report, serverTime: new Date() });
};

module.exports = {
  createReport,
  synchronizeReports,
  createSos,
  getActiveSosReport,
  updateSosReportLocation,
  resolveUserSos,
};
