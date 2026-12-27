const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createLocationSchema,
  updateLocationSchema,
  createAlertSchema,
  correctAlertSchema,
  usersQuerySchema,
  reportsQuerySchema,
} = require('./adminSchemas');

const validLocation = {
  locationName: 'Test gauge',
  district: 'Test district',
  province: 'Test province',
  latitude: 27.7,
  longitude: 85.3,
  riverName: 'Test river',
  warningThreshold: 2,
  dangerThreshold: 4,
};

test('admin location creation validates water and rainfall threshold configuration', () => {
  const parsedLocation = createLocationSchema.safeParse(validLocation);
  assert.equal(parsedLocation.success, true);
  assert.equal(parsedLocation.data.waterLevelUnit, 'm');
  assert.equal(parsedLocation.data.monitored, false);
  assert.equal(createLocationSchema.safeParse({
    ...validLocation,
    warningThreshold: 4,
  }).success, false);
  assert.equal(createLocationSchema.safeParse({
    ...validLocation,
    rainfallWarningThreshold: 20,
    rainfallDangerThreshold: 40,
  }).success, false);
  assert.equal(createLocationSchema.safeParse({
    ...validLocation,
    rainfallWarningThreshold: 20,
    rainfallDangerThreshold: 40,
    rainfallThresholdUnit: 'mm',
    rainfallThresholdPeriodMinutes: 60,
  }).success, true);

  const reportOnlyLocation = { ...validLocation };
  delete reportOnlyLocation.warningThreshold;
  delete reportOnlyLocation.dangerThreshold;
  assert.equal(createLocationSchema.safeParse({
    ...reportOnlyLocation,
    monitored: false,
  }).success, true);
  assert.equal(createLocationSchema.safeParse({
    ...reportOnlyLocation,
    monitored: true,
  }).success, false);
});

test('partial location updates leave combined threshold validation to the saved model', () => {
  assert.equal(updateLocationSchema.safeParse({ rainfallThresholdUnit: 'in' }).success, false);
  assert.equal(updateLocationSchema.safeParse({
    rainfallWarningThreshold: 30,
    rainfallDangerThreshold: 60,
    rainfallThresholdUnit: 'in',
    rainfallThresholdPeriodMinutes: 120,
  }).success, true);
  assert.equal(updateLocationSchema.safeParse({ monitored: true }).success, true);
  assert.equal(updateLocationSchema.safeParse({ waterLevelUnit: 'cm' }).success, false);
  assert.equal(updateLocationSchema.safeParse({
    waterLevelUnit: 'cm',
    warningThreshold: 200,
    dangerThreshold: 400,
  }).success, true);
  assert.equal(updateLocationSchema.safeParse({
    rainfallThresholdPeriodMinutes: 120,
  }).success, false);
  assert.equal(updateLocationSchema.safeParse({ userRole: 'admin' }).success, false);
  assert.equal(updateLocationSchema.safeParse({}).success, false);
});

test('alert corrections must change an allowed field and admin user filters are validated', () => {
  assert.equal(correctAlertSchema.safeParse({
    description: 'Updated alert wording with verified information.',
  }).success, true);
  assert.equal(correctAlertSchema.safeParse({}).success, false);
  assert.equal(correctAlertSchema.safeParse({ severity: 'critical' }).success, true);
  assert.equal(correctAlertSchema.safeParse({ severity: 'unverified' }).success, false);
  assert.equal(usersQuerySchema.safeParse({ isVerified: 'true', limit: '10' }).success, true);
  assert.equal(usersQuerySchema.safeParse({ userPassword: 'nope' }).success, false);
});

test('admin alert publishing validates location, severity, duration, and public content', () => {
  const validAlert = {
    locationId: '64b000000000000000000001',
    title: 'Flooding near Riverside',
    description: 'Flood water is rising near the east bank. Move to higher ground.',
    severity: 'high',
    expiresInHours: '6',
  };
  const parsed = createAlertSchema.safeParse(validAlert);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.expiresInHours, 6);
  assert.equal(createAlertSchema.safeParse({ ...validAlert, source: 'admin' }).success, false);
  assert.equal(createAlertSchema.safeParse({ ...validAlert, locationId: 'invalid' }).success, false);
  assert.equal(createAlertSchema.safeParse({ ...validAlert, severity: 'urgent' }).success, false);
  assert.equal(createAlertSchema.safeParse({ ...validAlert, expiresInHours: '0' }).success, false);
  assert.equal(createAlertSchema.safeParse({ ...validAlert, expiresInHours: '73' }).success, false);
  assert.equal(createAlertSchema.safeParse({
    ...validAlert,
    safetyInstructions: Array.from({ length: 11 }, () => 'Move to higher ground.'),
  }).success, false);
});

test('admin report filtering includes SOS alerts', () => {
  assert.equal(reportsQuerySchema.safeParse({ reportType: 'sos' }).success, true);
});
