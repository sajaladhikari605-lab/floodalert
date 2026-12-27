const Location = require('../models/locationModel');
const Reading = require('../models/readingModel');
const { fetchLocationMeasurement } = require('./floodDataProvider');

const collectLocationReading = async (location) => {
  const measurement = await fetchLocationMeasurement(location);
  const readingData = {
    locationId: location._id,
    rainfall: measurement.rainfall,
    rainfallUnit: measurement.rainfallUnit,
    rainfallPeriodMinutes: measurement.rainfallPeriodMinutes,
    riverWaterLevel: measurement.riverWaterLevel,
    riverWaterLevelUnit: measurement.riverWaterLevelUnit,
    source: measurement.source,
    externalRecordId: measurement.externalRecordId,
    recordedAt: measurement.recordedAt,
    dataQuality: measurement.dataQuality,
  };

  try {
    const reading = await Reading.create(readingData);
    return { status: 'created', reading };
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    const duplicateConditions = [
      {
        locationId: location._id,
        source: measurement.source,
        recordedAt: measurement.recordedAt,
      },
    ];
    if (measurement.externalRecordId) {
      duplicateConditions.push({
        locationId: location._id,
        source: measurement.source,
        externalRecordId: measurement.externalRecordId,
      });
    }

    const existingReading = await Reading.findOne({ $or: duplicateConditions });
    if (!existingReading) {
      throw error;
    }

    return { status: 'duplicate', reading: existingReading };
  }
};

const collectMonitoredReadings = async () => {
  const startedAt = new Date();
  const locations = await Location.find({ monitored: true })
    .select('_id latitude longitude')
    .sort({ _id: 1 })
    .lean();
  const results = [];
  const failures = [];

  for (const location of locations) {
    try {
      const result = await collectLocationReading(location);
      results.push({
        locationId: location._id.toString(),
        readingId: result.reading._id.toString(),
        source: result.reading.source,
        recordedAt: result.reading.recordedAt,
        status: result.status,
      });
    } catch (error) {
      failures.push({
        locationId: location._id.toString(),
        code: typeof error.code === 'string' ? error.code : 'COLLECTION_FAILED',
      });
    }
  }

  return {
    status: failures.length === 0 ? 'completed' : results.length > 0 ? 'partial_failure' : 'failed',
    startedAt,
    completedAt: new Date(),
    locationsFound: locations.length,
    createdCount: results.filter((result) => result.status === 'created').length,
    duplicateCount: results.filter((result) => result.status === 'duplicate').length,
    results,
    failures,
  };
};

module.exports = {
  collectLocationReading,
  collectMonitoredReadings,
};
