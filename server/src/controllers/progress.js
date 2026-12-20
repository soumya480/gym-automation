const Progress = require('../models/Progress');
const { asyncHandler, HttpError, str } = require('../utils/helpers');
const { canAccessMember } = require('../services/access');

exports.list = asyncHandler(async (req, res) => {
  const memberId = req.user.role === 'member' ? String(req.user._id) : str(req.query.member);
  if (!memberId) throw new HttpError(400, 'Member is required');
  if (!(await canAccessMember(req.user, memberId))) throw new HttpError(403, 'You do not have access to this member');
  res.json(await Progress.find({ member: memberId }).sort({ date: 1 }).limit(500));
});

exports.create = asyncHandler(async (req, res) => {
  const memberId = req.user.role === 'member' ? String(req.user._id) : req.body.member;
  if (!memberId) throw new HttpError(400, 'Member is required');
  if (!(await canAccessMember(req.user, memberId))) throw new HttpError(403, 'You do not have access to this member');
  const body = { ...req.body };
  ['_id', 'bmi', 'recordedBy'].forEach((k) => delete body[k]);
  if (!body.weight && !body.bodyFat && !body.waist && !body.chest) {
    throw new HttpError(400, 'Enter at least one measurement');
  }
  const entry = await Progress.create({ ...body, member: memberId, recordedBy: req.user._id });
  res.status(201).json(entry);
});

exports.remove = asyncHandler(async (req, res) => {
  const entry = await Progress.findById(req.params.id);
  if (!entry) throw new HttpError(404, 'Entry not found');
  if (!(await canAccessMember(req.user, entry.member))) throw new HttpError(403, 'You do not have access to this entry');
  await entry.deleteOne();
  res.json({ message: 'Deleted' });
});
