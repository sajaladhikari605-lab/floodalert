const test = require('node:test');
const assert = require('node:assert/strict');
const { buildMonitoringStatus } = require('./publicMonitoringService');

const configured = {
  mode: 'external',
  collectionEnabled: true,
  providerConfigured: true,
  monitoredLocationsCount: 2,
  freshLocationsCount: 2,
  maxAgeMinutes: 60,
  hasSyntheticReading: false,
};

test('monitoring is operational only when every configured site has a fresh real reading', () => {
  const status = buildMonitoringStatus(configured);
  assert.equal(status.status, 'operational');
  assert.equal(status.isLive, true);
});

test('missing sites or disabled collection cannot be presented as an all-clear', () => {
  const noSites = buildMonitoringStatus({ ...configured, monitoredLocationsCount: 0, freshLocationsCount: 0 });
  const disabled = buildMonitoringStatus({ ...configured, collectionEnabled: false });
  assert.equal(noSites.isLive, false);
  assert.ok(noSites.issues.includes('no_monitored_locations'));
  assert.equal(disabled.isLive, false);
  assert.ok(disabled.issues.includes('collection_disabled'));
});

test('stale sites degrade status and synthetic readings are never marked live', () => {
  const stale = buildMonitoringStatus({ ...configured, freshLocationsCount: 1 });
  const simulated = buildMonitoringStatus({
    ...configured,
    mode: 'simulation',
    providerConfigured: false,
    hasSyntheticReading: true,
  });
  assert.equal(stale.status, 'degraded');
  assert.equal(stale.isLive, false);
  assert.equal(simulated.status, 'simulation');
  assert.equal(simulated.isLive, false);
});
