const cron = require('node-cron');
const { runMaintenance, runReminders } = require('../services/maintenance');
const { runWhatsAppReminders, runDueOffers, resumeInterrupted } = require('../services/whatsappJobs');

function startJobs() {
  const timezone = process.env.TZ || 'Asia/Kolkata';
  const guard = (name, fn) => async () => {
    try {
      await fn();
    } catch (err) {
      console.error(`[job:${name}] failed:`, err.message);
    }
  };

  // Catch up immediately on boot (e.g. server was down overnight)
  guard('maintenance', runMaintenance)();
  guard('whatsapp-resume', resumeInterrupted)();

  cron.schedule('5 0 * * *', guard('maintenance', runMaintenance), { timezone }); // 00:05 daily
  cron.schedule('0 9 * * *', guard('reminders', runReminders), { timezone }); // 09:00 daily
  cron.schedule('0 10 * * *', guard('whatsapp-reminders', runWhatsAppReminders), { timezone }); // 10:00 daily
  cron.schedule('* * * * *', guard('whatsapp-offers', runDueOffers), { timezone }); // scheduled offers, every minute
  console.log(`Scheduled jobs registered (${timezone})`);
}

module.exports = { startJobs };
