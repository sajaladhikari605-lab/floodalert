const mongoose = require('mongoose');

const dataQualitySchema = new mongoose.Schema({
  confidence: {
    type: Number,
    required: true,
    min: 0,
    max: 1,
  },
  quality: {
    type: String,
    required: true,
    enum: ['high', 'medium', 'low', 'simulated'],
  },
  notes: {
    type: String,
    trim: true,
    maxlength: 500,
  },
}, {
  _id: false,
});

const readingSchema = new mongoose.Schema({
  locationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Location',
    required: true,
  },
  rainfall: {
    type: Number,
    min: 0,
  },
  rainfallUnit: {
    type: String,
    enum: ['mm', 'in'],
  },
  rainfallPeriodMinutes: {
    type: Number,
    min: 1,
    max: 10080,
    validate: Number.isInteger,
  },
  riverWaterLevel: {
    type: Number,
  },
  riverWaterLevelUnit: {
    type: String,
    enum: ['m', 'cm', 'ft'],
  },
  source: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  externalRecordId: {
    type: String,
    trim: true,
    maxlength: 200,
  },
  recordedAt: {
    type: Date,
    required: true,
  },
  dataQuality: {
    type: dataQualitySchema,
    required: true,
  },
}, {
  timestamps: true,
});

readingSchema.pre('validate', function validateMeasurement() {
  const hasRainfall = this.rainfall !== undefined && this.rainfall !== null;
  const hasWaterLevel = this.riverWaterLevel !== undefined && this.riverWaterLevel !== null;

  if (!hasRainfall && !hasWaterLevel) {
    this.invalidate('rainfall', 'A reading must include rainfall or river water level');
  }
  if (hasRainfall && !this.rainfallUnit) {
    this.invalidate('rainfallUnit', 'A rainfall unit is required when rainfall is provided');
  }
  if (hasRainfall && !this.rainfallPeriodMinutes) {
    this.invalidate(
      'rainfallPeriodMinutes',
      'A rainfall accumulation period is required when rainfall is provided'
    );
  }
  if (!hasRainfall && this.rainfallUnit) {
    this.invalidate('rainfallUnit', 'A rainfall unit cannot be provided without rainfall');
  }
  if (!hasRainfall && this.rainfallPeriodMinutes !== undefined) {
    this.invalidate(
      'rainfallPeriodMinutes',
      'A rainfall accumulation period cannot be provided without rainfall'
    );
  }
  if (hasWaterLevel && !this.riverWaterLevelUnit) {
    this.invalidate(
      'riverWaterLevelUnit',
      'A water-level unit is required when river water level is provided'
    );
  }
  if (!hasWaterLevel && this.riverWaterLevelUnit) {
    this.invalidate(
      'riverWaterLevelUnit',
      'A water-level unit cannot be provided without a river water level'
    );
  }
});

readingSchema.index({ locationId: 1, recordedAt: -1 }, { name: 'readings_by_location_time' });
readingSchema.index(
  { locationId: 1, source: 1, recordedAt: 1 },
  { unique: true, name: 'unique_source_reading_per_location_time' }
);
readingSchema.index(
  { locationId: 1, source: 1, externalRecordId: 1 },
  {
    unique: true,
    partialFilterExpression: { externalRecordId: { $type: 'string' } },
    name: 'unique_external_reading_id_per_source',
  }
);

module.exports = mongoose.model('Reading', readingSchema);
