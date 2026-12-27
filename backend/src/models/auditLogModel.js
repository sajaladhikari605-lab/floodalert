const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'user',
    required: true,
  },
  action: {
    type: String,
    enum: [
      'location.created',
      'location.updated',
      'report.reviewed',
      'alert.created',
      'alert.resolved',
      'alert.corrected',
    ],
    required: true,
  },
  targetType: {
    type: String,
    enum: ['location', 'report', 'alert'],
    required: true,
  },
  targetId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  details: {
    changedFields: [{
      type: String,
      trim: true,
      maxlength: 80,
    }],
    fromStatus: {
      type: String,
      trim: true,
      maxlength: 40,
    },
    toStatus: {
      type: String,
      trim: true,
      maxlength: 40,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

auditLogSchema.index({ createdAt: -1, _id: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
