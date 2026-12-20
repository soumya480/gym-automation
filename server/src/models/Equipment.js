const mongoose = require('mongoose');

const equipmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true },
    category: { type: String, enum: ['cardio', 'strength', 'free-weights', 'accessories', 'other'], default: 'other' },
    quantity: { type: Number, default: 1, min: 0 },
    status: { type: String, enum: ['working', 'maintenance', 'out_of_order'], default: 'working', index: true },
    purchaseDate: Date,
    cost: { type: Number, min: 0 },
    lastServiceDate: Date,
    nextServiceDate: Date,
    notes: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Equipment', equipmentSchema);
