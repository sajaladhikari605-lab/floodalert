const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema({
  locationName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  district: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  province: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  latitude: {
    type: Number,
    required: true,
    min: -90,
    max: 90,
  },
  longitude: {
    type: Number,
    required: true,
    min: -180,
    max: 180,
  },
  riverName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  warningThreshold: {
    type: Number,
    required() {
      return this.monitored;
    },
  },
  dangerThreshold: {
    type: Number,
    required() {
      return this.monitored;
    },
  },
  waterLevelUnit: {
    type: String,
    enum: ['m', 'cm', 'ft'],
    default: 'm',
    required: true,
  },
  rainfallWarningThreshold: {
    type: Number,
    min: 0,
  },
  rainfallDangerThreshold: {
    type: Number,
    min: 0,
  },
  rainfallThresholdUnit: {
    type: String,
    enum: ['mm', 'in'],
  },
  rainfallThresholdPeriodMinutes: {
    type: Number,
    min: 1,
    max: 10080,
    validate: Number.isInteger,
  },
  monitored: {
    type: Boolean,
    default: false,
  },
}, {
  timestamps: true,
});

locationSchema.pre('validate', function validateThresholdOrder() {
  if (
    this.warningThreshold !== undefined
    && this.dangerThreshold !== undefined
    && this.warningThreshold >= this.dangerThreshold
  ) {
    this.invalidate('warningThreshold', 'Warning threshold must be lower than danger threshold');
  }

  const hasRainfallWarning = this.rainfallWarningThreshold !== undefined;
  const hasRainfallDanger = this.rainfallDangerThreshold !== undefined;
  const hasRainfallThresholds = hasRainfallWarning && hasRainfallDanger;

  if (hasRainfallWarning !== hasRainfallDanger) {
    this.invalidate(
      hasRainfallWarning ? 'rainfallDangerThreshold' : 'rainfallWarningThreshold',
      'Both rainfall warning and danger thresholds must be configured together'
    );
  }
  if (
    hasRainfallThresholds
    && this.rainfallWarningThreshold >= this.rainfallDangerThreshold
  ) {
    this.invalidate(
      'rainfallWarningThreshold',
      'Rainfall warning threshold must be lower than danger threshold'
    );
  }
  if (
    hasRainfallThresholds
    && (!this.rainfallThresholdUnit || !this.rainfallThresholdPeriodMinutes)
  ) {
    this.invalidate(
      'rainfallThresholdPeriodMinutes',
      'Rainfall threshold unit and accumulation period are required'
    );
  }
  if (
    !hasRainfallThresholds
    && (this.rainfallThresholdUnit || this.rainfallThresholdPeriodMinutes !== undefined)
  ) {
    this.invalidate(
      'rainfallThresholdUnit',
      'Rainfall threshold metadata requires both rainfall thresholds'
    );
  }
});

locationSchema.index(
  { province: 1, district: 1, locationName: 1, riverName: 1 },
  { unique: true, name: 'unique_monitored_location' }
);
locationSchema.index({ monitored: 1, province: 1, district: 1 });
locationSchema.index({ latitude: 1, longitude: 1 });

module.exports = mongoose.model('Location', locationSchema);
