const Membership = require('../models/Membership');
const Attendance = require('../models/Attendance');
const Equipment = require('../models/Equipment');
const User = require('../models/User');
const { addDays, startOfDay, endOfDay, dateStr } = require('../utils/helpers');
const { notifyUsers } = require('./notify');

/** Expire finished memberships, activate queued ones, auto check-out stale visits. */
async function runMaintenance() {
  const now = new Date();

  const expired = await Membership.updateMany({ status: 'active', endDate: { $lt: now } }, { status: 'expired' });
  const activated = await Membership.updateMany({ status: 'upcoming', startDate: { $lte: now } }, { status: 'active' });

  // Anyone still "inside" from a previous day was just forgotten at the desk: close it out
  const stale = await Attendance.find({ checkOut: null, date: { $ne: dateStr() } });
  for (const rec of stale) {
    const twoHours = new Date(rec.checkIn.getTime() + 2 * 3600000);
    rec.checkOut = twoHours < endOfDay(rec.checkIn) ? twoHours : endOfDay(rec.checkIn);
    // eslint-disable-next-line no-await-in-loop
    await rec.save();
  }

  console.log(
    `[maintenance] expired=${expired.modifiedCount} activated=${activated.modifiedCount} autoCheckout=${stale.length}`
  );
}

/** Daily reminders: memberships expiring in 7/3/1 days, birthdays, equipment service due. */
async function runReminders() {
  const now = new Date();

  for (const days of [7, 3, 1]) {
    const target = addDays(now, days);
    // eslint-disable-next-line no-await-in-loop
    const list = await Membership.find({
      status: 'active',
      endDate: { $gte: startOfDay(target), $lte: endOfDay(target) },
    }).populate('member', 'name email status');
    const members = list.map((m) => m.member).filter((m) => m && m.status === 'active');
    // eslint-disable-next-line no-await-in-loop
    await notifyUsers(members, {
      title: `Membership expires in ${days} day${days > 1 ? 's' : ''}`,
      message: `Your gym membership ends in ${days} day${days > 1 ? 's' : ''}. Renew now to keep your streak going!`,
      type: 'reminder',
      email: true,
    });
  }

  const birthdays = await User.find({
    role: 'member',
    status: 'active',
    dob: { $ne: null },
    // dob is stored as a UTC calendar date, so compare using UTC parts
    $expr: {
      $and: [
        { $eq: [{ $dayOfMonth: '$dob' }, now.getDate()] },
        { $eq: [{ $month: '$dob' }, now.getMonth() + 1] },
      ],
    },
  }).select('name email');
  await notifyUsers(birthdays, {
    title: 'Happy Birthday!',
    message: 'Wishing you a fantastic birthday from all of us. Enjoy your day!',
    type: 'birthday',
    email: true,
  });

  const due = await Equipment.find({ status: 'working', nextServiceDate: { $gte: startOfDay(now), $lte: endOfDay(addDays(now, 3)) } });
  if (due.length) {
    const admins = await User.find({ role: 'admin', status: 'active' }).select('name email');
    await notifyUsers(admins, {
      title: 'Equipment service due soon',
      message: `Service due within 3 days: ${due.map((e) => e.name).join(', ')}.`,
      type: 'reminder',
    });
  }

  console.log('[reminders] done');
}

module.exports = { runMaintenance, runReminders };
