const test = require('node:test');
const assert = require('node:assert/strict');
const { updateNotificationSubscriptionSchema } = require('./notificationSchemas');

const validPushSubscription = {
  endpoint: 'https://push.example.test/subscription/opaque',
  keys: {
    p256dh: 'p'.repeat(32),
    auth: 'a'.repeat(16),
  },
};

test('notification subscriptions accept HTTPS push data and reject unsafe endpoints', () => {
  assert.equal(updateNotificationSubscriptionSchema.safeParse({
    emailEnabled: true,
    pushSubscription: validPushSubscription,
  }).success, true);
  assert.equal(updateNotificationSubscriptionSchema.safeParse({
    emailEnabled: false,
    pushSubscription: {
      ...validPushSubscription,
      endpoint: 'http://push.example.test/subscription/opaque',
    },
  }).success, false);
  assert.equal(updateNotificationSubscriptionSchema.safeParse({
    pushSubscription: validPushSubscription,
    userId: '64b000000000000000000001',
  }).success, false);
});
