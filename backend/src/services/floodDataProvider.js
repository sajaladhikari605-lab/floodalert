const axios = require('axios');
const { z } = require('zod');

const providerResponseSchema = z.object({
  recordedAt: z.string().datetime({ offset: true }),
  externalRecordId: z.string().trim().min(1).max(200).optional(),
  rainfall: z.number().finite().nonnegative().optional(),
  rainfallUnit: z.enum(['mm', 'in']).optional(),
  rainfallPeriodMinutes: z.number().int().min(1).max(10080).optional(),
  riverWaterLevel: z.number().finite().optional(),
  riverWaterLevelUnit: z.enum(['m', 'cm', 'ft']).optional(),
  dataQuality: z.object({
    confidence: z.number().min(0).max(1),
    quality: z.enum(['high', 'medium', 'low']),
    notes: z.string().trim().max(500).optional(),
  }).strict(),
}).strict().superRefine((measurement, context) => {
  const hasRainfall = measurement.rainfall !== undefined;
  const hasWaterLevel = measurement.riverWaterLevel !== undefined;

  if (!hasRainfall && !hasWaterLevel) {
    context.addIssue({
      code: 'custom',
      path: ['rainfall'],
      message: 'Provider must return rainfall or riverWaterLevel',
    });
  }
  if (hasRainfall && !measurement.rainfallUnit) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallUnit'],
      message: 'rainfallUnit is required with rainfall',
    });
  }
  if (hasRainfall && measurement.rainfallPeriodMinutes === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallPeriodMinutes'],
      message: 'rainfallPeriodMinutes is required with rainfall',
    });
  }
  if (!hasRainfall && measurement.rainfallUnit) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallUnit'],
      message: 'rainfallUnit must not be supplied without rainfall',
    });
  }
  if (!hasRainfall && measurement.rainfallPeriodMinutes !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallPeriodMinutes'],
      message: 'rainfallPeriodMinutes must not be supplied without rainfall',
    });
  }
  if (hasWaterLevel && !measurement.riverWaterLevelUnit) {
    context.addIssue({
      code: 'custom',
      path: ['riverWaterLevelUnit'],
      message: 'riverWaterLevelUnit is required with riverWaterLevel',
    });
  }
  if (!hasWaterLevel && measurement.riverWaterLevelUnit) {
    context.addIssue({
      code: 'custom',
      path: ['riverWaterLevelUnit'],
      message: 'riverWaterLevelUnit must not be supplied without riverWaterLevel',
    });
  }
});

const createProviderError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  return error;
};

const getDataMode = () => {
  const mode = process.env.FLOOD_DATA_MODE || 'external';
  if (!['external', 'simulation'].includes(mode)) {
    throw createProviderError('INVALID_DATA_MODE', 'FLOOD_DATA_MODE must be external or simulation');
  }
  if (mode === 'simulation' && process.env.NODE_ENV === 'production') {
    throw createProviderError(
      'INVALID_DATA_MODE',
      'Simulation data mode is disabled in production'
    );
  }
  return mode;
};

const buildProviderUrl = (location) => {
  const template = process.env.FLOOD_DATA_API_URL;
  if (!template) {
    throw createProviderError('PROVIDER_NOT_CONFIGURED', 'FLOOD_DATA_API_URL is required');
  }

  const hasLocationId = template.includes('{locationId}');
  const hasCoordinates = template.includes('{latitude}') && template.includes('{longitude}');
  if (!hasLocationId && !hasCoordinates) {
    throw createProviderError(
      'INVALID_PROVIDER_URL',
      'Provider URL must include {locationId} or both coordinate placeholders'
    );
  }

  const values = {
    locationId: location._id.toString(),
    latitude: String(location.latitude),
    longitude: String(location.longitude),
  };
  const expandedUrl = template.replace(/\{(locationId|latitude|longitude)\}/g, (placeholder, key) => (
    encodeURIComponent(values[key])
  ));

  let url;
  try {
    url = new URL(expandedUrl);
  } catch (error) {
    throw createProviderError('INVALID_PROVIDER_URL', 'FLOOD_DATA_API_URL is not a valid URL');
  }

  const isLocalHttp = url.protocol === 'http:'
    && process.env.NODE_ENV !== 'production'
    && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !isLocalHttp) {
    throw createProviderError('INSECURE_PROVIDER_URL', 'Flood data provider must use HTTPS');
  }

  return url;
};

