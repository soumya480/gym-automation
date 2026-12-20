const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { asyncHandler, HttpError, str, dateStr } = require('../utils/helpers');
const { assignedMemberIds } = require('../services/access');
const { hasActiveMembership } = require('../services/billing');

async function resolveMember(req) {
  if (req.user.role === 'member') return req.user;
  const code = str(req.body.memberCode)?.trim().toUpperCase();
  const id = str(req.body.member);
  if (code) return User.findOne({ memberCode: code, role: 'member' });
  if (id) return User.findOne({ _id: id, role: 'member' });
  return null;
}

exports.checkIn = asyncHandler(async (req, res) => {
  if (req.user.role === 'member' && process.env.ALLOW_SELF_CHECKIN !== 'true') {
    throw new HttpError(403, 'Self check-in is disabled. Show your QR code at the front desk.');
  }
  const member = await resolveMember(req);
  if (!member) throw new HttpError(404, 'Member not found');
  if (member.status !== 'active') throw new HttpError(403, 'This member account is inactive');
  if (!(await hasActiveMembership(member._id))) {
    throw new HttpError(403, `${member.name} has no active membership. Please renew to check in.`);
  }

  const today = dateStr();
  if (await Attendance.exists({ member: member._id, date: today, checkOut: null })) {
    throw new HttpError(409, `${member.name} is already checked in`);
  }

  const method = req.user.role === 'member' ? 'self' : req.body.method === 'qr' ? 'qr' : 'manual';
  const record = await Attendance.create({ member: member._id, date: today, method, markedBy: req.user._id });
  res.status(201).json(await record.populate('member', 'name memberCode'));
});

exports.checkOut = asyncHandler(async (req, res) => {
  const member = await resolveMember(req);
  if (!member) throw new HttpError(404, 'Member not found');
  const record = await Attendance.findOne({ member: member._id, checkOut: null }).sort({ checkIn: -1 });
  if (!record) throw new HttpError(404, `${member.name} is not checked in`);
  record.checkOut = new Date();
  await record.save();
  res.json(await record.populate('member', 'name memberCode'));
});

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

  const date = str(req.query.date);
  const from = str(req.query.from);
  const to = str(req.query.to);
  if (date) q.date = date;
  else if (from || to) {
    q.date = {};
    if (from) q.date.$gte = from;
    if (to) q.date.$lte = to;
  }

  res.json(await Attendance.find(q).populate('member', 'name memberCode').sort({ checkIn: -1 }).limit(500));
});

exports.today = asyncHandler(async (req, res) => {
  const q = { date: dateStr() };
  if (req.user.role === 'trainer') q.member = { $in: await assignedMemberIds(req.user._id) };
  const records = await Attendance.find(q).populate('member', 'name memberCode').sort({ checkIn: -1 });
  res.json({ records, inside: records.filter((r) => !r.checkOut).length, total: records.length });
});
