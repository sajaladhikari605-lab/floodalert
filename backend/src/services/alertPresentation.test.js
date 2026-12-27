const test = require('node:test');
const assert = require('node:assert/strict');
const { presentAlert } = require('./alertPresentation');

test('admin corrections are applied to alert content without exposing administrator identity', () => {
  const alert = {
    title: 'Automatic title',
    description: 'Automatic description',
    severity: 'high',
    safetyInstructions: ['Original instruction'],
    adminCorrection: {
      title: 'Corrected title',
      description: 'Corrected description',
      severity: 'critical',
      correctedBy: '64b000000000000000000001',
      correctedAt: new Date('2026-12-25T00:00:00.000Z'),
    },
  };

  const presented = presentAlert(alert);
  assert.equal(presented.title, 'Corrected title');
  assert.equal(presented.description, 'Corrected description');
  assert.equal(presented.severity, 'critical');
  assert.deepEqual(presented.safetyInstructions, ['Original instruction']);
  assert.deepEqual(presented.adminCorrection, {
    correctedAt: new Date('2026-12-25T00:00:00.000Z'),
  });
  assert.equal(alert.title, 'Automatic title');
  assert.equal(alert.severity, 'high');
});

test('populated alert locations are exposed as public location details', () => {
  const location = {
    _id: 'location-123',
    locationName: 'Riverside',
    district: 'Chitwan',
  };
  const presented = presentAlert({ locationId: location });

  assert.equal(presented.location, location);
  assert.equal(presented.locationId, location);
});
