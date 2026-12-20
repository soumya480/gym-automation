const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true },
    message: { type: String, required: [true, 'Message is required'] },
    audience: { type: String, enum: ['all', 'members', 'trainers'], default: 'all' },
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Announcement', announcementSchema);
