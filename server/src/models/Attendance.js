const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const attendanceSchema = new mongoose.Schema(
  {
    member: { type: ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true, index: true }, // YYYY-MM-DD in gym timezone
    checkIn: { type: Date, default: Date.now },
    checkOut: Date,
    method: { type: String, enum: ['qr', 'manual', 'self'], default: 'manual' },
    markedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

attendanceSchema.index({ member: 1, date: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
