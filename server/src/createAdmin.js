/*
 * Create (or promote) your real admin, so you can sign in with Google.
 *
 *   npm run create-admin -- you@gmail.com "Your Name"
 *   npm run create-admin -- you@gmail.com "Your Name" --deactivate-demo
 *
 * --deactivate-demo switches off the accounts created by `npm run seed`
 * (they have well-known passwords, so never leave them active in production).
 */
require('dotenv').config();
const crypto = require('crypto');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');

const DEMO_EMAILS = [
  'admin@gym.com', 'trainer@gym.com', 'trainer2@gym.com',
  'member1@gym.com', 'member2@gym.com', 'member3@gym.com', 'member4@gym.com',
];

(async () => {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const deactivateDemo = process.argv.includes('--deactivate-demo');
  const [emailArg, nameArg] = args;

  if (!emailArg || !emailArg.includes('@')) {
    console.error('Usage: npm run create-admin -- you@gmail.com "Your Name" [--deactivate-demo]');
    process.exit(1);
  }
  const email = emailArg.toLowerCase().trim();

  await connectDB();

  let user = await User.findOne({ email });
  if (user) {
    user.role = 'admin';
    user.status = 'active';
    await user.save();
    console.log(`Existing account ${email} is now an active admin.`);
  } else {
    user = await User.create({
      name: nameArg || email.split('@')[0],
      email,
      role: 'admin',
      password: crypto.randomBytes(24).toString('hex'), // unused; you sign in with Google
    });
    console.log(`Admin created for ${email}.`);
  }

  if (deactivateDemo) {
    const demo = DEMO_EMAILS.filter((e) => e !== email);
    const r = await User.updateMany({ email: { $in: demo } }, { status: 'inactive' });
    console.log(`Deactivated ${r.modifiedCount} demo account(s).`);
  }

  console.log('Done. Choose "Admin" on the sign-in page and continue with that Google account.');
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error(err.message);
  await mongoose.disconnect();
  process.exit(1);
});
