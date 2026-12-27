const Location = require('../models/locationModel');
const Report = require('../models/reportModel');
const { notifyAdminsOfReport } = require('./realtimeNotificationService');

const sameLocation = (savedLocation, submittedLocation) => {
  if (submittedLocation.locationId) {
    return savedLocation.locationId
      && savedLocation.locationId.toString() === submittedLocation.locationId;
  }

  return !savedLocation.locationId
    && savedLocation.latitude === submittedLocation.latitude
    && savedLocation.longitude === submittedLocation.longitude
    && savedLocation.placeName === submittedLocation.placeName
    && savedLocation.district === submittedLocation.district
    && savedLocation.province === submittedLocation.province;
};

const classifyExistingReport = (existing, input) => {
  const matches = existing.description === input.description
    && existing.reportType === input.reportType
    && sameLocation(existing.location, input.location);

  return matches
    ? { status: 'duplicate', report: existing }
    : { status: 'conflict', report: existing };
};

const resolveReportLocation = async (submittedLocation) => {
  if (!submittedLocation.locationId) {
    return submittedLocation;
  }

  const location = await Location.findById(submittedLocation.locationId)
    .select('locationName district province latitude longitude')
    .lean();
  if (!location) {
    const error = new Error('Selected location was not found');
    error.statusCode = 404;
    error.code = 'LOCATION_NOT_FOUND';
    throw error;
  }

  return {
    locationId: location._id,
    latitude: location.latitude,
    longitude: location.longitude,
    placeName: location.locationName,
    district: location.district,
    province: location.province,
  };
};

const submitFloodReport = async (userId, input) => {
  const normalizedClientId = input.clientReportId.toLowerCase();
  const existing = await Report.findOne({
    userId,
    clientReportId: normalizedClientId,
  }).lean();
  if (existing) {
    return classifyExistingReport(existing, input);
  }

  const location = await resolveReportLocation(input.location);
  try {
    const report = await Report.create({
      userId,
      clientReportId: normalizedClientId,
      location,
      description: input.description,
      reportType: input.reportType,
    });
    notifyAdminsOfReport(report);
    return { status: 'created', report };
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    const duplicate = await Report.findOne({
      userId,
      clientReportId: normalizedClientId,
    }).lean();
    if (!duplicate) {
      throw error;
    }
    return classifyExistingReport(duplicate, input);
  }
};

const syncFloodReports = async (userId, reports) => {
  const results = [];
  for (const input of reports) {
    try {
      const result = await submitFloodReport(userId, input);
      results.push({
        clientReportId: input.clientReportId,
        reportId: result.report._id.toString(),
        status: result.status,
        verificationStatus: result.report.verificationStatus,
        ...(result.status === 'conflict' ? { reason: 'client_report_id_reused' } : {}),
      });
    } catch (error) {
      if (error.code !== 'LOCATION_NOT_FOUND') {
        throw error;
      }
      results.push({
        clientReportId: input.clientReportId,
        status: 'rejected',
        reason: 'location_not_found',
      });
    }
  }

  return {
    syncedAt: new Date(),
    createdCount: results.filter((result) => result.status === 'created').length,
    duplicateCount: results.filter((result) => result.status === 'duplicate').length,
    conflictCount: results.filter((result) => result.status === 'conflict').length,
    rejectedCount: results.filter((result) => result.status === 'rejected').length,
    results,
  };
};

module.exports = {
  submitFloodReport,
  syncFloodReports,
};
