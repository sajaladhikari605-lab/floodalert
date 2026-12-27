const mongoose = require('mongoose');

const deliveryReceiptSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'user',
    required: true,
  },
  deliveredAt: {
    type: Date,
    default: null,
  },
  readAt: {
    type: Date,
    default: null,
  },
}, {
  _id: false,
});

const messageSchema = new mongoose.Schema({
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
  },
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'user',
  },
  guestId: {
    type: String,
    trim: true,
    lowercase: true,
    match: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    select: false,
  },
  guestName: {
    type: String,
    trim: true,
    maxlength: 40,
  },
  messageType: {
    type: String,
    enum: ['text'],
    default: 'text',
    required: true,
  },
  messageContent: {
    type: String,
    trim: true,
    minlength: 1,
    maxlength: 5000,
    required: true,
  },
  clientMessageId: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 36,
    required: true,
  },
  sentAt: {
    type: Date,
    default: Date.now,
    required: true,
  },
  deliveredAt: {
    type: Date,
    default: null,
  },
  readAt: {
    type: Date,
    default: null,
  },
  receipts: {
    type: [deliveryReceiptSchema],
    default: [],
  },
  syncStatus: {
    type: String,
    enum: ['pending', 'synced'],
    default: 'synced',
    required: true,
  },
}, {
  timestamps: true,
});

messageSchema.pre('validate', function validateSenderIdentity() {
  if (Boolean(this.senderId) === Boolean(this.guestId)) {
    this.invalidate('senderId', 'A message must have exactly one sender identity');
  }
});

messageSchema.index(
  { senderId: 1, clientMessageId: 1 },
  { unique: true, name: 'unique_client_message_per_sender' }
);
messageSchema.index(
  { guestId: 1, clientMessageId: 1 },
  {
    unique: true,
    partialFilterExpression: { guestId: { $type: 'string' } },
    name: 'unique_guest_client_message',
  }
);
messageSchema.index({ conversationId: 1, sentAt: 1, _id: 1 });
messageSchema.index({ 'receipts.userId': 1, 'receipts.deliveredAt': 1, sentAt: 1, _id: 1 });

module.exports = mongoose.model('Message', messageSchema);
