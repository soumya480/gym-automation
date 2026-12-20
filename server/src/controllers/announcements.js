const Announcement = require('../models/Announcement');
const User = require('../models/User');
const { asyncHandler, HttpError } = require('../utils/helpers');
const { notifyUsers } = require('../services/notify');

exports.list = asyncHandler(async (req, res) => {
  const q = {};
  if (req.user.role === 'member') q.audience = { $in: ['all', 'members'] };
  if (req.user.role === 'trainer') q.audience = { $in: ['all', 'trainers'] };
  res.json(await Announcement.find(q).populate('createdBy', 'name').sort({ createdAt: -1 }).limit(100));
});

exports.create = asyncHandler(async (req, res) => {
  const { title, message, audience = 'all' } = req.body;
  const doc = await Announcement.create({ title, message, audience, createdBy: req.user._id });

  const roles = audience === 'members' ? ['member'] : audience === 'trainers' ? ['trainer'] : ['member', 'trainer'];
  const users = await User.find({ role: { $in: roles }, status: 'active' }).select('name email');
  // fire-and-forget so a large audience / slow SMTP never blocks the request
  notifyUsers(users, { title, message, type: 'announcement', email: true }).catch((e) => console.error(e.message));

  res.status(201).json(doc);
});

exports.update = asyncHandler(async (req, res) => {
  const doc = await Announcement.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Announcement not found');
  ['title', 'message', 'audience'].forEach((k) => {
    if (req.body[k] !== undefined) doc[k] = req.body[k];
  });
  await doc.save();
  res.json(doc);
});

exports.remove = asyncHandler(async (req, res) => {
  const doc = await Announcement.findByIdAndDelete(req.params.id);
  if (!doc) throw new HttpError(404, 'Announcement not found');
  res.json({ message: 'Deleted' });
});
