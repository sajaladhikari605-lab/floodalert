const { submitFloodReport, syncFloodReports } = require('../../services/reportService');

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

module.exports = {
  createReport,
  synchronizeReports,
};
