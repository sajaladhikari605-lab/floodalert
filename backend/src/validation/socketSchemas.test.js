const test = require('node:test');
const assert = require('node:assert/strict');
const { locationSubscriptionSchema } = require('./socketSchemas');

test('location subscription validates IDs and rejects extra client fields', () => {
  assert.equal(
    locationSubscriptionSchema.safeParse({ locationId: '507f1f77bcf86cd799439011' }).success,
    true
  );
  assert.equal(locationSubscriptionSchema.safeParse({ locationId: 'not-an-id' }).success, false);
  assert.equal(locationSubscriptionSchema.safeParse({
    locationId: '507f1f77bcf86cd799439011',
    userId: '507f1f77bcf86cd799439012',
  }).success, false);
});
