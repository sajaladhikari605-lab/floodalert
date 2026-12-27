const Location = require('../models/locationModel');
const NotificationSubscription = require('../models/notificationSubscriptionModel');

const serviceError = (statusCode, code, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const listUserSubscriptions = async (userId) => {
  const subscriptions = await NotificationSubscription.find({ userId })
    .select('locationId emailEnabled createdAt updatedAt +pushSubscription.endpoint')
    .populate('locationId', 'locationName district province riverName')
    .sort({ updatedAt: -1 })
    .lean();
  return {
    subscriptions: subscriptions.map((subscription) => ({
      id: subscription._id,
      location: subscription.locationId,
      emailEnabled: subscription.emailEnabled,
      hasPushSubscription: Boolean(subscription.pushSubscription),
      createdAt: subscription.createdAt,
      updatedAt: subscription.updatedAt,
    })),
    serverTime: new Date(),
  };
};

const updateUserSubscription = async (userId, locationId, input) => {
  const locationExists = await Location.exists({ _id: locationId });
  if (!locationExists) {
    throw serviceError(404, 'LOCATION_NOT_FOUND', 'Location not found');
  }

  const existing = await NotificationSubscription.findOne({ userId, locationId })
    .select('+pushSubscription.endpoint +pushSubscription.keys.p256dh +pushSubscription.keys.auth')
    .lean();
  if (!existing && await NotificationSubscription.countDocuments({ userId }) >= 50) {
    throw serviceError(
      429,
      'SUBSCRIPTION_LIMIT_REACHED',
      'A maximum of 50 location notification subscriptions is allowed'
    );
  }
  const emailEnabled = input.emailEnabled !== undefined
    ? input.emailEnabled
    : existing ? existing.emailEnabled : true;
  const pushSubscription = input.pushSubscription === undefined
    ? existing && existing.pushSubscription
    : input.pushSubscription;
  if (!emailEnabled && !pushSubscription) {
    throw serviceError(
      400,
      'NO_NOTIFICATION_CHANNEL',
      'Enable email or register a push subscription; use DELETE to unsubscribe from all notifications'
    );
  }

  const update = { $set: { emailEnabled } };
  if (input.pushSubscription && typeof input.pushSubscription === 'object') {
    update.$set.pushSubscription = input.pushSubscription;
  } else if (input.pushSubscription === null) {
    update.$unset = { pushSubscription: 1 };
  }
  const subscription = await NotificationSubscription.findOneAndUpdate(
    { userId, locationId },
    update,
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).select('locationId emailEnabled createdAt updatedAt');

  return {
    id: subscription._id,
    locationId: subscription.locationId,
    emailEnabled: subscription.emailEnabled,
    hasPushSubscription: Boolean(pushSubscription),
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
    serverTime: new Date(),
  };
};

const removeUserSubscription = async (userId, locationId) => {
  await NotificationSubscription.deleteOne({ userId, locationId });
  return { locationId, removedAt: new Date() };
};

module.exports = {
  listUserSubscriptions,
  updateUserSubscription,
  removeUserSubscription,
};
