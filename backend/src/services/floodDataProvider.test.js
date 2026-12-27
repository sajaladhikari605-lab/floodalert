const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { fetchLocationMeasurement } = require('./floodDataProvider');

const providerEnvKeys = [
  'NODE_ENV',
  'FLOOD_DATA_MODE',
  'FLOOD_DATA_API_URL',
  'FLOOD_DATA_API_TOKEN',
  'FLOOD_DATA_SOURCE_NAME',
  'FLOOD_SIMULATION_RAINFALL',
  'FLOOD_SIMULATION_RAINFALL_UNIT',
  'FLOOD_SIMULATION_RAINFALL_PERIOD_MINUTES',
  'FLOOD_SIMULATION_RIVER_WATER_LEVEL',
  'FLOOD_SIMULATION_RIVER_WATER_LEVEL_UNIT',
];

const saveEnvironment = (context) => {
  const previousValues = Object.fromEntries(
    providerEnvKeys.map((key) => [key, process.env[key]])
  );
  context.after(() => {
    for (const [key, value] of Object.entries(previousValues)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });
};

const listen = async (server, context) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  return server.address().port;
};

test('external provider readings are validated and associated with configured source', async (context) => {
  saveEnvironment(context);
  let requestPath;
  let authorization;
  const server = http.createServer((request, response) => {
    requestPath = request.url;
    authorization = request.headers.authorization;
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({
      recordedAt: new Date(Date.now() - 60000).toISOString(),
      externalRecordId: 'sample-record-1',
      rainfall: 12.5,
      rainfallUnit: 'mm',
      rainfallPeriodMinutes: 60,
      dataQuality: { confidence: 0.9, quality: 'high' },
    }));
  });
  const port = await listen(server, context);

  process.env.NODE_ENV = 'test';
  process.env.FLOOD_DATA_MODE = 'external';
  process.env.FLOOD_DATA_API_URL = (
    `http://127.0.0.1:${port}/reading?location={locationId}&lat={latitude}&lon={longitude}`
  );
  process.env.FLOOD_DATA_API_TOKEN = 'test-token';
  process.env.FLOOD_DATA_SOURCE_NAME = 'configured-provider';

  const measurement = await fetchLocationMeasurement({
    _id: 'location-123',
    latitude: 27.7,
    longitude: 85.3,
  });

  assert.match(requestPath, /location=location-123/);
  assert.equal(authorization, 'Bearer test-token');
  assert.equal(measurement.source, 'configured-provider');
  assert.equal(measurement.rainfall, 12.5);
  assert.equal(measurement.dataQuality.quality, 'high');
});

test('external provider responses without quality or a measurement are rejected', async (context) => {
  saveEnvironment(context);
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ recordedAt: new Date().toISOString() }));
  });
  const port = await listen(server, context);

  process.env.NODE_ENV = 'test';
  process.env.FLOOD_DATA_MODE = 'external';
  process.env.FLOOD_DATA_API_URL = `http://127.0.0.1:${port}/reading?location={locationId}`;
  process.env.FLOOD_DATA_SOURCE_NAME = 'configured-provider';

  await assert.rejects(
    fetchLocationMeasurement({ _id: 'location-123', latitude: 27.7, longitude: 85.3 }),
    (error) => error.code === 'INVALID_PROVIDER_RESPONSE'
  );
});

test('simulation readings are explicitly marked and require configured values', async (context) => {
  saveEnvironment(context);
  process.env.FLOOD_DATA_MODE = 'simulation';
  delete process.env.FLOOD_SIMULATION_RIVER_WATER_LEVEL;
  delete process.env.FLOOD_SIMULATION_RIVER_WATER_LEVEL_UNIT;
  process.env.FLOOD_SIMULATION_RAINFALL = '18';
  process.env.FLOOD_SIMULATION_RAINFALL_UNIT = 'mm';
  process.env.FLOOD_SIMULATION_RAINFALL_PERIOD_MINUTES = '60';

  const location = { _id: 'location-123', latitude: 27.7, longitude: 85.3 };
  const measurement = await fetchLocationMeasurement(location);
  assert.equal(measurement.source, 'simulation');
  assert.equal(measurement.dataQuality.quality, 'simulated');
  assert.equal(measurement.dataQuality.confidence, 0);
  assert.equal(measurement.rainfall, 18);
  assert.equal(measurement.rainfallPeriodMinutes, 60);

  delete process.env.FLOOD_SIMULATION_RAINFALL;
  await assert.rejects(
    fetchLocationMeasurement(location),
    (error) => error.code === 'SIMULATION_NOT_CONFIGURED'
  );
});

test('simulation mode is rejected in production', async (context) => {
  saveEnvironment(context);
  process.env.NODE_ENV = 'production';
  process.env.FLOOD_DATA_MODE = 'simulation';

  await assert.rejects(
    fetchLocationMeasurement({ _id: 'location-123', latitude: 27.7, longitude: 85.3 }),
    (error) => error.code === 'INVALID_DATA_MODE'
      && error.message === 'Simulation data mode is disabled in production'
  );
});
