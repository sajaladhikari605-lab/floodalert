const mongoose = require('mongoose');

const pushSubscriptionSchema = new mongoose.Schema({
  endpoint: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2048,
    select: false,
    validate: {
      validator: (value) => {
        try {
          return new URL(value).protocol === 'https:';
        } catch (error) {
          return false;
        }
      },
      message: 'Push endpoint must use HTTPS',
    },
  },
  keys: {
    p256dh: {
      type: String,
      required: true,
      select: false,
      maxlength: 200,
    },
    auth: {
      type: String,
      required: true,
      select: false,
      maxlength: 100,
    },
  },
}, {
  _id: false,
});

const notificationSubscriptionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'user',
    required: true,
  },
  locationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Location',
    required: true,
  },
  emailEnabled: {
    type: Boolean,
    default: true,
    required: true,
  },
  pushSubscription: {
    type: pushSubscriptionSchema,
    default: undefined,
  },
}, {
  timestamps: true,
});

notificationSubscriptionSchema.index(
  { userId: 1, locationId: 1 },
  { unique: true, name: 'unique_location_subscription_per_user' }
);
notificationSubscriptionSchema.index({ locationId: 1, emailEnabled: 1 });

module.exports = mongoose.model('NotificationSubscription', notificationSubscriptionSchema);
