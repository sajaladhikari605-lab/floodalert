const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['public'],
    required: true,
  },
  participants: {
    type: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'user',
    }],
    required: true,
    validate: {
      validator: (participants) => participants.length === 0,
      message: 'The public emergency room does not have a participant list',
    },
  },
  title: {
    type: String,
    trim: true,
    minlength: 2,
    maxlength: 100,
    required: true,
  },
  lastMessage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message',
    default: null,
  },
  lastMessageAt: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
});

conversationSchema.index(
  { type: 1 },
  {
    unique: true,
    partialFilterExpression: { type: 'public' },
    name: 'unique_public_emergency_chat',
  }
);

module.exports = mongoose.model('Conversation', conversationSchema);
