const crypto = require('crypto');
const Razorpay = require('razorpay');
const Payment = require('../models/Payment');
const Membership = require('../models/Membership');
const Plan = require('../models/Plan');
const User = require('../models/User');
const { asyncHandler, HttpError, str, startOfDay, endOfDay } = require('../utils/helpers');
const { createMembership, recordPayment } = require('../services/billing');
const { notifyUsers } = require('../services/notify');

const buildQuery = (req) => {
  const q = {};
  if (req.user.role === 'member') q.member = req.user._id;
  else if (str(req.query.member)) q.member = str(req.query.member);
  ['status', 'method'].forEach((k) => {
    if (str(req.query[k])) q[k] = str(req.query[k]);
  });
  const from = str(req.query.from);
  const to = str(req.query.to);
  if (from || to) {
    q.paidAt = {};
    if (from) q.paidAt.$gte = startOfDay(new Date(from));
    if (to) q.paidAt.$lte = endOfDay(new Date(to));
  }
  return q;
};

exports.list = asyncHandler(async (req, res) => {
  const items = await Payment.find(buildQuery(req))
    .populate('member', 'name memberCode')
    .populate({ path: 'membership', select: 'plan', populate: { path: 'plan', select: 'name' } })
    .populate('plan', 'name')
    .sort({ paidAt: -1 })
    .limit(500);
  res.json(items);
});

exports.create = asyncHandler(async (req, res) => {
  const { member, membership, amount, method, note } = req.body;
  const amt = Number(amount);
  if (!member || !(amt > 0)) throw new HttpError(400, 'Member and a positive amount are required');

  if (membership) {
    const m = await Membership.findById(membership);
    if (!m || String(m.member) !== String(member)) throw new HttpError(400, 'Membership does not belong to this member');
    if (amt > m.dueAmount) throw new HttpError(400, `Amount exceeds the outstanding due (${m.dueAmount})`);
  }

  const payment = await recordPayment({ memberId: member, membershipId: membership, amount: amt, method, note, receivedBy: req.user._id });
  const target = await User.findById(member);
  await notifyUsers([target], {
    title: 'Payment received',
    message: `We received your payment of Rs. ${amt} (invoice ${payment.invoiceNo}). Thank you!`,
    type: 'payment',
    email: true,
  });
  res.status(201).json(payment);
});

exports.exportCsv = asyncHandler(async (req, res) => {
  const items = await Payment.find(buildQuery(req)).populate('member', 'name memberCode').sort({ paidAt: -1 }).limit(5000);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Invoice', 'Date', 'Member', 'Member Code', 'Amount', 'Method', 'Status'].map(esc).join(',')];
  items.forEach((p) =>
    rows.push(
      [p.invoiceNo, p.paidAt.toISOString().slice(0, 10), p.member?.name, p.member?.memberCode, p.amount, p.method, p.status]
        .map(esc)
        .join(',')
    )
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="payments.csv"');
  res.send(rows.join('\n'));
});

exports.invoice = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id)
    .populate('member', 'name email phone memberCode address')
    .populate({ path: 'membership', populate: { path: 'plan', select: 'name durationDays' } })
    .populate('plan', 'name durationDays')
    .populate('receivedBy', 'name');
  if (!payment) throw new HttpError(404, 'Invoice not found');
  if (req.user.role !== 'admin' && String(payment.member._id) !== String(req.user._id)) {
    throw new HttpError(403, 'You do not have access to this invoice');
  }
  res.json({
    payment,
    gym: { name: process.env.GYM_NAME || 'Gym', address: process.env.GYM_ADDRESS || '', phone: process.env.GYM_PHONE || '' },
  });
});

/* ---------------- Razorpay online payments ---------------- */

function razorpayClient() {
  const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) throw new HttpError(503, 'Online payments are not configured');
  return new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET });
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

exports.onlineConfig = (req, res) => {
  res.json({ enabled: !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) });
};

/**
 * Create a Razorpay order. Body: { plan } to buy a plan, or { membership } to pay the outstanding due
 * on an existing membership. The amount always comes from the server, never from the browser.
 */
