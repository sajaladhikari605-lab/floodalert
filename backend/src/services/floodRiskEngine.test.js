const test = require('node:test');
const assert = require('node:assert/strict');
const evaluateFloodRisk = require('./floodRiskEngine');

const now = new Date('2026-12-25T12:00:00.000Z');
const location = {
  warningThreshold: 2,
  dangerThreshold: 4,
  waterLevelUnit: 'm',
};

const reading = (minutesAgo, values) => ({
  ...values,
  source: 'test-fixture',
  recordedAt: new Date(now.getTime() - minutesAgo * 60 * 1000),
  dataQuality: { confidence: 0.9, quality: 'high' },
});

const evaluate = (readings, monitoredLocation = location, maxAgeMs = 60 * 60 * 1000) => (
  evaluateFloodRisk({ location: monitoredLocation, readings, now, maxAgeMs })
);

test('river levels are converted to the configured threshold unit and classified inclusively', () => {
  const result = evaluate([
    reading(1, { riverWaterLevel: 200, riverWaterLevelUnit: 'cm' }),
  ]);

  assert.equal(result.status, 'evaluated');
  assert.equal(result.severity, 'moderate');
  assert.equal(result.indicators[0].condition, 'at_or_above_warning');
});

test('critical severity requires both configured danger indicators to be reached', () => {
  const result = evaluate([
    reading(2, { riverWaterLevel: 4.1, riverWaterLevelUnit: 'm' }),
    reading(1, {
      rainfall: 3,
      rainfallUnit: 'in',
      rainfallPeriodMinutes: 60,
    }),
  ], {
    ...location,
    rainfallWarningThreshold: 30,
    rainfallDangerThreshold: 60,
    rainfallThresholdUnit: 'mm',
    rainfallThresholdPeriodMinutes: 60,
  });

  assert.equal(result.severity, 'critical');
  assert.equal(result.dataQuality.quality, 'high');
});

test('rainfall with a different accumulation period is not compared to thresholds', () => {
  const result = evaluate([
    reading(1, {
      rainfall: 70,
      rainfallUnit: 'mm',
      rainfallPeriodMinutes: 15,
    }),
  ], {
    ...location,
    rainfallWarningThreshold: 30,
    rainfallDangerThreshold: 60,
    rainfallThresholdUnit: 'mm',
    rainfallThresholdPeriodMinutes: 60,
  });

  assert.equal(result.status, 'insufficient_data');
  assert.equal(result.severity, null);
  assert.ok(result.diagnostics.includes('rainfall_period_mismatch'));
});

test('incomplete low-risk data does not produce a clear assessment', () => {
  const result = evaluate([
    reading(1, { riverWaterLevel: 1, riverWaterLevelUnit: 'm' }),
  ], {
    ...location,
    rainfallWarningThreshold: 30,
    rainfallDangerThreshold: 60,
    rainfallThresholdUnit: 'mm',
    rainfallThresholdPeriodMinutes: 60,
  });

  assert.equal(result.status, 'partial_data');
  assert.equal(result.severity, 'low');
});

test('three fresh rising water readings report a trend without escalating threshold risk', () => {
  const result = evaluate([
    reading(30, { riverWaterLevel: 0.5, riverWaterLevelUnit: 'm' }),
    reading(15, { riverWaterLevel: 0.7, riverWaterLevelUnit: 'm' }),
    reading(1, { riverWaterLevel: 1.1, riverWaterLevelUnit: 'm' }),
  ]);

  assert.equal(result.risingTrend.direction, 'rising');
  assert.equal(result.severity, 'low');
});

test('stale measurements are excluded from current risk', () => {
  const result = evaluate([
    reading(120, { riverWaterLevel: 5, riverWaterLevelUnit: 'm' }),
  ]);

  assert.equal(result.status, 'insufficient_data');
  assert.equal(result.severity, null);
  assert.ok(result.diagnostics.includes('no_fresh_river_water_level'));
});
