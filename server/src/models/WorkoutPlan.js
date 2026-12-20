const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const exerciseSchema = new mongoose.Schema(
  { name: { type: String, required: true }, sets: Number, reps: String, rest: String, notes: String },
  { _id: false }
);

const workoutPlanSchema = new mongoose.Schema(
  {
    member: { type: ObjectId, ref: 'User', required: true, index: true },
    trainer: { type: ObjectId, ref: 'User', required: true },
    title: { type: String, required: [true, 'Title is required'], trim: true },
    goal: String,
    startDate: { type: Date, default: Date.now },
    days: [{ day: String, focus: String, exercises: [exerciseSchema], _id: false }],
    notes: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('WorkoutPlan', workoutPlanSchema);
