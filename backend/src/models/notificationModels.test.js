const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const NotificationSubscription = require('./notificationSubscriptionModel');
const NotificationDelivery = require('./notificationDeliveryModel');

test('notification subscription protects push credentials and validates HTTPS endpoints', async () => {
  const subscription = new NotificationSubscription({
    userId: new mongoose.Types.ObjectId(),
    locationId: new mongoose.Types.ObjectId(),
    emailEnabled: false,
    pushSubscription: {
      endpoint: 'https://push.example.test/subscription/opaque',
      keys: { p256dh: 'p'.repeat(32), auth: 'a'.repeat(16) },
    },
  });
  await assert.doesNotReject(subscription.validate());
  assert.equal(
    NotificationSubscription.schema.path('pushSubscription.endpoint').options.select,
    false
  );

  const insecure = new NotificationSubscription({
    userId: new mongoose.Types.ObjectId(),
    locationId: new mongoose.Types.ObjectId(),
    pushSubscription: {
      endpoint: 'http://push.example.test/subscription/opaque',
      keys: { p256dh: 'p'.repeat(32), auth: 'a'.repeat(16) },
    },
  });
  await assert.rejects(
    insecure.validate(),
    (error) => Boolean(error.errors['pushSubscription.endpoint'])
  );
});

test('notification delivery records require a channel, event key, and recipient', async () => {
  const delivery = new NotificationDelivery({
    userId: new mongoose.Types.ObjectId(),
    locationId: new mongoose.Types.ObjectId(),
    alertId: new mongoose.Types.ObjectId(),
    channel: 'email',
    eventType: 'alert:created',
    eventKey: 'event-key',
  });
  await assert.doesNotReject(delivery.validate());
});
