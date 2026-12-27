const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createReportSchema,
  syncReportsSchema,
  sosLocationSchema,
} = require('./reportSchemas');

const validReport = {
  clientReportId: 'b7d60e9a-12c6-4f78-9a08-24fe29d019a6',
  location: {
    latitude: 27.7,
    longitude: 85.3,
    placeName: 'Test Site',
    district: 'Test District',
    province: 'Test Province',
  },
  description: 'Flood water is covering the river-side road.',
  reportType: 'road_blocked',
};

test('report validation accepts coordinates and rejects client-controlled ownership/status', () => {
  assert.equal(createReportSchema.safeParse(validReport).success, true);
  assert.equal(createReportSchema.safeParse({
    ...validReport,
    userId: '507f1f77bcf86cd799439011',
  }).success, false);
  assert.equal(createReportSchema.safeParse({
    ...validReport,
    verificationStatus: 'verified',
  }).success, false);
});

test('report location requires a complete coordinate pair or known location ID', () => {
  assert.equal(createReportSchema.safeParse({
    ...validReport,
    location: { latitude: 27.7 },
  }).success, false);
  assert.equal(createReportSchema.safeParse({
    ...validReport,
    location: { locationId: '507f1f77bcf86cd799439011' },
  }).success, true);
  assert.equal(createReportSchema.safeParse({
    ...validReport,
    location: { district: 'Kaski', province: 'Gandaki' },
  }).success, true);
  assert.equal(createReportSchema.safeParse({
    ...validReport,
    location: {},
  }).success, false);
});

test('report synchronization rejects duplicate client IDs in one batch', () => {
  assert.equal(syncReportsSchema.safeParse({ reports: [validReport] }).success, true);
  assert.equal(syncReportsSchema.safeParse({
    reports: [validReport, { ...validReport, description: 'A second description for same ID' }],
  }).success, false);
});

test('SOS location validation requires finite coordinates within geographic bounds', () => {
  assert.equal(sosLocationSchema.safeParse({ latitude: 27.7, longitude: 85.3 }).success, true);
  assert.equal(sosLocationSchema.safeParse({ latitude: 91, longitude: 85.3 }).success, false);
  assert.equal(sosLocationSchema.safeParse({ latitude: 27.7 }).success, false);
  assert.equal(sosLocationSchema.safeParse({ latitude: 27.7, longitude: 85.3, userId: 'spoofed' }).success, false);
});