exports.razorpayOrder = asyncHandler(async (req, res) => {
  const { plan: planId, membership: membershipId } = req.body;
  let amount;
  let plan;
  let membership;
  let label;

  if (membershipId) {
    membership = await Membership.findOne({ _id: membershipId, member: req.user._id }).populate('plan', 'name');
    if (!membership) throw new HttpError(404, 'Membership not found');
    amount = membership.dueAmount;
    if (!(amount > 0)) throw new HttpError(400, 'Nothing is due on this membership');
    label = `Balance for ${membership.plan?.name || 'membership'}`;
  } else {
    plan = await Plan.findById(planId);
    if (!plan || !plan.isActive) throw new HttpError(404, 'Plan not found');
    if (!(plan.price > 0)) throw new HttpError(400, 'This plan cannot be bought online');
    amount = plan.price;
    label = plan.name;
  }

  const order = await razorpayClient().orders.create({
    amount: Math.round(amount * 100),
    currency: 'INR',
    receipt: `rcpt_${Date.now()}`,
    notes: { member: String(req.user._id), ...(plan ? { plan: String(plan._id) } : { membership: String(membership._id) }) },
  });

  await Payment.create({
    member: req.user._id,
    plan: plan?._id,
    membership: membership?._id,
    amount,
    method: 'razorpay',
    status: 'pending',
    razorpayOrderId: order.id,
  });

  res.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
    planName: label,
    prefill: { name: req.user.name, email: req.user.email, contact: req.user.phone },
  });
});

/**
 * Mark an online payment as paid exactly once, then activate the plan / reduce the due.
 * Called by both the browser verify step and the webhook, so whichever arrives first wins
 * and the other is a harmless no-op.
 */
async function fulfill(orderId, paymentId) {
  const claimed = await Payment.findOneAndUpdate(
    { razorpayOrderId: orderId, status: { $in: ['pending', 'failed'] } },
    { status: 'paid', razorpayPaymentId: paymentId, paidAt: new Date() },
    { new: true }
  );
  if (!claimed) return { payment: await Payment.findOne({ razorpayOrderId: orderId }), already: true };

  try {
    let membership;
    if (claimed.membership) {
      membership = await Membership.findByIdAndUpdate(claimed.membership, { $inc: { paidAmount: claimed.amount } }, { new: true });
    } else {
      membership = await createMembership({ memberId: claimed.member, planId: claimed.plan, createdBy: claimed.member });
      membership.paidAmount = claimed.amount;
      await membership.save();
      claimed.membership = membership._id;
      await claimed.save();
    }
    const member = await User.findById(claimed.member);
    if (member) {
      await notifyUsers([member], {
        title: claimed.plan ? 'Membership activated' : 'Payment received',
        message: claimed.plan
          ? `Payment received (invoice ${claimed.invoiceNo}). Your membership is valid until ${membership.endDate.toDateString()}.`
          : `We received your payment of Rs. ${claimed.amount} (invoice ${claimed.invoiceNo}). Thank you!`,
        type: 'payment',
        email: true,
      });
    }
    return { payment: claimed, membership, already: false };
  } catch (err) {
    // Money was taken but we could not activate the plan: put it back so a retry (webhook / verify) can finish the job.
    await Payment.updateOne({ _id: claimed._id }, { status: 'pending' });
    throw err;
  }
}

exports.razorpayVerify = asyncHandler(async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
  if (!orderId || !paymentId || !signature) throw new HttpError(400, 'Missing payment details');

  const payment = await Payment.findOne({ razorpayOrderId: orderId, member: req.user._id });
  if (!payment) throw new HttpError(404, 'Order not found');
  if (payment.status === 'paid') return res.json({ ok: true, payment }); // idempotent

  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
  if (!safeEqual(expected, signature)) {
    await Payment.updateOne({ _id: payment._id, status: 'pending' }, { status: 'failed' });
    throw new HttpError(400, 'Payment verification failed');
  }

  const result = await fulfill(orderId, paymentId);
  res.json({ ok: true, payment: result.payment, membership: result.membership });
});

/** Member closed the checkout or the payment failed: mark the order failed so it does not stay "pending". */
exports.razorpayCancel = asyncHandler(async (req, res) => {
  const { razorpay_order_id: orderId } = req.body;
  if (!orderId) throw new HttpError(400, 'Missing order');
  await Payment.updateOne({ razorpayOrderId: orderId, member: req.user._id, status: 'pending' }, { status: 'failed' });
  res.json({ ok: true });
});

/**
 * Razorpay webhook (server to server). Needs the raw request body, so it is mounted in app.js
 * before express.json(). Covers the case where the member paid but closed the browser before verify ran.
 */
exports.razorpayWebhook = async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return res.status(503).json({ message: 'Webhook is not configured' });
    const raw = req.body; // Buffer (express.raw)
    const sig = req.get('x-razorpay-signature');
    const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
    if (!sig || !safeEqual(expected, sig)) return res.status(400).json({ message: 'Invalid signature' });

    const event = JSON.parse(raw.toString('utf8'));
    const entity = event.payload?.payment?.entity;
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      if (entity?.order_id) await fulfill(entity.order_id, entity.id);
    } else if (event.event === 'payment.failed' && entity?.order_id) {
      await Payment.updateOne({ razorpayOrderId: entity.order_id, status: 'pending' }, { status: 'failed' });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Razorpay webhook error:', err.message);
    res.status(500).json({ message: 'Webhook processing failed' }); // Razorpay will retry
  }
};
