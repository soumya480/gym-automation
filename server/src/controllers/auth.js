const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const { asyncHandler, HttpError } = require('../utils/helpers');

const sign = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const publicUser = (u) => {
  const o = u.toObject();
  delete o.password;
  return o;
};

const PROFILE_FIELDS = ['name', 'phone', 'gender', 'dob', 'address', 'emergencyContact', 'healthNotes', 'whatsappOptOut'];

// Public self-registration always creates a *member* account
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, gender, dob } = req.body;
  if (!name || !email || !password) throw new HttpError(400, 'Name, email and password are required');
  const user = await User.create({ name, email, password, phone, gender, dob, role: 'member' });
  res.status(201).json({ token: sign(user._id), user: publicUser(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') {
    throw new HttpError(400, 'Email and password are required');
  }
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user || !(await user.matchPassword(password))) throw new HttpError(401, 'Invalid email or password');
  if (user.status !== 'active') throw new HttpError(403, 'This account has been deactivated');
  res.json({ token: sign(user._id), user: publicUser(user) });
});

/**
 * Google sign-in. The browser sends the Google ID token ("credential"); we verify it with Google,
 * then match the verified email to an account.
 *  - existing account: must be the role picked on the page, and active
 *  - no account + role "member": a member account is created
 *  - no account + admin/trainer: refused (staff accounts are added by an admin)
 */
let googleClient;
exports.googleLogin = asyncHandler(async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new HttpError(503, 'Google sign-in is not set up on the server yet');

  const { credential, role = 'member' } = req.body;
  if (typeof credential !== 'string' || !credential) throw new HttpError(400, 'Missing Google credential');
  if (!['admin', 'trainer', 'member'].includes(role)) throw new HttpError(400, 'Invalid role');

  googleClient = googleClient || new OAuth2Client(clientId);
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: clientId });
    payload = ticket.getPayload();
  } catch (err) {
    throw new HttpError(401, 'Google sign-in could not be verified. Please try again.');
  }
  if (!payload || !payload.email || !payload.email_verified) {
    throw new HttpError(401, 'Your Google email address is not verified');
  }

  const email = payload.email.toLowerCase();
  const label = role[0].toUpperCase() + role.slice(1);
  let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email }] });

  if (!user) {
    if (role !== 'member') {
      throw new HttpError(404, `No ${role} account uses ${email}. Ask your gym admin to add this email.`);
    }
    user = await User.create({
      name: payload.name || email.split('@')[0],
      email,
      googleId: payload.sub,
      avatar: payload.picture,
      password: crypto.randomBytes(24).toString('hex'), // never used; Google is the login
      role: 'member',
    });
    return res.status(201).json({ token: sign(user._id), user: publicUser(user), created: true });
  }

  if (user.status !== 'active') throw new HttpError(403, 'This account has been deactivated');
  if (user.googleId && user.googleId !== payload.sub) {
    throw new HttpError(403, 'This email is linked to a different Google account');
  }
  if (user.role !== role) {
    throw new HttpError(403, `This is a ${user.role} account. Select ${user.role[0].toUpperCase() + user.role.slice(1)} above, then sign in.`);
  }

  let changed = false;
  if (!user.googleId) { user.googleId = payload.sub; changed = true; }
  if (payload.picture && user.avatar !== payload.picture) { user.avatar = payload.picture; changed = true; }
  if (changed) await user.save();

  res.json({ token: sign(user._id), user: publicUser(user) });
});

exports.me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('trainer', 'name phone specialization');
  res.json(user);
});

exports.updateMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  PROFILE_FIELDS.forEach((f) => {
    if (req.body[f] !== undefined) user[f] = req.body[f];
  });
  await user.save();
  res.json(user);
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) throw new HttpError(400, 'Both passwords are required');
  if (String(newPassword).length < 6) throw new HttpError(400, 'New password must be at least 6 characters');
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.matchPassword(currentPassword))) throw new HttpError(400, 'Current password is incorrect');
  user.password = newPassword;
  await user.save();
  res.json({ message: 'Password updated' });
});
