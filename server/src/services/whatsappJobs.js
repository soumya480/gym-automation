const Membership = require('../models/Membership');
const Offer = require('../models/Offer');
const User = require('../models/User');
const WhatsAppMessage = require('../models/WhatsAppMessage');
const wa = require('./whatsapp');
const { addDays, startOfDay, endOfDay } = require('../utils/helpers');

const MEMBER_FIELDS = 'name phone email status whatsappOptOut';

const dayWord = (n) => `${n} day${n === 1 ? '' : 's'}`;
const daysBetween = (to, from = new Date()) => Math.ceil((startOfDay(to) - startOfDay(from)) / 86400000);

/**
 * Who an offer / manual list goes to. Returns [{ member, membership }] with one entry per active member.
 *  all      every active member
 *  active   members with a running membership
 *  expiring members whose running membership ends within 7 days
 *  expired  members whose membership ended and who have no running or upcoming one (win-back)
 */
async function audienceFor(name) {
  if (name === 'all') {
    const members = await User.find({ role: 'member', status: 'active' }).select(MEMBER_FIELDS);
    return members.map((member) => ({ member }));
  }

  const out = new Map();
  if (name === 'active' || name === 'expiring') {
    const q = { status: 'active' };
    if (name === 'expiring') q.endDate = { $lte: endOfDay(addDays(new Date(), 7)) };
    const list = await Membership.find(q).populate('member', MEMBER_FIELDS).populate('plan', 'name').sort({ endDate: 1 });
    for (const m of list) if (m.member?.status === 'active' && !out.has(String(m.member._id))) out.set(String(m.member._id), { member: m.member, membership: m });
  } else if (name === 'expired') {
    const running = new Set((await Membership.find({ status: { $in: ['active', 'upcoming', 'frozen'] } }).distinct('member')).map(String));
    const list = await Membership.find({ status: 'expired' }).populate('member', MEMBER_FIELDS).populate('plan', 'name').sort({ endDate: -1 });
    for (const m of list) {
      if (m.member?.status === 'active' && !running.has(String(m.member._id)) && !out.has(String(m.member._id))) {
        out.set(String(m.member._id), { member: m.member, membership: m });
      }
    }
  }
  return [...out.values()];
}

/** Words for the {{4}} variable of the reminder template */
const reminderPhrase = (membership) => {
  const d = daysBetween(membership.endDate);
  if (d > 0) return `ends in ${dayWord(d)}`;
  if (d === 0) return 'ends today';
  return `ended ${dayWord(-d)} ago`;
};

const reminderVars = (member, membership) => [wa.firstName(member), membership.plan?.name || 'gym', wa.gymName(), reminderPhrase(membership)];

/* ---------------- Offers ---------------- */

