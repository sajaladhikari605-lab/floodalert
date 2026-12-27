const mongoose = require('mongoose');

const adminCorrectionSchema = new mongoose.Schema({
  title: {
    type: String,
    trim: true,
    maxlength: 160,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 2000,
  },
  severity: {
    type: String,
    enum: ['low', 'moderate', 'high', 'critical'],
  },
  safetyInstructions: {
    type: [{
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 500,
    }],
    default: undefined,
  },
  correctedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'user',
    required: true,
  },
  correctedAt: {
    type: Date,
    required: true,
  },
}, {
  _id: false,
});

const alertSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160,
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000,
  },
  locationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Location',
    required: true,
  },
  severity: {
    type: String,
    required: true,
    enum: ['low', 'moderate', 'high', 'critical'],
  },
  status: {
    type: String,
    enum: ['active', 'resolved', 'expired'],
    default: 'active',
    required: true,
  },
  dataQuality: {
    confidence: {
      type: Number,
      min: 0,
      max: 1,
    },
    quality: {
      type: String,
      enum: ['high', 'medium', 'low', 'simulated'],
    },
  },
  safetyInstructions: [{
    type: String,
    trim: true,
    minlength: 1,
    maxlength: 500,
  }],
  adminCorrection: {
    type: adminCorrectionSchema,
    default: undefined,
  },
  source: {
    type: String,
    enum: ['automatic', 'admin'],
    default: 'automatic',
    required: true,
  },
  eventKey: {
    type: String,
    trim: true,
    maxlength: 200,
    required: function isAutomaticAlert() {
      return this.source === 'automatic';
    },
  },
  generatedAt: {
    type: Date,
    default: Date.now,
    required: true,
  },
  resolvedAt: {
    type: Date,
  },
  expiredAt: {
    type: Date,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
}, {
  timestamps: true,
});

alertSchema.pre('validate', function validateExpiration() {
  if (
    this.generatedAt
    && this.expiresAt
    && this.expiresAt.getTime() <= this.generatedAt.getTime()
  ) {
    this.invalidate('expiresAt', 'Alert expiry must be later than its generation time');
  }
});

alertSchema.index({ locationId: 1, status: 1, generatedAt: -1 });
alertSchema.index({ status: 1, expiresAt: 1 });
alertSchema.index({ updatedAt: -1 });
alertSchema.index(
  { locationId: 1, eventKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'active', eventKey: { $type: 'string' } },
    name: 'unique_active_alert_event_per_location',
  }
);

module.exports = mongoose.model('Alert', alertSchema);
