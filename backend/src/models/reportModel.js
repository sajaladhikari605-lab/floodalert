const mongoose = require('mongoose');

const reportLocationSchema = new mongoose.Schema({
  locationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Location',
  },
  latitude: {
    type: Number,
    min: -90,
    max: 90,
  },
  longitude: {
    type: Number,
    min: -180,
    max: 180,
  },
  placeName: {
    type: String,
    trim: true,
    maxlength: 160,
  },
  district: {
    type: String,
    trim: true,
    maxlength: 100,
  },
  province: {
    type: String,
    trim: true,
    maxlength: 100,
  },
}, {
  _id: false,
});

reportLocationSchema.pre('validate', function validateLocationDetails() {
  const hasLatitude = this.latitude !== undefined;
  const hasLongitude = this.longitude !== undefined;
  const hasCoordinates = hasLatitude && hasLongitude;
  const hasLocationDescription = Boolean(this.placeName || this.district || this.province);

  if (hasLatitude !== hasLongitude) {
    this.invalidate(
      hasLatitude ? 'longitude' : 'latitude',
      'Latitude and longitude must be provided together'
    );
  }
  if (!this.locationId && !hasCoordinates && !hasLocationDescription) {
    this.invalidate(
      'district',
      'A report location requires coordinates, a saved location, or district/province details'
    );
  }
});

const reportSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'user',
    required: true,
  },
  clientReportId: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 36,
  },
  location: {
    type: reportLocationSchema,
    required: true,
  },
  description: {
    type: String,
    required: true,
    trim: true,
    minlength: 10,
    maxlength: 2000,
  },
  reportType: {
    type: String,
    required: true,
    enum: [
      'flooding',
      'rising_water',
      'heavy_rainfall',
      'road_blocked',
      'infrastructure_damage',
      'other',
      'sos',
    ],
  },
  sosStatus: {
    type: String,
    enum: ['active', 'resolved'],
  },
  lastLocationAt: {
    type: Date,
  },
  imageUrl: {
    type: String,
    trim: true,
    maxlength: 2048,
  },
  verificationStatus: {
    type: String,
    enum: ['pending', 'verified', 'rejected'],
    default: 'pending',
    required: true,
  },
}, {
  timestamps: true,
});

reportSchema.index(
  { userId: 1, clientReportId: 1 },
  { unique: true, name: 'unique_client_report_per_user' }
);
reportSchema.index({ verificationStatus: 1, createdAt: -1 });
reportSchema.index({ 'location.locationId': 1, createdAt: -1 });
reportSchema.index({ 'location.district': 1, createdAt: -1 });
reportSchema.index(
  { userId: 1 },
  {
    unique: true,
    partialFilterExpression: { reportType: 'sos', sosStatus: 'active' },
    name: 'one_active_sos_per_user',
  }
);

module.exports = mongoose.model('Report', reportSchema);
