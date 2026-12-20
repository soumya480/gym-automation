const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const progressSchema = new mongoose.Schema(
  {
    member: { type: ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, default: Date.now, index: true },
    weight: Number, // kg
    height: Number, // cm
    bmi: Number,
    bodyFat: Number, // %
    chest: Number,
    waist: Number,
    hips: Number,
    arms: Number,
    thighs: Number,
    notes: String,
    recordedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

progressSchema.pre('save', function calcBmi() {
  if (this.weight && this.height) {
    const m = this.height / 100;
    this.bmi = Math.round((this.weight / (m * m)) * 10) / 10;
  }
});

module.exports = mongoose.model('Progress', progressSchema);
