const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Location = require('./locationModel');
const Reading = require('./readingModel');
const Alert = require('./alertModel');

const validLocation = {
  locationName: 'Test Site',
  district: 'Test District',
  province: 'Test Province',
  latitude: 27.7,
  longitude: 85.3,
  riverName: 'Test River',
  warningThreshold: 2,
  dangerThreshold: 4,
};

test('location rejects warning thresholds at or above danger threshold', async () => {
  const location = new Location({ ...validLocation, warningThreshold: 4 });
  await assert.rejects(location.validate(), (error) => Boolean(error.errors.warningThreshold));
});

test('report-only locations do not require alert thresholds', async () => {
  const reportOnlyFields = { ...validLocation };
  delete reportOnlyFields.warningThreshold;
  delete reportOnlyFields.dangerThreshold;
  await assert.doesNotReject(new Location({ ...reportOnlyFields, monitored: false }).validate());
  await assert.rejects(
    new Location({ ...reportOnlyFields, monitored: true }).validate(),
    (error) => Boolean(error.errors.warningThreshold) && Boolean(error.errors.dangerThreshold)
  );
});

test('rainfall thresholds must be an ordered pair with units and a period', async () => {
  const unordered = new Location({
    ...validLocation,
    rainfallWarningThreshold: 40,
    rainfallDangerThreshold: 30,
    rainfallThresholdUnit: 'mm',
    rainfallThresholdPeriodMinutes: 60,
  });
  await assert.rejects(
    unordered.validate(),
    (error) => Boolean(error.errors.rainfallWarningThreshold)
  );

  const missingPeriod = new Location({
    ...validLocation,
    rainfallWarningThreshold: 30,
    rainfallDangerThreshold: 60,
    rainfallThresholdUnit: 'mm',
  });
  await assert.rejects(
    missingPeriod.validate(),
    (error) => Boolean(error.errors.rainfallThresholdPeriodMinutes)
  );
});

test('reading requires a measurement, timestamp, source, and data quality', async () => {
  const reading = new Reading({
    locationId: new mongoose.Types.ObjectId(),
    source: 'configured-provider',
    recordedAt: new Date(),
    rainfall: 12,
    rainfallUnit: 'mm',
    rainfallPeriodMinutes: 60,
    dataQuality: { confidence: 0.85, quality: 'high' },
  });
  await assert.doesNotReject(reading.validate());

  const emptyReading = new Reading({
    locationId: new mongoose.Types.ObjectId(),
    source: 'configured-provider',
    recordedAt: new Date(),
    dataQuality: { confidence: 0.85, quality: 'high' },
  });
  await assert.rejects(emptyReading.validate(), (error) => Boolean(error.errors.rainfall));
});

test('automatic alerts require an event key and future expiry', async () => {
  const baseAlert = {
    title: 'Test alert',
    description: 'Test description',
    locationId: new mongoose.Types.ObjectId(),
    severity: 'high',
    generatedAt: new Date('2026-01-01T00:00:00.000Z'),
    expiresAt: new Date('2026-01-01T01:00:00.000Z'),
  };
  await assert.rejects(new Alert(baseAlert).validate(), (error) => Boolean(error.errors.eventKey));
  await assert.rejects(
    new Alert({
      ...baseAlert,
      eventKey: 'test-event',
      expiresAt: new Date('2025-12-31T23:00:00.000Z'),
    }).validate(),
    (error) => Boolean(error.errors.expiresAt)
  );
});