const fetchExternalMeasurement = async (location) => {
  const source = (process.env.FLOOD_DATA_SOURCE_NAME || '').trim();
  if (!source || source.length > 120) {
    throw createProviderError(
      'PROVIDER_NOT_CONFIGURED',
      'FLOOD_DATA_SOURCE_NAME must be set to a source name of at most 120 characters'
    );
  }

  const url = buildProviderUrl(location);
  const headers = {};
  if (process.env.FLOOD_DATA_API_TOKEN) {
    headers.Authorization = `Bearer ${process.env.FLOOD_DATA_API_TOKEN}`;
  }

  let response;
  try {
    response = await axios.get(url.toString(), {
      headers,
      timeout: 10000,
      maxContentLength: 1024 * 1024,
      maxBodyLength: 1024 * 1024,
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response
        ? `Flood data provider returned HTTP ${error.response.status}`
        : `Flood data provider request failed${error.code ? ` (${error.code})` : ''}`;
      throw createProviderError('PROVIDER_REQUEST_FAILED', message);
    }
    throw error;
  }

  const parsed = providerResponseSchema.safeParse(response.data);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    throw createProviderError(
      'INVALID_PROVIDER_RESPONSE',
      `Flood data provider response is invalid (${fields.join(', ') || 'response'})`
    );
  }

  const recordedAt = new Date(parsed.data.recordedAt);
  if (recordedAt.getTime() > Date.now()) {
    throw createProviderError('INVALID_PROVIDER_RESPONSE', 'Provider timestamp is in the future');
  }

  return {
    ...parsed.data,
    source,
    recordedAt,
  };
};

const readSimulationNumber = (key, { required, minimum } = {}) => {
  const rawValue = process.env[key];
  if (rawValue === undefined || rawValue.trim() === '') {
    if (required) {
      throw createProviderError('SIMULATION_NOT_CONFIGURED', `${key} is required in simulation mode`);
    }
    return undefined;
  }

  const value = Number(rawValue);
  if (!Number.isFinite(value) || (minimum !== undefined && value < minimum)) {
    throw createProviderError('INVALID_SIMULATION_VALUE', `${key} must be a valid number`);
  }
  return value;
};

const readSimulationUnit = (key, value, allowedUnits) => {
  if (value === undefined) {
    return undefined;
  }

  const unit = process.env[key];
  if (!allowedUnits.includes(unit)) {
    throw createProviderError(
      'INVALID_SIMULATION_UNIT',
      `${key} must be one of: ${allowedUnits.join(', ')}`
    );
  }
  return unit;
};

const fetchSimulationMeasurement = () => {
  const rainfall = readSimulationNumber('FLOOD_SIMULATION_RAINFALL', { minimum: 0 });
  const riverWaterLevel = readSimulationNumber('FLOOD_SIMULATION_RIVER_WATER_LEVEL', { minimum: 0 });
  if (rainfall === undefined && riverWaterLevel === undefined) {
    throw createProviderError(
      'SIMULATION_NOT_CONFIGURED',
      'Set at least one synthetic measurement for simulation mode'
    );
  }
  const rainfallPeriodMinutes = rainfall === undefined
    ? undefined
    : readSimulationNumber('FLOOD_SIMULATION_RAINFALL_PERIOD_MINUTES', { required: true, minimum: 1 });
  if (
    rainfallPeriodMinutes !== undefined
    && (!Number.isInteger(rainfallPeriodMinutes) || rainfallPeriodMinutes > 10080)
  ) {
    throw createProviderError(
      'INVALID_SIMULATION_VALUE',
      'FLOOD_SIMULATION_RAINFALL_PERIOD_MINUTES must be an integer from 1 to 10080'
    );
  }

  return {
    rainfall,
    rainfallUnit: readSimulationUnit(
      'FLOOD_SIMULATION_RAINFALL_UNIT',
      rainfall,
      ['mm', 'in']
    ),
    rainfallPeriodMinutes,
    riverWaterLevel,
    riverWaterLevelUnit: readSimulationUnit(
      'FLOOD_SIMULATION_RIVER_WATER_LEVEL_UNIT',
      riverWaterLevel,
      ['m', 'cm', 'ft']
    ),
    source: 'simulation',
    recordedAt: new Date(),
    dataQuality: {
      confidence: 0,
      quality: 'simulated',
      notes: 'Synthetic demonstration data; not an observed measurement.',
    },
  };
};

const fetchLocationMeasurement = async (location) => {
  if (!location || !location._id || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
    throw createProviderError('INVALID_LOCATION', 'A persisted location with valid coordinates is required');
  }

  if (getDataMode() === 'simulation') {
    return fetchSimulationMeasurement();
  }

  return fetchExternalMeasurement(location);
};

module.exports = {
  fetchLocationMeasurement,
  getDataMode,
};
