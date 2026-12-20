const User = require('../models/User');
const Membership = require('../models/Membership');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Attendance = require('../models/Attendance');
const Equipment = require('../models/Equipment');
const GymClass = require('../models/GymClass');
const Booking = require('../models/Booking');
const Progress = require('../models/Progress');
const WorkoutPlan = require('../models/WorkoutPlan');
const DietPlan = require('../models/DietPlan');
const Announcement = require('../models/Announcement');
const { asyncHandler, dateStr, addDays, endOfDay, startOfMonth } = require('../utils/helpers');
const { assignedMemberIds } = require('../services/access');

const tz = () => process.env.TZ || 'Asia/Kolkata';

// Last `n` months as [{ key: '2026-12', label: 'Dec' }, ...] oldest first
function lastMonths(n) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    return { key: `${d.getFullYear()}-${d.getMonth() + 1}`, label: d.toLocaleString('en', { month: 'short' }) };
  });
}

const monthlySum = (Model, dateField, match, valueExpr) =>
  Model.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          y: { $year: { date: `$${dateField}`, timezone: tz() } },
          m: { $month: { date: `$${dateField}`, timezone: tz() } },
        },
        total: { $sum: valueExpr },
      },
    },
  ]);

const toMap = (rows) => new Map(rows.map((r) => [`${r._id.y}-${r._id.m}`, r.total]));

