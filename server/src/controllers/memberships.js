const Membership = require('../models/Membership');
const User = require('../models/User');
const { asyncHandler, HttpError, str, addDays, endOfDay } = require('../utils/helpers');
const { assignedMemberIds } = require('../services/access');
const { createMembership, recordPayment } = require('../services/billing');
const { notifyUsers } = require('../services/notify');

const populateAll = (q) => q.populate('member', 'name memberCode phone email').populate('plan', 'name durationDays price');

exports.list = asyncHandler(async (req, res) => {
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

  const status = str(req.query.status);
  if (status) q.status = status;
  const expiring = Number(str(req.query.expiringInDays));
  if (expiring > 0) {
    q.status = 'active';
    q.endDate = { $gte: new Date(), $lte: endOfDay(addDays(new Date(), expiring)) };
  }

  res.json(await populateAll(Membership.find(q).sort({ endDate: -1 }).limit(500)));
});

exports.assign = asyncHandler(async (req, res) => {
  const { member, plan, startDate, discount, paidAmount, method, note } = req.body;
  if (!member || !plan) throw new HttpError(400, 'Member and plan are required');

  const membership = await createMembership({ memberId: member, planId: plan, startDate, discount, note, createdBy: req.user._id });

  const paid = Number(paidAmount) || 0;
  if (paid > 0) {
    if (paid > membership.amount) {
      await membership.deleteOne();
      throw new HttpError(400, 'Paid amount cannot exceed the payable amount');
    }
    await recordPayment({ memberId: member, membershipId: membership._id, amount: paid, method, receivedBy: req.user._id });
  }

  const target = await User.findById(member);
  await notifyUsers([target], {
    title: 'Membership activated',
    message: `Your membership is set up and valid until ${membership.endDate.toDateString()}.`,
    type: 'payment',
    email: true,
  });

  res.status(201).json(await populateAll(Membership.findById(membership._id)));
});

exports.renew = asyncHandler(async (req, res) => {
  const old = await Membership.findById(req.params.id);
  if (!old) throw new HttpError(404, 'Membership not found');
  const membership = await createMembership({
    memberId: old.member,
    planId: req.body.plan || old.plan,
    discount: req.body.discount,
    createdBy: req.user._id,
  });
  const paid = Number(req.body.paidAmount) || 0;
  if (paid > 0) {
    if (paid > membership.amount) {
      await membership.deleteOne();
      throw new HttpError(400, 'Paid amount cannot exceed the payable amount');
    }
    await recordPayment({ memberId: old.member, membershipId: membership._id, amount: paid, method: req.body.method, receivedBy: req.user._id });
  }
  res.status(201).json(await populateAll(Membership.findById(membership._id)));
});

exports.freeze = asyncHandler(async (req, res) => {
  const m = await Membership.findById(req.params.id);
  if (!m) throw new HttpError(404, 'Membership not found');
  if (m.status !== 'active') throw new HttpError(400, 'Only an active membership can be frozen');
  m.status = 'frozen';
  m.frozenAt = new Date();
  await m.save();
  res.json(m);
});

// Unfreezing pushes the end date (and any queued memberships) out by the days spent frozen
exports.unfreeze = asyncHandler(async (req, res) => {
  const m = await Membership.findById(req.params.id);
  if (!m) throw new HttpError(404, 'Membership not found');
  if (m.status !== 'frozen') throw new HttpError(400, 'This membership is not frozen');
  const days = Math.max(1, Math.ceil((Date.now() - m.frozenAt.getTime()) / 86400000));
  const ms = days * 86400000;
  m.endDate = new Date(m.endDate.getTime() + ms);
  m.status = 'active';
  m.frozenAt = undefined;
  await m.save();
  await Membership.updateMany({ member: m.member, status: 'upcoming' }, [
    { $set: { startDate: { $add: ['$startDate', ms] }, endDate: { $add: ['$endDate', ms] } } },
  ]);
  res.json(m);
});

exports.cancel = asyncHandler(async (req, res) => {
  const m = await Membership.findById(req.params.id);
  if (!m) throw new HttpError(404, 'Membership not found');
  m.status = 'cancelled';
  await m.save();
  res.json(m);
});
