const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const dietPlanSchema = new mongoose.Schema(
  {
    member: { type: ObjectId, ref: 'User', required: true, index: true },
    trainer: { type: ObjectId, ref: 'User', required: true },
    title: { type: String, required: [true, 'Title is required'], trim: true },
    goal: String,
    caloriesTarget: Number,
    meals: [{ name: String, time: String, items: String, calories: Number, _id: false }],
    notes: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('DietPlan', dietPlanSchema);
