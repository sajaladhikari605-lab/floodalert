const test = require('node:test');
const assert = require('node:assert/strict');
const {
  alertQuerySchema,
  activeAlertQuerySchema,
} = require('./alertSchemas');

const validId = '507f1f77bcf86cd799439011';

test('alert query validates status and transforms incremental cursor values', () => {
  const result = alertQuerySchema.safeParse({
    status: 'active',
    updatedSince: '2026-12-25T12:00:00.000Z',
    afterId: validId,
    limit: '25',
  });

  assert.equal(result.success, true);
  assert.equal(result.data.limit, 25);
  assert.ok(result.data.updatedSince instanceof Date);
  assert.equal(result.data.status, 'active');
});

test('alert query rejects invalid IDs, unknown statuses, and incomplete cursors', () => {
  assert.equal(alertQuerySchema.safeParse({ status: 'current' }).success, false);
  assert.equal(alertQuerySchema.safeParse({ locationId: 'not-an-id' }).success, false);
  assert.equal(alertQuerySchema.safeParse({ afterId: validId }).success, false);
});

test('active-alert query does not accept a caller-selected status', () => {
  assert.equal(activeAlertQuerySchema.safeParse({ status: 'resolved' }).success, false);
});
