const Location = require('../models/locationModel');
const Reading = require('../models/readingModel');
const evaluateFloodRisk = require('./floodRiskEngine');

const getMaxAgeMinutes = () => {
  const maxAgeMinutes = Number(process.env.FLOOD_READING_MAX_AGE_MINUTES || 60);
  if (!Number.isInteger(maxAgeMinutes) || maxAgeMinutes < 1 || maxAgeMinutes > 10080) {
    throw new Error('FLOOD_READING_MAX_AGE_MINUTES must be an integer from 1 to 10080');
  }
  return maxAgeMinutes;
};

const resolveOptions = (options) => {
  const now = options.now === undefined ? new Date() : options.now;
  const maxAgeMinutes = options.maxAgeMinutes === undefined
    ? getMaxAgeMinutes()
    : options.maxAgeMinutes;
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('now must be a valid Date');
  }
  if (!Number.isInteger(maxAgeMinutes) || maxAgeMinutes < 1 || maxAgeMinutes > 10080) {
    throw new Error('maxAgeMinutes must be an integer from 1 to 10080');
  }
  return { now, maxAgeMinutes };
};

const evaluateLocation = async (location, { now, maxAgeMinutes }) => {
  const maxAgeMs = maxAgeMinutes * 60 * 1000;
  const readings = await Reading.find({
    locationId: location._id,
    recordedAt: {
      $gte: new Date(now.getTime() - maxAgeMs),
      $lte: now,
    },
  })
    .sort({ recordedAt: -1 })
    .limit(100)
    .lean();

  return evaluateFloodRisk({ location, readings, now, maxAgeMs });
};

const evaluateLocationRisk = async (locationId, options = {}) => {
  const resolvedOptions = resolveOptions(options);
  const location = await Location.findById(locationId).lean();
  if (!location) {
    const error = new Error('Location not found');
    error.statusCode = 404;
    throw error;
  }

  return evaluateLocation(location, resolvedOptions);
};

const evaluateMonitoredLocationRisks = async (options = {}) => {
  const { now, maxAgeMinutes } = resolveOptions(options);

  const locations = await Location.find({ monitored: true }).sort({ _id: 1 }).lean();
  const results = [];
  for (const location of locations) {
    results.push({
      locationId: location._id.toString(),
      locationName: location.locationName,
      district: location.district,
      riverName: location.riverName,
      risk: await evaluateLocation(location, { now, maxAgeMinutes }),
    });
  }

  return {
    evaluatedAt: now,
    maxAgeMinutes,
    locationCount: locations.length,
    results,
  };
};

module.exports = {
  evaluateLocationRisk,
  evaluateMonitoredLocationRisks,
};
