const test = require('node:test');
const assert = require('node:assert/strict');
const {
  shouldCreateAutomaticAlert,
  shouldNotifyAlertUpdate,
} = require('./floodAlertService');

test('synthetic readings cannot create automatic public alerts', () => {
  assert.equal(shouldCreateAutomaticAlert({ dataQuality: { quality: 'simulated' } }), false);
  assert.equal(shouldCreateAutomaticAlert({ dataQuality: { quality: 'high' } }), true);
});

test('unchanged alert risk does not create a repeated realtime notification', () => {
  const existing = {
    severity: 'high',
    description: 'River water level at or above danger.',
    dataQuality: { quality: 'high', confidence: 0.9 },
  };
  const updated = {
    ...existing,
    expiresAt: new Date('2026-12-25T13:00:00.000Z'),
  };

  assert.equal(shouldNotifyAlertUpdate(existing, updated), false);
});

test('severity, evidence description, or data quality changes notify subscribers', () => {
  const existing = {
    severity: 'high',
    description: 'River water level at or above danger.',
    dataQuality: { quality: 'high', confidence: 0.9 },
  };

  assert.equal(shouldNotifyAlertUpdate(existing, { ...existing, severity: 'critical' }), true);
  assert.equal(shouldNotifyAlertUpdate(existing, { ...existing, description: 'Risk increased.' }), true);
  assert.equal(shouldNotifyAlertUpdate(existing, {
    ...existing,
    dataQuality: { quality: 'medium', confidence: 0.6 },
  }), true);
});
