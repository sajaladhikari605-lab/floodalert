const crypto = require('crypto');
const Alert = require('../models/alertModel');
const Location = require('../models/locationModel');
const NotificationDelivery = require('../models/notificationDeliveryModel');
const NotificationSubscription = require('../models/notificationSubscriptionModel');
const User = require('../models/userModel');
const sendEmail = require('./sendEmail');
const {
  hasPushSender,
  sendPushNotification,
} = require('./pushNotificationProvider');

const allowedEvents = new Set([
  'alert:created',
  'alert:updated',
  'alert:resolved',
  'alert:expired',
]);

const createEventKey = (alert, eventType) => crypto
  .createHash('sha256')
  .update(JSON.stringify([
    alert._id.toString(),
    eventType,
    alert.title,
    alert.description,
    alert.severity,
    alert.safetyInstructions,
    alert.expiresAt,
  ]))
  .digest('hex');

const ensureDelivery = async ({
  userId,
  locationId,
  alertId,
  channel,
  eventType,
  eventKey,
}) => {
  try {
    await NotificationDelivery.findOneAndUpdate(
      { userId, channel, eventKey },
      {
        $setOnInsert: {
          userId,
          locationId,
          alertId,
          channel,
          eventType,
          eventKey,
          status: 'pending',
          attempts: 0,
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
  }
};

const claimDelivery = async (userId, channel, eventKey) => {
  const now = new Date();
  return NotificationDelivery.findOneAndUpdate(
    {
      userId,
      channel,
      eventKey,
      $or: [
        { status: 'pending' },
        { status: 'failed' },
        { status: 'sending', leaseUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        status: 'sending',
        leaseUntil: new Date(now.getTime() + 2 * 60 * 1000),
        lastErrorCode: null,
      },
      $inc: { attempts: 1 },
    },
    { new: true }
  ).lean();
};

const updateDelivery = async (deliveryId, status, error) => {
  const fields = {
    status,
    leaseUntil: null,
  };
  if (status === 'sent') {
    fields.sentAt = new Date();
    fields.lastErrorCode = null;
  } else {
    fields.lastErrorCode = String(error.code || error.name || 'DELIVERY_FAILED').slice(0, 80);
  }
  await NotificationDelivery.updateOne({ _id: deliveryId }, { $set: fields });
};

const buildEmailText = (alert, location, eventType) => {
  const state = eventType === 'alert:resolved'
    ? 'resolved'
    : eventType === 'alert:expired'
      ? 'expired'
      : 'active';
  const instructions = (alert.safetyInstructions || [])
    .map((instruction) => `- ${instruction}`)
    .join('\n');
  return [
    `Alert status: ${state}`,
    `Location: ${location.locationName}, ${location.district}, ${location.province}`,
    `River: ${location.riverName}`,
    `Severity: ${alert.severity}`,
    alert.description,
    instructions ? `Safety guidance:\n${instructions}` : '',
    `Generated: ${new Date(alert.generatedAt).toISOString()}`,
    `Expires: ${new Date(alert.expiresAt).toISOString()}`,
    alert.source === 'admin'
      ? 'This notice was published by a site administrator and is not an official government warning.'
      : 'This is an automated assessment, not an official government warning.',
  ].filter(Boolean).join('\n\n');
};

const sendEmailDelivery = async (user, alert, location, eventType, eventKey) => {
  await ensureDelivery({
    userId: user._id,
    locationId: alert.locationId,
    alertId: alert._id,
    channel: 'email',
    eventType,
    eventKey,
  });
  const delivery = await claimDelivery(user._id, 'email', eventKey);
  if (!delivery) {
    return;
  }

  try {
    const subject = `[Flood Alert: ${alert.severity}] ${location.locationName} - ${eventType.split(':')[1]}`;
    await sendEmail({
      userEmail: user.userEmail,
      subject,
      text: buildEmailText(alert, location, eventType),
    });
    await updateDelivery(delivery._id, 'sent');
  } catch (error) {
    await updateDelivery(delivery._id, 'failed', error);
    console.error(`Alert email delivery failed: ${error.name || 'Error'}`);
  }
};

const queuePushDelivery = async (subscription, alert, eventType, eventKey) => {
  await ensureDelivery({
    userId: subscription.userId,
    locationId: alert.locationId,
    alertId: alert._id,
    channel: 'push',
    eventType,
    eventKey,
  });
  if (!hasPushSender()) {
    return;
  }

  const delivery = await claimDelivery(subscription.userId, 'push', eventKey);
  if (!delivery) {
    return;
  }
  try {
    const subscriptionData = await NotificationSubscription.findById(subscription._id)
      .select('+pushSubscription.endpoint +pushSubscription.keys.p256dh +pushSubscription.keys.auth')
      .lean();
    const sent = await sendPushNotification(subscriptionData.pushSubscription, {
      title: alert.title,
      body: alert.description,
      severity: alert.severity,
      alertId: alert._id.toString(),
      locationId: alert.locationId.toString(),
      status: alert.status,
      expiresAt: alert.expiresAt,
    });
    if (!sent) {
      await NotificationDelivery.updateOne(
        { _id: delivery._id },
        { $set: { status: 'pending', leaseUntil: null } }
      );
      return;
    }
    await updateDelivery(delivery._id, 'sent');
  } catch (error) {
    await updateDelivery(delivery._id, 'failed', error);
    console.error(`Alert push delivery failed: ${error.name || 'Error'}`);
  }
};

const dispatchAlertNotifications = async (alert, eventType) => {
  if (!allowedEvents.has(eventType)) {
    throw new Error('Unsupported alert notification event');
  }
  const locationId = alert.locationId && alert.locationId._id
    ? alert.locationId._id
    : alert.locationId;
  const [location, subscriptions] = await Promise.all([
    Location.findById(locationId).select('locationName district province riverName').lean(),
    NotificationSubscription.find({
      locationId,
      $or: [
        { emailEnabled: true },
        { 'pushSubscription.endpoint': { $exists: true } },
      ],
    })
      .select('userId locationId emailEnabled +pushSubscription.endpoint +pushSubscription.keys.p256dh +pushSubscription.keys.auth')
      .lean(),
  ]);
  if (!location || !subscriptions.length) {
    return { emailCount: 0, pushCount: 0 };
  }

  const users = await User.find({
    _id: { $in: subscriptions.map((subscription) => subscription.userId) },
    isVerified: true,
  }).select('userEmail').lean();
  const usersById = new Map(users.map((user) => [user._id.toString(), user]));
  const eventKey = createEventKey(alert, eventType);
  let emailCount = 0;
  let pushCount = 0;

  for (const subscription of subscriptions) {
    const user = usersById.get(subscription.userId.toString());
    if (!user) {
      continue;
    }
    if (subscription.emailEnabled) {
      await sendEmailDelivery(user, alert, location, eventType, eventKey);
      emailCount += 1;
    }
    if (subscription.pushSubscription && subscription.pushSubscription.endpoint) {
      await queuePushDelivery(subscription, alert, eventType, eventKey);
      pushCount += 1;
    }
  }

  return { emailCount, pushCount };
};

module.exports = {
  dispatchAlertNotifications,
};
