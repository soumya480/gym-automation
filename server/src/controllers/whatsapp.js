const crypto = require('crypto');
const Offer = require('../models/Offer');
const WhatsAppMessage = require('../models/WhatsAppMessage');
const { asyncHandler, HttpError, str } = require('../utils/helpers');
const wa = require('../services/whatsapp');
const jobs = require('../services/whatsappJobs');

const AUDIENCES = ['all', 'active', 'expiring', 'expired'];

exports.status = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 24 * 3600000);
  const rows = await WhatsAppMessage.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const last24h = Object.fromEntries(rows.map((r) => [r._id, r.n]));
  res.json({
    configured: wa.isConfigured(),
    autoReminders: process.env.WHATSAPP_AUTO_REMINDERS !== 'false',
    last24h,
    templates: Object.entries(wa.TEMPLATES).map(([key, t]) => ({ key, name: t.name(), category: t.category, body: t.body, example: t.example })),
  });
});

exports.log = asyncHandler(async (req, res) => {
  const q = {};
  if (str(req.query.status)) q.status = str(req.query.status);
  if (str(req.query.kind)) q.kind = str(req.query.kind);
  const items = await WhatsAppMessage.find(q).populate('member', 'name').sort({ createdAt: -1 }).limit(200);
  res.json(items);
});

exports.test = asyncHandler(async (req, res) => {
  const phone = wa.normalizePhone(req.body.phone);
  if (!phone) throw new HttpError(400, 'Enter a valid phone number, e.g. 98300 12345');
  const status = await wa.sendTemplate({
    phone,
    template: 'gym_offer',
    vars: [wa.firstName(req.user), wa.gymName(), 'This is a test message from GymHub.'],
    kind: 'test',
  });
  res.json({ status, configured: wa.isConfigured() });
});

/* ---------------- Offers ---------------- */

const offerBody = (body) => {
  const audience = AUDIENCES.includes(body.audience) ? body.audience : 'all';
  const sendAt = body.sendAt ? new Date(body.sendAt) : null;
  if (sendAt && Number.isNaN(sendAt.getTime())) throw new HttpError(400, 'Invalid send time');
  return {
    title: str(body.title),
    // one line only: WhatsApp template variables cannot contain new lines
    message: str(body.message)?.replace(/\s*[\r\n]+\s*/g, ' ').trim(),
    audience,
    sendAt,
  };
};

exports.listOffers = asyncHandler(async (req, res) => {
  res.json(await Offer.find().sort({ createdAt: -1 }).limit(200));
});

exports.createOffer = asyncHandler(async (req, res) => {
  const data = offerBody(req.body);
  const offer = await Offer.create({ ...data, status: data.sendAt ? 'scheduled' : 'draft', createdBy: req.user._id });
  res.status(201).json(offer);
});

exports.updateOffer = asyncHandler(async (req, res) => {
  const offer = await Offer.findById(req.params.id);
  if (!offer) throw new HttpError(404, 'Offer not found');
  if (!['draft', 'scheduled'].includes(offer.status)) throw new HttpError(400, 'This offer has already been sent');
  const data = offerBody(req.body);
  offer.set({ ...data, status: data.sendAt ? 'scheduled' : 'draft' });
  await offer.save();
  res.json(offer);
});

exports.deleteOffer = asyncHandler(async (req, res) => {
  const offer = await Offer.findById(req.params.id);
  if (!offer) throw new HttpError(404, 'Offer not found');
  if (offer.status === 'sending') throw new HttpError(400, 'This offer is being sent right now');
  await offer.deleteOne();
  res.json({ ok: true });
});

exports.sendOfferNow = asyncHandler(async (req, res) => {
  const offer = await jobs.claimOffer(req.params.id, ['draft', 'scheduled']);
  if (!offer) throw new HttpError(400, 'This offer was already sent or is being sent');
  jobs.runOffer(offer._id).catch((e) => console.error('[whatsapp] send failed:', e.message)); // runs in the background
  res.json(offer);
});

exports.audiencePreview = asyncHandler(async (req, res) => {
  const audience = AUDIENCES.includes(req.query.audience) ? req.query.audience : 'all';
  const list = await jobs.audienceFor(audience);
  const reachable = list.filter((x) => !x.member.whatsappOptOut && wa.normalizePhone(x.member.phone));
  res.json({ total: list.length, reachable: reachable.length, sample: reachable.slice(0, 5).map((x) => x.member.name) });
});

/** Members with a ready-to-click wa.me link: works with a normal WhatsApp account, no API needed. */
exports.manualList = asyncHandler(async (req, res) => {
  const audience = AUDIENCES.includes(req.query.audience) ? req.query.audience : 'expiring';
  const message = str(req.query.message)?.trim();
  const list = await jobs.audienceFor(audience);
  const items = [];
  for (const { member, membership } of list) {
    const phone = wa.normalizePhone(member.phone);
    if (!phone || member.whatsappOptOut) continue;
    const name = wa.firstName(member);
    let text;
    if (message) text = wa.render('gym_offer', [name, wa.gymName(), message]);
    else if (membership) text = wa.render('membership_reminder', jobs.reminderVars(member, membership));
    else continue; // "all"/"active" need a message
    items.push({ _id: member._id, name: member.name, phone, text, link: `https://wa.me/${phone}?text=${encodeURIComponent(text)}` });
  }
  res.json(items);
});

/* ---------------- Meta webhook (delivery receipts, STOP replies) ---------------- */

exports.webhookVerify = (req, res) => {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === token) {
    return res.status(200).send(String(req.query['hub.challenge']));
  }
  return res.sendStatus(403);
};

exports.webhookReceive = async (req, res) => {
  try {
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret) return res.status(503).json({ message: 'Webhook is not configured' });
    const sig = String(req.get('x-hub-signature-256') || '');
    const expected = `sha256=${crypto.createHmac('sha256', secret).update(req.body).digest('hex')}`;
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(403).json({ message: 'Invalid signature' });
    await wa.handleWebhook(JSON.parse(req.body.toString('utf8')));
    return res.json({ ok: true });
  } catch (err) {
    console.error('WhatsApp webhook error:', err.message);
    return res.status(500).json({ message: 'Webhook processing failed' });
  }
};
