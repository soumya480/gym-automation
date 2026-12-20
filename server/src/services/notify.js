const nodemailer = require('nodemailer');
const Notification = require('../models/Notification');

let transporter;

function getTransport() {
  if (transporter !== undefined) return transporter;
  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  } else {
    transporter = null;
  }
  return transporter;
}

async function sendMail({ to, subject, text }) {
  const t = getTransport();
  if (!t) {
    console.log(`[mail:dev] to=${to} | ${subject}`);
    return;
  }
  try {
    await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
  } catch (err) {
    console.error('Email failed:', err.message);
  }
}

/**
 * Create in-app notifications (and optionally emails) for a list of user docs.
 * Each user needs at least { _id } and, for email, { email, name }.
 */
async function notifyUsers(users, { title, message, type = 'info', email = false }) {
  const list = (users || []).filter(Boolean);
  if (!list.length) return;
  await Notification.insertMany(list.map((u) => ({ user: u._id, title, message, type })));
  if (email) {
    const gym = process.env.GYM_NAME || 'Your Gym';
    for (const u of list) {
      if (u.email) {
        // eslint-disable-next-line no-await-in-loop
        await sendMail({
          to: u.email,
          subject: `${gym}: ${title}`,
          text: `Hi ${u.name || ''},\n\n${message}\n\n- ${gym}`,
        });
      }
    }
  }
}

module.exports = { sendMail, notifyUsers };
