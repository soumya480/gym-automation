const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const bookingSchema = new mongoose.Schema(
  {
    gymClass: { type: ObjectId, ref: 'GymClass', required: true, index: true },
    member: { type: ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['booked', 'cancelled'], default: 'booked' },
  },
  { timestamps: true }
);

bookingSchema.index({ gymClass: 1, member: 1 }, { unique: true });

module.exports = mongoose.model('Booking', bookingSchema);
