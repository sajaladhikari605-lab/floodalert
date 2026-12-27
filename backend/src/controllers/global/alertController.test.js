const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAlertSyncMetadata } = require('./alertController');

const first = {
  _id: '64b000000000000000000001',
  updatedAt: new Date('2026-12-25T10:00:00.000Z'),
};
const second = {
  _id: '64b000000000000000000002',
  updatedAt: new Date('2026-12-25T10:01:00.000Z'),
};
const serverTime = new Date('2026-12-25T10:02:00.000Z');

test('initial alert sync gives a reusable timestamp-and-ID cursor even on the last page', () => {
  const metadata = buildAlertSyncMetadata([second, first], false, {}, serverTime);
  assert.deepEqual(metadata.syncCursor, {
    updatedSince: second.updatedAt,
    afterId: second._id,
  });
  assert.equal(metadata.syncTimestamp, second.updatedAt);
});

test('incremental alert sync advances to the newest returned cursor or preserves an empty cursor', () => {
  const query = { updatedSince: first.updatedAt, afterId: first._id };
  const next = buildAlertSyncMetadata([second], true, query, serverTime);
  assert.deepEqual(next.syncCursor, {
    updatedSince: second.updatedAt,
    afterId: second._id,
  });

  const unchanged = buildAlertSyncMetadata([], true, query, serverTime);
  assert.deepEqual(unchanged.syncCursor, query);
});
