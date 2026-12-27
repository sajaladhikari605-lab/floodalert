const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const Alert = require('../models/alertModel');
const AuditLog = require('../models/auditLogModel');
const Location = require('../models/locationModel');
const realtimeNotificationService = require('./realtimeNotificationService');
const { EMERGENCY_INSTRUCTIONS } = require('./floodAlertService');

const notificationCalls = [];
const originalNotifyLocationAlert = realtimeNotificationService.notifyLocationAlert;
realtimeNotificationService.notifyLocationAlert = (...args) => notificationCalls.push(args);
const adminService = require('./adminService');

test('admin-created alerts are published, audited, and expire after the selected duration', async (context) => {
  const originalFindLocation = Location.findById;
  const originalCreateAlert = Alert.create;
  const originalCreateAudit = AuditLog.create;
  context.after(() => {
    Location.findById = originalFindLocation;
    Alert.create = originalCreateAlert;
    AuditLog.create = originalCreateAudit;
    notificationCalls.length = 0;
  });

  const locationId = '64b000000000000000000001';
  const location = {
    _id: locationId,
    locationName: 'Riverside',
    district: 'Chitwan',
    province: 'Bagmati',
    riverName: 'Narayani',
  };
  let alertFields;
  let auditEntry;
  Location.findById = async (id) => (id === locationId ? location : null);
  Alert.create = async (fields) => {
    alertFields = fields;
    return {
      _id: '64b000000000000000000002',
      toObject: () => ({ _id: '64b000000000000000000002', ...fields }),
    };
  };
  AuditLog.create = async (entry) => {
    auditEntry = entry;
    return entry;
  };

  const alert = await adminService.createAlert('64b000000000000000000003', {
    locationId,
    title: 'Flooding near Riverside',
    description: 'Flood water is rising near the east bank. Move to higher ground.',
    severity: 'high',
    expiresInHours: 6,
  });

  assert.equal(alertFields.source, 'admin');
  assert.equal(alertFields.status, 'active');
  assert.equal(alertFields.locationId, locationId);
  assert.equal(alertFields.severity, 'high');
  assert.equal(alertFields.expiresAt.getTime() - alertFields.generatedAt.getTime(), 6 * 60 * 60 * 1000);
  assert.deepEqual(alertFields.safetyInstructions, EMERGENCY_INSTRUCTIONS);
  assert.equal(auditEntry.action, 'alert.created');
  assert.equal(auditEntry.targetId, alert._id);
  assert.equal(notificationCalls[0][0].locationId.locationName, 'Riverside');
  assert.equal(notificationCalls[0][1], 'alert:created');
});

test('admin alert creation rejects locations that do not exist', async (context) => {
  const originalFindLocation = Location.findById;
  const originalCreateAlert = Alert.create;
  context.after(() => {
    Location.findById = originalFindLocation;
    Alert.create = originalCreateAlert;
    notificationCalls.length = 0;
  });

  Location.findById = async () => null;
  Alert.create = async () => {
    throw new Error('Alert creation must not be attempted');
  };

  await assert.rejects(
    adminService.createAlert('admin-id', { locationId: 'missing' }),
    { statusCode: 404, code: 'LOCATION_NOT_FOUND' }
  );
});

after(() => {
  realtimeNotificationService.notifyLocationAlert = originalNotifyLocationAlert;
});
