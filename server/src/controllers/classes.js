const GymClass = require('../models/GymClass');
const Booking = require('../models/Booking');
const { asyncHandler, HttpError, str, startOfDay, endOfDay } = require('../utils/helpers');
const { hasActiveMembership } = require('../services/billing');
const { notifyUsers } = require('../services/notify');

exports.list = asyncHandler(async (req, res) => {
  const q = {};
  const from = str(req.query.from);
  const to = str(req.query.to);
  q.startsAt = { $gte: from ? startOfDay(new Date(from)) : startOfDay() };
  if (to) q.startsAt.$lte = endOfDay(new Date(to));
  if (req.user.role === 'trainer' && req.query.mine === '1') q.trainer = req.user._id;

  const classes = await GymClass.find(q).populate('trainer', 'name').sort({ startsAt: 1 }).limit(200);
  const ids = classes.map((c) => c._id);

  const counts = await Booking.aggregate([
    { $match: { gymClass: { $in: ids }, status: 'booked' } },
    { $group: { _id: '$gymClass', n: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n]));
  const mine =
    req.user.role === 'member'
      ? (await Booking.find({ gymClass: { $in: ids }, member: req.user._id, status: 'booked' }).distinct('gymClass')).map(String)
      : [];

  res.json(
    classes.map((c) => ({
      ...c.toObject(),
      bookedCount: countMap.get(String(c._id)) || 0,
      isBooked: mine.includes(String(c._id)),
    }))
  );
});

const validateTimes = (body) => {
  if (body.startsAt && body.endsAt && new Date(body.endsAt) <= new Date(body.startsAt)) {
    throw new HttpError(400, 'End time must be after start time');
  }
};

exports.create = asyncHandler(async (req, res) => {
  validateTimes(req.body);
  const body = { ...req.body };
  delete body._id;
  if (req.user.role === 'trainer') body.trainer = req.user._id;
  if (!body.trainer) throw new HttpError(400, 'Trainer is required');
  res.status(201).json(await GymClass.create(body));
});

async function loadOwned(req) {
  const cls = await GymClass.findById(req.params.id);
  if (!cls) throw new HttpError(404, 'Class not found');
  if (req.user.role === 'trainer' && String(cls.trainer) !== String(req.user._id)) {
    throw new HttpError(403, 'You can only manage your own classes');
  }
  return cls;
}

exports.update = asyncHandler(async (req, res) => {
  validateTimes(req.body);
  const cls = await loadOwned(req);
  const body = { ...req.body };
  delete body._id;
  if (req.user.role === 'trainer') delete body.trainer;
  cls.set(body);
  await cls.save();
  res.json(cls);
});

// Cancelling keeps the record (shown as "cancelled") and notifies everyone who booked
exports.cancel = asyncHandler(async (req, res) => {
  const cls = await loadOwned(req);
  cls.status = 'cancelled';
  await cls.save();
  const bookings = await Booking.find({ gymClass: cls._id, status: 'booked' }).populate('member', 'name email');
  await notifyUsers(
    bookings.map((b) => b.member),
    {
      title: 'Class cancelled',
      message: `"${cls.title}" on ${cls.startsAt.toLocaleString()} has been cancelled.`,
      type: 'class',
      email: true,
    }
  );
  res.json(cls);
});

exports.book = asyncHandler(async (req, res) => {
  const cls = await GymClass.findById(req.params.id);
  if (!cls) throw new HttpError(404, 'Class not found');
  if (cls.status !== 'scheduled') throw new HttpError(400, 'This class has been cancelled');
  if (cls.startsAt <= new Date()) throw new HttpError(400, 'This class has already started');
  if (!(await hasActiveMembership(req.user._id))) throw new HttpError(403, 'An active membership is required to book classes');

  let booking = await Booking.findOne({ gymClass: cls._id, member: req.user._id });
  if (booking && booking.status === 'booked') throw new HttpError(409, 'You have already booked this class');

  const taken = await Booking.countDocuments({ gymClass: cls._id, status: 'booked' });
  if (taken >= cls.capacity) throw new HttpError(400, 'This class is full');

  if (booking) {
    booking.status = 'booked';
    await booking.save();
  } else {
    booking = await Booking.create({ gymClass: cls._id, member: req.user._id });
  }
  res.status(201).json(booking);
});

exports.cancelBooking = asyncHandler(async (req, res) => {
  const cls = await GymClass.findById(req.params.id);
  if (!cls) throw new HttpError(404, 'Class not found');
  if (cls.startsAt <= new Date()) throw new HttpError(400, 'This class has already started');
  const booking = await Booking.findOneAndUpdate(
    { gymClass: cls._id, member: req.user._id, status: 'booked' },
    { status: 'cancelled' },
    { new: true }
  );
  if (!booking) throw new HttpError(404, 'Booking not found');
  res.json(booking);
});

exports.bookings = asyncHandler(async (req, res) => {
  await loadOwned(req);
  res.json(await Booking.find({ gymClass: req.params.id, status: 'booked' }).populate('member', 'name memberCode phone'));
});
