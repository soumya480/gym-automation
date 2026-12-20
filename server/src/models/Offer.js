const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const offerSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Name is required'], trim: true }, // internal name, e.g. "New Year 20% off"
    message: { type: String, required: [true, 'Message is required'], trim: true, maxlength: [400, 'Message can be at most 400 characters'] },
    audience: { type: String, enum: ['all', 'active', 'expiring', 'expired'], default: 'all' },
    sendAt: Date, // when set (and in the future) the offer is sent automatically at that time
    status: { type: String, enum: ['draft', 'scheduled', 'sending', 'sent'], default: 'draft', index: true },
    stats: {
      total: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      simulated: { type: Number, default: 0 },
    },
    sentAt: Date,
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Offer', offerSchema);
