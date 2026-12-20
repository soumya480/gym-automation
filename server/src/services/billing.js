const Membership = require('../models/Membership');
const Payment = require('../models/Payment');
const Plan = require('../models/Plan');
const User = require('../models/User');
const { HttpError, addDays, startOfDay, endOfDay } = require('../utils/helpers');

/**
 * Create a membership for a member on a plan.
 * If the member already has a running/queued membership, the new one starts the day after it ends,
 * so purchased days are never lost.
 */
async function createMembership({ memberId, planId, startDate, discount = 0, note, createdBy }) {
  const [member, plan] = await Promise.all([User.findById(memberId), Plan.findById(planId)]);
  if (!member || member.role !== 'member') throw new HttpError(404, 'Member not found');
  if (!plan) throw new HttpError(404, 'Plan not found');
  if (!plan.isActive) throw new HttpError(400, 'This plan is not available');

  if (await Membership.exists({ member: memberId, status: 'frozen' })) {
    throw new HttpError(400, 'Unfreeze the current membership before adding a new one');
  }

  const today = startOfDay();
  let start = startDate ? startOfDay(new Date(startDate)) : today;
  if (!startDate) {
    const latest = await Membership.findOne({ member: memberId, status: { $in: ['active', 'upcoming'] } }).sort({
      endDate: -1,
    });
    if (latest && latest.endDate >= today) start = startOfDay(addDays(latest.endDate, 1));
  }

  const end = endOfDay(addDays(start, plan.durationDays - 1));
  const disc = Math.max(0, Number(discount) || 0);
  const amount = Math.max(0, plan.price - disc);

  return Membership.create({
    member: memberId,
    plan: planId,
    startDate: start,
    endDate: end,
    status: start > new Date() ? 'upcoming' : 'active',
    amount,
    discount: disc,
    note,
    createdBy,
  });
}

/** Record a paid payment and, if linked, bump the membership's paidAmount. */
async function recordPayment({ memberId, membershipId, amount, method = 'cash', note, receivedBy }) {
  const payment = await Payment.create({
    member: memberId,
    membership: membershipId || undefined,
    amount,
    method,
    note,
    status: 'paid',
    receivedBy,
  });
  if (membershipId) await Membership.findByIdAndUpdate(membershipId, { $inc: { paidAmount: amount } });
  return payment;
}

/** True when the member has a membership that is valid right now. */
async function hasActiveMembership(memberId) {
  const now = new Date();
  return !!(await Membership.exists({
    member: memberId,
    status: 'active',
    startDate: { $lte: now },
    endDate: { $gte: now },
  }));
}

module.exports = { createMembership, recordPayment, hasActiveMembership };
