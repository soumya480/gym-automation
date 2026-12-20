const WhatsAppMessage = require('../models/WhatsAppMessage');
const User = require('../models/User');

/**
 * WhatsApp Business Cloud API (Meta) sender.
 *
 * Business-initiated messages MUST use templates that are approved in Meta's WhatsApp Manager.
 * The three templates below are what GymHub needs; their text is shown in the app so you can copy it
 * into WhatsApp Manager. Names can be overridden in .env (WA_TPL_*).
 *
 * With no WHATSAPP_TOKEN set, nothing is sent: messages are logged as "simulated" so you can test everything.
 */
const TEMPLATES = {
  membership_reminder: {
    name: () => process.env.WA_TPL_REMINDER || 'membership_reminder',
    category: 'UTILITY',
    body: 'Hi {{1}}, your {{2}} membership at {{3}} {{4}}. Renew soon to keep your progress going!',
    example: ['Amit', 'Quarterly', 'IronForge Fitness', 'ends in 3 days'],
  },
  gym_offer: {
    name: () => process.env.WA_TPL_OFFER || 'gym_offer',
    category: 'MARKETING',
    body: 'Hi {{1}}, a special offer from {{2}}: {{3}} Reply STOP to opt out.',
    example: ['Amit', 'IronForge Fitness', 'Renew this week and get 20% off any plan.'],
  },
  birthday_wish: {
    name: () => process.env.WA_TPL_BIRTHDAY || 'birthday_wish',
    category: 'MARKETING',
    body: 'Happy birthday, {{1}}! Wishing you a strong and healthy year ahead. Team {{2}}',
    example: ['Amit', 'IronForge Fitness'],
  },
};

const gymName = () => process.env.GYM_NAME || 'our gym';

const isConfigured = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

/** "98300 12345", "+91 98300-12345", "098300 12345" -> "919830012345". Returns null if it does not look like a phone number. */
function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!d) return null;
  const cc = process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || '91';
  if (d.length === 10) d = cc + d;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

// Meta rejects empty variables and variables containing new lines / tabs / 4+ spaces
const cleanVar = (v) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim().slice(0, 900) || '-';

const render = (key, vars) => TEMPLATES[key].body.replace(/\{\{(\d)\}\}/g, (_, n) => cleanVar(vars[n - 1]));

const firstName = (m) => String(m?.name || 'there').trim().split(/\s+/)[0];

async function callCloudApi(to, key, vars) {
  const version = process.env.WHATSAPP_API_VERSION || 'v21.0';
  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: TEMPLATES[key].name(),
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
        components: [{ type: 'body', parameters: vars.map((v) => ({ type: 'text', text: cleanVar(v) })) }],
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.error_user_msg || json.error?.message || `WhatsApp API error ${res.status}`);
  return json.messages?.[0]?.id;
}

/**
 * Send one template message and record it in the log.
 * Returns the final status: sent | simulated | failed | skipped | duplicate
 */
async function sendTemplate({ member, phone, template, vars, kind, dedupeKey, offer }) {
  const to = normalizePhone(phone || member?.phone);
  const base = { member: member?._id, offer: offer?._id || offer, to, kind, template: TEMPLATES[template].name(), text: render(template, vars) };

  if (member?.whatsappOptOut) {
    if (dedupeKey) await WhatsAppMessage.create({ ...base, status: 'skipped', error: 'Member opted out', dedupeKey }).catch(() => {});
    return 'skipped';
  }
  if (!to) {
    if (dedupeKey) await WhatsAppMessage.create({ ...base, status: 'skipped', error: 'No valid phone number', dedupeKey }).catch(() => {});
    return 'skipped';
  }

  const live = isConfigured();
  let doc;
  try {
    // Dedupe only guards real sends; simulated runs must not block the real one later.
    doc = await WhatsAppMessage.create({ ...base, status: 'queued', dedupeKey: live ? dedupeKey : undefined });
  } catch (err) {
    if (err.code === 11000) return 'duplicate';
    throw err;
  }

  if (!live) {
    doc.status = 'simulated';
    await doc.save();
    return 'simulated';
  }

  try {
    doc.providerId = await callCloudApi(to, template, vars);
    doc.status = 'sent';
    await doc.save();
    return 'sent';
  } catch (err) {
    doc.status = 'failed';
    doc.error = String(err.message).slice(0, 300);
    doc.dedupeKey = undefined; // allow a retry on the next run
    await doc.save();
    return 'failed';
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pause = () => sleep(Number(process.env.WHATSAPP_SEND_DELAY_MS) || 120); // stay well under API rate limits

/* ---------------- Meta webhook: delivery receipts + STOP replies ---------------- */

const RANK = { queued: 0, sent: 1, delivered: 2, read: 3 };
const STOP_RX = /^\s*(stop|unsubscribe|cancel|opt[\s-]?out)\s*[.!]*\s*$/i;

async function handleWebhook(body) {
  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      for (const st of v.statuses || []) {
        const doc = await WhatsAppMessage.findOne({ providerId: st.id });
        if (!doc) continue;
        if (st.status === 'failed') {
          doc.status = 'failed';
          doc.error = st.errors?.[0]?.title || 'Delivery failed';
        } else if ((RANK[st.status] ?? -1) > (RANK[doc.status] ?? 0)) {
          doc.status = st.status;
        }
        await doc.save();
      }
      for (const msg of v.messages || []) {
        if (msg.type === 'text' && STOP_RX.test(msg.text?.body || '')) {
          const last = await WhatsAppMessage.findOne({ to: msg.from, member: { $ne: null } }).sort({ createdAt: -1 });
          if (last) await User.updateOne({ _id: last.member }, { whatsappOptOut: true });
        }
      }
    }
  }
}

module.exports = { TEMPLATES, isConfigured, normalizePhone, render, firstName, gymName, sendTemplate, pause, handleWebhook };
