const mongoose = require('mongoose');

const notificationDeliverySchema = new mongoose.Schema({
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
  alertId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Alert',
    required: true,
  },
  channel: {
    type: String,
    enum: ['email', 'push'],
    required: true,
  },
  eventType: {
    type: String,
    enum: ['alert:created', 'alert:updated', 'alert:resolved', 'alert:expired'],
    required: true,
  },
  eventKey: {
    type: String,
    required: true,
    maxlength: 64,
  },
  status: {
    type: String,
    enum: ['pending', 'sending', 'sent', 'failed'],
    default: 'pending',
    required: true,
  },
  attempts: {
    type: Number,
    min: 0,
    default: 0,
    required: true,
  },
  leaseUntil: {
    type: Date,
    default: null,
  },
  sentAt: {
    type: Date,
  },
  lastErrorCode: {
    type: String,
    trim: true,
    maxlength: 80,
  },
}, {
  timestamps: true,
});

notificationDeliverySchema.index(
  { userId: 1, channel: 1, eventKey: 1 },
  { unique: true, name: 'unique_notification_delivery_event' }
);
notificationDeliverySchema.index({ status: 1, channel: 1, createdAt: 1 });

module.exports = mongoose.model('NotificationDelivery', notificationDeliverySchema);
