const Location = require('../models/locationModel');
const Reading = require('../models/readingModel');

const parseInteger = (value) => {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

const isExternalProviderConfigured = () => {
  const template = process.env.FLOOD_DATA_API_URL || '';
  const hasLocationId = template.includes('{locationId}');
  const hasCoordinates = template.includes('{latitude}') && template.includes('{longitude}');
  const sourceName = (process.env.FLOOD_DATA_SOURCE_NAME || '').trim();
  if ((!hasLocationId && !hasCoordinates) || !sourceName || sourceName.length > 120) {
    return false;
  }

  try {
    const expanded = template.replace(/\{(locationId|latitude|longitude)\}/g, '1');
    const url = new URL(expanded);
    const localHttp = url.protocol === 'http:'
      && process.env.NODE_ENV !== 'production'
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return url.protocol === 'https:' || localHttp;
  } catch {
    return false;
  }
};

const buildMonitoringStatus = ({
  mode,
  collectionEnabled,
  providerConfigured,
  monitoredLocationsCount,
  freshLocationsCount,
  maxAgeMinutes,
  hasSyntheticReading,
}) => {
  const issues = [];
  const validMode = mode === 'external' || mode === 'simulation';
  const validMaxAge = Number.isInteger(maxAgeMinutes) && maxAgeMinutes >= 1 && maxAgeMinutes <= 10080;

  if (!validMode) issues.push('invalid_data_mode');
  if (!collectionEnabled) issues.push('collection_disabled');
  if (mode === 'external' && !providerConfigured) issues.push('provider_not_configured');
  if (monitoredLocationsCount === 0) issues.push('no_monitored_locations');
  if (!validMaxAge) issues.push('invalid_freshness_configuration');
  if (monitoredLocationsCount > 0 && freshLocationsCount === 0) issues.push('no_current_readings');
  else if (freshLocationsCount < monitoredLocationsCount) issues.push('stale_readings');
  if (mode === 'simulation' || hasSyntheticReading) issues.push('synthetic_readings');

  let status = 'not_configured';
  if (
    validMode
    && validMaxAge
    && monitoredLocationsCount > 0
    && collectionEnabled
    && (mode === 'simulation' || providerConfigured)
  ) {
    if (mode === 'simulation' || hasSyntheticReading) {
      status = freshLocationsCount === monitoredLocationsCount ? 'simulation' : 'unavailable';
    } else if (freshLocationsCount === 0) {
      status = 'unavailable';
    } else if (freshLocationsCount < monitoredLocationsCount) {
      status = 'degraded';
    } else {
      status = 'operational';
    }
  }

  return {
    status,
    isLive: status === 'operational',
    mode: validMode ? mode : 'invalid',
    collectionEnabled,
    providerConfigured: mode === 'external' && providerConfigured,
    monitoredLocationsCount,
    freshLocationsCount,
    maxAgeMinutes: validMaxAge ? maxAgeMinutes : null,
    issues,
  };
};

const getPublicMonitoringSummary = async (now = new Date()) => {
  const mode = process.env.FLOOD_DATA_MODE || 'external';
  const intervalMinutes = parseInteger(process.env.FLOOD_COLLECTION_INTERVAL_MINUTES || '');
  const collectionEnabled = intervalMinutes !== null && intervalMinutes >= 1 && intervalMinutes <= 1440;
  const rawMaxAge = process.env.FLOOD_READING_MAX_AGE_MINUTES;
  const maxAgeMinutes = rawMaxAge === undefined || rawMaxAge.trim() === ''
    ? 60
    : parseInteger(rawMaxAge);
  const providerConfigured = mode === 'external' && isExternalProviderConfigured();

  const locations = await Location.find({ monitored: true })
    .select('_id locationName district province latitude longitude riverName')
    .sort({ province: 1, district: 1, locationName: 1 })
    .lean();
  const latestReadings = locations.length
    ? await Reading.aggregate([
      {
        $match: {
          locationId: { $in: locations.map((location) => location._id) },
          recordedAt: { $lte: now },
        },
      },
      { $sort: { recordedAt: -1, _id: -1 } },
      {
        $group: {
          _id: '$locationId',
          reading: { $first: '$$ROOT' },
        },
      },
    ])
    : [];
  const readingByLocation = new Map(
    latestReadings.map(({ _id, reading }) => [_id.toString(), reading])
  );
  const maxAgeMs = maxAgeMinutes === null ? null : maxAgeMinutes * 60 * 1000;
  const siteSummaries = locations.map((location) => {
    const reading = readingByLocation.get(location._id.toString());
    const recordedAt = reading?.recordedAt;
    const isFresh = Boolean(
      recordedAt
      && maxAgeMs !== null
      && now.getTime() - recordedAt.getTime() < maxAgeMs
    );

    return {
      ...location,
      isFresh,
      latestReading: reading ? {
        rainfall: reading.rainfall,
        rainfallUnit: reading.rainfallUnit,
        rainfallPeriodMinutes: reading.rainfallPeriodMinutes,
        riverWaterLevel: reading.riverWaterLevel,
        riverWaterLevelUnit: reading.riverWaterLevelUnit,
        source: reading.source,
        recordedAt,
        dataQuality: {
          quality: reading.dataQuality?.quality,
          confidence: reading.dataQuality?.confidence,
        },
      } : null,
    };
  });
  const freshLocationsCount = siteSummaries.filter((location) => location.isFresh).length;
  const dates = latestReadings
    .map(({ reading }) => reading.recordedAt)
    .filter((date) => date instanceof Date);
  const latestReadingAt = dates.length
    ? new Date(Math.max(...dates.map((date) => date.getTime())))
    : null;
  const hasSyntheticReading = latestReadings.some(({ reading }) => (
    reading.source === 'simulation' || reading.dataQuality?.quality === 'simulated'
  ));
  const readiness = buildMonitoringStatus({
    mode,
    collectionEnabled,
    providerConfigured,
    monitoredLocationsCount: locations.length,
    freshLocationsCount,
    maxAgeMinutes,
    hasSyntheticReading,
  });

  return {
    ...readiness,
    latestReadingAt,
    serverTime: now,
    locations: siteSummaries,
  };
};

module.exports = {
  buildMonitoringStatus,
  getPublicMonitoringSummary,
};
