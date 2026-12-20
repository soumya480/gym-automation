const crypto = require('crypto');
const User = require('../models/User');
const Membership = require('../models/Membership');
const Payment = require('../models/Payment');
const Attendance = require('../models/Attendance');
const Progress = require('../models/Progress');
const { asyncHandler, HttpError, escapeRegex, str } = require('../utils/helpers');
const { canAccessMember } = require('../services/access');

const WRITABLE = [
  'name', 'email', 'phone', 'role', 'gender', 'dob', 'address', 'emergencyContact',
  'healthNotes', 'whatsappOptOut', 'trainer', 'specialization', 'salary', 'status', 'joinDate',
];

const pick = (body) => {
  const out = {};
  WRITABLE.forEach((k) => {
    if (body[k] !== undefined) out[k] = body[k] === '' ? undefined : body[k];
  });
  return out;
};

exports.list = asyncHandler(async (req, res) => {
  const q = {};
  if (req.user.role === 'trainer') {
    q.role = 'member';
    q.trainer = req.user._id;
  } else {
    const role = str(req.query.role);
    if (role) q.role = role;
    const trainer = str(req.query.trainer);
    if (trainer) q.trainer = trainer;
  }
  const status = str(req.query.status);
  if (status) q.status = status;
  const s = str(req.query.q);
  if (s) {
    const rx = new RegExp(escapeRegex(s), 'i');
    q.$or = [{ name: rx }, { email: rx }, { phone: rx }, { memberCode: rx }];
  }

  const users = await User.find(q).populate('trainer', 'name').sort({ createdAt: -1 }).limit(500);

  // attach each member's most relevant membership for the list view
  const ids = users.filter((u) => u.role === 'member').map((u) => u._id);
  const ms = await Membership.find({ member: { $in: ids }, status: { $in: ['active', 'frozen', 'upcoming', 'expired'] } })
    .sort({ endDate: -1 })
    .populate('plan', 'name');
  const latest = new Map();
  ms.forEach((m) => {
    const k = String(m.member);
    const cur = latest.get(k);
    const rank = (x) => (['active', 'frozen'].includes(x.status) ? 2 : x.status === 'upcoming' ? 1 : 0);
    if (!cur || rank(m) > rank(cur)) latest.set(k, m);
  });

  res.json(users.map((u) => ({ ...u.toObject(), membership: latest.get(String(u._id)) || null })));
});

exports.create = asyncHandler(async (req, res) => {
  const { password } = req.body;
  if (password && String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  // No password = the person will sign in with Google (an unguessable one is stored so the field stays valid)
  const user = await User.create({ ...pick(req.body), password: password || crypto.randomBytes(24).toString('hex') });
  const o = user.toObject();
  delete o.password;
  res.status(201).json(o);
});

exports.getOne = asyncHandler(async (req, res) => {
  if (!(await canAccessMember(req.user, req.params.id)) && req.user.role !== 'admin') {
    throw new HttpError(403, 'You do not have access to this profile');
  }
  const user = await User.findById(req.params.id).populate('trainer', 'name phone');
  if (!user) throw new HttpError(404, 'User not found');
  res.json(user);
});

exports.overview = asyncHandler(async (req, res) => {
  if (!(await canAccessMember(req.user, req.params.id))) throw new HttpError(403, 'You do not have access to this member');
  const user = await User.findById(req.params.id).populate('trainer', 'name phone');
  if (!user) throw new HttpError(404, 'User not found');
  const [memberships, payments, attendance, progress] = await Promise.all([
    Membership.find({ member: user._id }).populate('plan', 'name').sort({ startDate: -1 }),
    Payment.find({ member: user._id }).sort({ paidAt: -1 }).limit(20),
    Attendance.find({ member: user._id }).sort({ checkIn: -1 }).limit(30),
    Progress.find({ member: user._id }).sort({ date: -1 }).limit(10),
  ]);
  res.json({ user, memberships, payments, attendance, progress });
});

exports.update = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (String(user._id) === String(req.user._id) && (req.body.status === 'inactive' || (req.body.role && req.body.role !== 'admin'))) {
    throw new HttpError(400, 'You cannot deactivate or demote your own account');
  }
  user.set(pick(req.body));
  if (req.body.password) {
    if (String(req.body.password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
    user.password = req.body.password;
  }
  await user.save();
  res.json(user);
});

// "Delete" = deactivate, so payment / attendance history stays intact
exports.remove = asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new HttpError(400, 'You cannot deactivate your own account');
  const user = await User.findByIdAndUpdate(req.params.id, { status: 'inactive' }, { new: true });
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ message: 'User deactivated', user });
});
