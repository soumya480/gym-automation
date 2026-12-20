const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const gymClassSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true },
    description: String,
    trainer: { type: ObjectId, ref: 'User', required: true, index: true },
    startsAt: { type: Date, required: [true, 'Start time is required'], index: true },
    endsAt: { type: Date, required: [true, 'End time is required'] },
    capacity: { type: Number, default: 20, min: 1 },
    location: String,
    status: { type: String, enum: ['scheduled', 'cancelled'], default: 'scheduled' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GymClass', gymClassSchema);
