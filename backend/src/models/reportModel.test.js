const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Report = require('./reportModel');

test('report defaults to pending verification and validates its location snapshot', async () => {
  const report = new Report({
    userId: new mongoose.Types.ObjectId(),
    clientReportId: 'b7d60e9a-12c6-4f78-9a08-24fe29d019a6',
    location: {
      latitude: 27.7,
      longitude: 85.3,
      placeName: 'Test Site',
    },
    description: 'Flood water is covering the river-side road.',
    reportType: 'road_blocked',
  });

  await assert.doesNotReject(report.validate());
  assert.equal(report.verificationStatus, 'pending');
});

test('report accepts province and district when coordinates are not available', async () => {
  const report = new Report({
    userId: new mongoose.Types.ObjectId(),
    clientReportId: 'b7d60e9a-12c6-4f78-9a08-24fe29d019a7',
    location: {
      district: 'Kaski',
      province: 'Gandaki',
    },
    description: 'Flood water is covering the river-side road.',
    reportType: 'road_blocked',
  });

  await assert.doesNotReject(report.validate());
});

test('SOS report stores an active status and latest coordinates', async () => {
  const report = new Report({
    userId: new mongoose.Types.ObjectId(),
    clientReportId: 'b7d60e9a-12c6-4f78-9a08-24fe29d019a8',
    location: { latitude: 27.7, longitude: 85.3 },
    description: 'User requested emergency assistance.',
    reportType: 'sos',
    sosStatus: 'active',
    lastLocationAt: new Date(),
  });

  await assert.doesNotReject(report.validate());
});