async function runOffer(offerId) {
  const offer = await Offer.findById(offerId);
  if (!offer) return;
  try {
    const list = await audienceFor(offer.audience);
    for (const { member } of list) {
      // eslint-disable-next-line no-await-in-loop
      const result = await wa.sendTemplate({
        member,
        template: 'gym_offer',
        vars: [wa.firstName(member), wa.gymName(), offer.message],
        kind: 'offer',
        offer: offer._id,
        dedupeKey: `offer:${offer._id}:${member._id}`,
      });
      // eslint-disable-next-line no-await-in-loop
      if (result === 'sent') await wa.pause();
    }
    // Count from the log, so the numbers stay right even if the send was resumed after a restart
    const rows = await WhatsAppMessage.aggregate([{ $match: { offer: offer._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
    const n = Object.fromEntries(rows.map((r) => [r._id, r.n]));
    offer.stats = {
      total: list.length,
      sent: (n.sent || 0) + (n.delivered || 0) + (n.read || 0),
      failed: n.failed || 0,
      skipped: n.skipped || 0,
      simulated: n.simulated || 0,
    };
    offer.status = 'sent';
    offer.sentAt = new Date();
    await offer.save();
  } catch (err) {
    console.error(`[whatsapp] offer ${offerId} failed:`, err.message);
    await Offer.updateOne({ _id: offerId }, { status: 'draft' });
  }
}

/** Atomically move an offer to "sending" so it can only be started once. Returns the offer or null. */
const claimOffer = (id, from) => Offer.findOneAndUpdate({ _id: id, status: { $in: from } }, { status: 'sending' }, { new: true });

/** Every minute: send offers whose scheduled time has arrived. */
async function runDueOffers() {
  for (;;) {
    // eslint-disable-next-line no-await-in-loop
    const offer = await Offer.findOneAndUpdate({ status: 'scheduled', sendAt: { $lte: new Date() } }, { status: 'sending' }, { new: true });
    if (!offer) return;
    // eslint-disable-next-line no-await-in-loop
    await runOffer(offer._id);
  }
}

/** On boot: an offer left in "sending" by a restart is resumed (already-messaged members are skipped by the dedupe key). */
async function resumeInterrupted() {
  const list = await Offer.find({ status: 'sending' }).select('_id');
  for (const o of list) runOffer(o._id).catch(() => {});
}

/* ---------------- Automatic reminders (daily) ---------------- */

async function runWhatsAppReminders() {
  if (process.env.WHATSAPP_AUTO_REMINDERS === 'false') return;
  const now = new Date();
  const counts = { reminder: 0, lapsed: 0, birthday: 0 };
  const tally = (kind) => (r) => { if (r === 'sent' || r === 'simulated') counts[kind] += 1; };

  // Membership ending in 7 / 3 / 1 days, or today
  for (const days of [7, 3, 1, 0]) {
    const day = addDays(now, days);
    // eslint-disable-next-line no-await-in-loop
    const list = await Membership.find({ status: 'active', endDate: { $gte: startOfDay(day), $lte: endOfDay(day) } })
      .populate('member', MEMBER_FIELDS)
      .populate('plan', 'name');
    for (const m of list) {
      if (m.member?.status !== 'active') continue;
      // Someone who already renewed (a later membership is queued) does not need the reminder
      // eslint-disable-next-line no-await-in-loop
      if (await Membership.exists({ member: m.member._id, status: 'upcoming' })) continue;
      // eslint-disable-next-line no-await-in-loop
      tally('reminder')(await wa.sendTemplate({
        member: m.member, template: 'membership_reminder', vars: reminderVars(m.member, m), kind: 'reminder', dedupeKey: `exp:${m._id}:${days}`,
      }));
    }
  }

  // Win-back: membership ended 3 days ago and the member has not renewed
  const gone = addDays(now, -3);
  const lapsed = await Membership.find({ status: 'expired', endDate: { $gte: startOfDay(gone), $lte: endOfDay(gone) } })
    .populate('member', MEMBER_FIELDS)
    .populate('plan', 'name');
  for (const m of lapsed) {
    if (m.member?.status !== 'active') continue;
    // eslint-disable-next-line no-await-in-loop
    if (await Membership.exists({ member: m.member._id, status: { $in: ['active', 'upcoming', 'frozen'] } })) continue;
    // eslint-disable-next-line no-await-in-loop
    tally('lapsed')(await wa.sendTemplate({
      member: m.member, template: 'membership_reminder', vars: reminderVars(m.member, m), kind: 'lapsed', dedupeKey: `lapsed:${m._id}`,
    }));
  }

  // Birthdays
  const birthdays = await User.find({
    role: 'member',
    status: 'active',
    dob: { $ne: null },
    $expr: { $and: [{ $eq: [{ $dayOfMonth: '$dob' }, now.getDate()] }, { $eq: [{ $month: '$dob' }, now.getMonth() + 1] }] },
  }).select(MEMBER_FIELDS);
  for (const member of birthdays) {
    // eslint-disable-next-line no-await-in-loop
    tally('birthday')(await wa.sendTemplate({
      member, template: 'birthday_wish', vars: [wa.firstName(member), wa.gymName()], kind: 'birthday', dedupeKey: `bday:${member._id}:${now.getFullYear()}`,
    }));
  }

  console.log(`[whatsapp] reminders=${counts.reminder} lapsed=${counts.lapsed} birthdays=${counts.birthday}${wa.isConfigured() ? '' : ' (simulated: WhatsApp not configured)'}`);
}

module.exports = { audienceFor, reminderPhrase, reminderVars, runOffer, claimOffer, runDueOffers, resumeInterrupted, runWhatsAppReminders };
