const mongoose = require('mongoose');

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Plan name is required'], trim: true },
    description: String,
    durationDays: { type: Number, required: [true, 'Duration is required'], min: 1 },
    price: { type: Number, required: [true, 'Price is required'], min: 0 },
    features: [String],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Plan', planSchema);
