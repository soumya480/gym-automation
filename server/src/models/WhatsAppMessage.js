const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One row per WhatsApp message we tried to send (the activity log + the "already sent" guard).
const schema = new mongoose.Schema(
  {
    member: { type: ObjectId, ref: 'User', index: true },
    offer: { type: ObjectId, ref: 'Offer', index: true },
    to: String, // normalized number, digits only, with country code
    kind: { type: String, enum: ['reminder', 'lapsed', 'birthday', 'offer', 'test'], required: true },
    template: String,
    text: String, // human-readable version of what was sent
    status: { type: String, enum: ['queued', 'sent', 'delivered', 'read', 'failed', 'skipped', 'simulated'], default: 'queued', index: true },
    error: String,
    providerId: { type: String, index: true },
    // Prevents sending the same reminder/offer to the same person twice. Only set while a real send is possible.
    dedupeKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WhatsAppMessage', schema);
