const User = require('../models/User');
const { asyncHandler, HttpError, str } = require('../utils/helpers');
const { assignedMemberIds, canAccessMember } = require('../services/access');
const { notifyUsers } = require('../services/notify');

/**
 * Shared controller for trainer-authored member programs (workout plans, diet plans).
 * Members read their own; trainers manage plans for their assigned members; admins manage all.
 */
module.exports = (Model, label) => ({
  list: asyncHandler(async (req, res) => {
    const q = {};
    const wanted = str(req.query.member);
    if (req.user.role === 'member') {
      q.member = req.user._id;
    } else if (req.user.role === 'trainer') {
      const ids = await assignedMemberIds(req.user._id);
      if (wanted) {
        if (!ids.some((i) => String(i) === wanted)) return res.json([]);
        q.member = wanted;
      } else {
        q.member = { $in: ids };
      }
    } else if (wanted) {
      q.member = wanted;
    }
    res.json(
      await Model.find(q).populate('member', 'name memberCode').populate('trainer', 'name').sort({ createdAt: -1 }).limit(200)
    );
  }),

  create: asyncHandler(async (req, res) => {
    const { member, ...rest } = req.body;
    if (!member) throw new HttpError(400, 'Member is required');
    if (!(await canAccessMember(req.user, member))) throw new HttpError(403, 'This member is not assigned to you');
    const target = await User.findOne({ _id: member, role: 'member' });
    if (!target) throw new HttpError(404, 'Member not found');
    delete rest._id;
    delete rest.trainer;
    const doc = await Model.create({ ...rest, member, trainer: req.user._id });
    await notifyUsers([target], {
      title: `New ${label} assigned`,
      message: `Your trainer ${req.user.name} added a new ${label}: "${doc.title}".`,
      type: 'info',
    });
    res.status(201).json(doc);
  }),

  update: asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc) throw new HttpError(404, `${label} not found`);
    if (req.user.role === 'trainer' && String(doc.trainer) !== String(req.user._id)) {
      throw new HttpError(403, `You can only edit ${label}s you created`);
    }
    const body = { ...req.body };
    ['_id', 'member', 'trainer'].forEach((k) => delete body[k]);
    doc.set(body);
    await doc.save();
    res.json(doc);
  }),

  remove: asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc) throw new HttpError(404, `${label} not found`);
    if (req.user.role === 'trainer' && String(doc.trainer) !== String(req.user._id)) {
      throw new HttpError(403, `You can only delete ${label}s you created`);
    }
    await doc.deleteOne();
    res.json({ message: 'Deleted' });
  }),
});
