const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  userName: {
    type: String,
    required: true,
    trim: true,
    unique: true,
  },
  userEmail: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    unique: true,
  },
  userPassword: {
    type: String,
    required: true,
    select: false,
  },
  userPhoneNumber: {
    type: String,
    required: true,
    trim: true,
    unique: true,
  },
  userRole: {
    type: String,
    enum: ['admin', 'user'],
    default: 'user',
  },
  userAddress: {
    type: String,
    required: true,
    trim: true,
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  emailVerificationOtpHash: {
    type: String,
    select: false,
  },
  emailVerificationOtpExpiresAt: {
    type: Date,
    select: false,
  },
  passwordResetOtpHash: {
    type: String,
    select: false,
  },
  passwordResetOtpExpiresAt: {
    type: Date,
    select: false,
  },
}, {
  timestamps: true,
});

const User = mongoose.model('user', userSchema);

module.exports = User;