exports.admin = asyncHandler(async (req, res) => {
  const now = new Date();
  const monthStart = startOfMonth(now);
  const months = lastMonths(6);
  const seriesFrom = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const today = dateStr();

  const [
    totalMembers, totalTrainers, activeMemberships, todayCheckins, inside,
    monthRevenueAgg, monthExpenseAgg, expiringSoon, revenueRows, expenseRows, memberRows,
    planDist, attendanceRows, duesAgg, equipmentIssues, recentPayments, recentCheckins,
  ] = await Promise.all([
    User.countDocuments({ role: 'member', status: 'active' }),
    User.countDocuments({ role: 'trainer', status: 'active' }),
    Membership.countDocuments({ status: 'active' }),
    Attendance.countDocuments({ date: today }),
    Attendance.countDocuments({ date: today, checkOut: null }),
    Payment.aggregate([{ $match: { status: 'paid', paidAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Expense.aggregate([{ $match: { date: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Membership.find({ status: 'active', endDate: { $gte: now, $lte: endOfDay(addDays(now, 7)) } })
      .populate('member', 'name phone memberCode')
      .populate('plan', 'name')
      .sort({ endDate: 1 })
      .limit(10),
    monthlySum(Payment, 'paidAt', { status: 'paid', paidAt: { $gte: seriesFrom } }, '$amount'),
    monthlySum(Expense, 'date', { date: { $gte: seriesFrom } }, '$amount'),
    monthlySum(User, 'createdAt', { role: 'member', createdAt: { $gte: seriesFrom } }, 1),
    Membership.aggregate([
      { $match: { status: { $in: ['active', 'frozen'] } } },
      { $group: { _id: '$plan', count: { $sum: 1 } } },
      { $lookup: { from: 'plans', localField: '_id', foreignField: '_id', as: 'plan' } },
      { $project: { _id: 0, count: 1, name: { $ifNull: [{ $arrayElemAt: ['$plan.name', 0] }, 'Unknown'] } } },
    ]),
    Attendance.aggregate([
      { $match: { date: { $gte: dateStr(addDays(now, -13)) } } },
      { $group: { _id: '$date', count: { $sum: 1 } } },
    ]),
    Membership.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      { $project: { due: { $subtract: ['$amount', '$paidAmount'] } } },
      { $match: { due: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: '$due' }, count: { $sum: 1 } } },
    ]),
    Equipment.countDocuments({
      $or: [{ status: { $ne: 'working' } }, { nextServiceDate: { $lte: endOfDay(addDays(now, 7)) } }],
    }),
    Payment.find({ status: 'paid' }).sort({ paidAt: -1 }).limit(6).populate('member', 'name').select('member amount method paidAt invoiceNo'),
    Attendance.find().sort({ checkIn: -1 }).limit(6).populate('member', 'name').select('member checkIn checkOut'),
  ]);

  const rev = toMap(revenueRows);
  const exp = toMap(expenseRows);
  const mem = toMap(memberRows);
  const monthly = months.map((m) => ({
    month: m.label,
    revenue: rev.get(m.key) || 0,
    expenses: exp.get(m.key) || 0,
    newMembers: mem.get(m.key) || 0,
  }));

  const attMap = new Map(attendanceRows.map((r) => [r._id, r.count]));
  const attendanceSeries = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(now, -(13 - i));
    return { date: dateStr(d).slice(5), count: attMap.get(dateStr(d)) || 0 };
  });

  const monthRevenue = monthRevenueAgg[0]?.total || 0;
  const monthExpenses = monthExpenseAgg[0]?.total || 0;

  res.json({
    stats: {
      totalMembers, totalTrainers, activeMemberships, todayCheckins, inside,
      monthRevenue, monthExpenses, monthProfit: monthRevenue - monthExpenses,
      pendingDues: duesAgg[0]?.total || 0, pendingDuesCount: duesAgg[0]?.count || 0,
      equipmentIssues,
    },
    monthly,
    planDistribution: planDist,
    attendanceSeries,
    expiringSoon,
    recentPayments,
    recentCheckins,
  });
});

exports.trainer = asyncHandler(async (req, res) => {
  const now = new Date();
  const ids = await assignedMemberIds(req.user._id);
  const [expiring, todayCheckins, classes, workouts] = await Promise.all([
    Membership.find({ member: { $in: ids }, status: 'active', endDate: { $gte: now, $lte: endOfDay(addDays(now, 7)) } })
      .populate('member', 'name phone memberCode')
      .populate('plan', 'name')
      .sort({ endDate: 1 })
      .limit(10),
    Attendance.countDocuments({ date: dateStr(), member: { $in: ids } }),
    GymClass.find({ trainer: req.user._id, status: 'scheduled', startsAt: { $gte: now } }).sort({ startsAt: 1 }).limit(5),
    WorkoutPlan.countDocuments({ trainer: req.user._id }),
  ]);

  const counts = await Booking.aggregate([
    { $match: { gymClass: { $in: classes.map((c) => c._id) }, status: 'booked' } },
    { $group: { _id: '$gymClass', n: { $sum: 1 } } },
  ]);
  const cm = new Map(counts.map((c) => [String(c._id), c.n]));

  res.json({
    stats: { myMembers: ids.length, todayCheckins, upcomingClasses: classes.length, workoutPlans: workouts },
    expiring,
    classes: classes.map((c) => ({ ...c.toObject(), bookedCount: cm.get(String(c._id)) || 0 })),
  });
});

function streakOf(dates) {
  const set = new Set(dates);
  let d = new Date();
  if (!set.has(dateStr(d))) d = addDays(d, -1);
  let n = 0;
  while (set.has(dateStr(d))) {
    n += 1;
    d = addDays(d, -1);
  }
  return n;
}

exports.member = asyncHandler(async (req, res) => {
  const me = req.user._id;
  const now = new Date();

  const [memberships, attendance, totalVisits, progress, bookings, workouts, diets, announcements, user] = await Promise.all([
    Membership.find({ member: me, status: { $in: ['active', 'frozen', 'upcoming', 'expired'] } }).populate('plan').sort({ endDate: -1 }),
    Attendance.find({ member: me, date: { $gte: dateStr(addDays(now, -90)) } }).select('date'),
    Attendance.countDocuments({ member: me }),
    Progress.find({ member: me }).sort({ date: 1 }),
    Booking.find({ member: me, status: 'booked' }).populate({
      path: 'gymClass',
      match: { startsAt: { $gte: now }, status: 'scheduled' },
      populate: { path: 'trainer', select: 'name' },
    }),
    WorkoutPlan.countDocuments({ member: me }),
    DietPlan.countDocuments({ member: me }),
    Announcement.find({ audience: { $in: ['all', 'members'] } }).sort({ createdAt: -1 }).limit(3),
    User.findById(me).populate('trainer', 'name phone'),
  ]);

  const current =
    memberships.find((m) => ['active', 'frozen'].includes(m.status)) ||
    memberships.find((m) => m.status === 'upcoming') ||
    memberships[0] ||
    null;
  const allMemberships = await Membership.find({ member: me, status: { $ne: 'cancelled' } });
  const dues = allMemberships.reduce((s, m) => s + Math.max(0, m.amount - m.paidAmount), 0);

  const monthPrefix = dateStr().slice(0, 7);
  const dates = attendance.map((a) => a.date);
  const attended = new Set(dates);
  // last 7 days, oldest first, for the weekly strip on the member dashboard
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = dateStr(addDays(now, i - 6));
    return { date: d, present: attended.has(d) };
  });

  res.json({
    week,
    membership: current,
    dues,
    trainer: user.trainer || null,
    memberCode: user.memberCode,
    selfCheckin: process.env.ALLOW_SELF_CHECKIN === 'true',
    stats: {
      visitsThisMonth: new Set(dates.filter((d) => d.startsWith(monthPrefix))).size,
      totalVisits,
      streak: streakOf(dates),
      workoutPlans: workouts,
      dietPlans: diets,
    },
    progress: { first: progress[0] || null, latest: progress[progress.length - 1] || null },
    upcomingClasses: bookings
      .filter((b) => b.gymClass)
      .map((b) => b.gymClass)
      .sort((a, b) => a.startsAt - b.startsAt)
      .slice(0, 5),
    announcements,
  });
});
