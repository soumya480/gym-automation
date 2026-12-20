/* Demo data. WARNING: wipes the database it points at. Run with: npm run seed */
require('dotenv').config();
process.env.TZ = process.env.TZ || 'Asia/Kolkata';
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Plan = require('./models/Plan');
const Membership = require('./models/Membership');
const Payment = require('./models/Payment');
const Attendance = require('./models/Attendance');
const GymClass = require('./models/GymClass');
const WorkoutPlan = require('./models/WorkoutPlan');
const DietPlan = require('./models/DietPlan');
const Progress = require('./models/Progress');
const Equipment = require('./models/Equipment');
const Expense = require('./models/Expense');
const Announcement = require('./models/Announcement');
const Notification = require('./models/Notification');
const Booking = require('./models/Booking');
const { createMembership, recordPayment } = require('./services/billing');
const { addDays, dateStr } = require('./utils/helpers');

(async () => {
  await connectDB();
  await Promise.all(
    [User, Plan, Membership, Payment, Attendance, GymClass, WorkoutPlan, DietPlan, Progress, Equipment, Expense, Announcement, Notification, Booking].map(
      (m) => m.deleteMany({})
    )
  );

  const admin = await User.create({ name: 'Gym Admin', email: 'admin@gym.com', password: 'Admin@123', role: 'admin', phone: '9000000001' });
  const trainer = await User.create({
    name: 'Rohit Sharma', email: 'trainer@gym.com', password: 'Trainer@123', role: 'trainer',
    phone: '9000000002', specialization: 'Strength & Conditioning', salary: 30000,
  });
  const trainer2 = await User.create({
    name: 'Anita Das', email: 'trainer2@gym.com', password: 'Trainer@123', role: 'trainer',
    phone: '9000000003', specialization: 'Yoga & Mobility', salary: 26000,
  });

  const members = [];
  const people = [
    ['Amit Roy', 'member1@gym.com', 'male', '1996-04-12'],
    ['Priya Sen', 'member2@gym.com', 'female', '1998-12-19'],
    ['Sourav Ghosh', 'member3@gym.com', 'male', '1992-08-03'],
    ['Neha Verma', 'member4@gym.com', 'female', '2000-01-25'],
  ];
  for (const [i, [name, email, gender, dob]] of people.entries()) {
    // eslint-disable-next-line no-await-in-loop
    members.push(
      await User.create({
        name, email, gender, dob, password: 'Member@123', role: 'member',
        phone: `90000001${i}0`, trainer: i % 2 === 0 ? trainer._id : trainer2._id,
        joinDate: addDays(new Date(), -(40 + i * 20)),
      })
    );
  }

  const [monthly, quarterly, half, annual] = await Plan.create([
    { name: 'Monthly', durationDays: 30, price: 1500, features: ['Gym floor access', 'Locker'] },
    { name: 'Quarterly', durationDays: 90, price: 4000, features: ['Gym floor access', 'Locker', '1 PT session'] },
    { name: 'Half-Yearly', durationDays: 180, price: 7000, features: ['Gym floor access', 'Locker', '3 PT sessions'] },
    { name: 'Annual', durationDays: 365, price: 12000, features: ['All access', 'Locker', '6 PT sessions', 'Diet consult'] },
  ]);

  // Memberships (one expiring soon, one expired, one with dues)
  const plans = [monthly, quarterly, annual, monthly];
  const starts = [addDays(new Date(), -25), addDays(new Date(), -10), addDays(new Date(), -30), addDays(new Date(), -60)];
  for (const [i, m] of members.entries()) {
    // eslint-disable-next-line no-await-in-loop
    const ms = await createMembership({ memberId: m._id, planId: plans[i]._id, startDate: starts[i], createdBy: admin._id });
    const pay = i === 1 ? 2000 : ms.amount; // member2 has dues
    // eslint-disable-next-line no-await-in-loop
    await recordPayment({ memberId: m._id, membershipId: ms._id, amount: pay, method: ['cash', 'upi', 'card', 'upi'][i], receivedBy: admin._id });
  }
  await Membership.updateMany({ status: 'active', endDate: { $lt: new Date() } }, { status: 'expired' });

  // Attendance for the last 3 weeks for the active members
  const att = [];
  for (let d = 1; d <= 21; d += 1) {
    const day = addDays(new Date(), -d);
    if (day.getDay() === 0) continue; // closed on Sundays
    [0, 1, 2].forEach((idx) => {
      if ((d + idx) % 3 === 0) return;
      const inAt = new Date(day);
      inAt.setHours(6 + idx * 3, 15, 0, 0);
      att.push({ member: members[idx]._id, date: dateStr(day), checkIn: inAt, checkOut: new Date(inAt.getTime() + 75 * 60000), method: 'qr' });
    });
  }
  await Attendance.insertMany(att);

  // Classes
  const tomorrow = addDays(new Date(), 1);
  const slot = (base, h) => {
    const s = new Date(base);
    s.setHours(h, 0, 0, 0);
    return s;
  };
  const classes = await GymClass.create([
    { title: 'Morning Yoga', trainer: trainer2._id, startsAt: slot(tomorrow, 6), endsAt: slot(tomorrow, 7), capacity: 15, location: 'Studio A' },
    { title: 'HIIT Blast', trainer: trainer._id, startsAt: slot(tomorrow, 18), endsAt: slot(tomorrow, 19), capacity: 20, location: 'Main Floor' },
    { title: 'Strength 101', trainer: trainer._id, startsAt: slot(addDays(new Date(), 2), 7), endsAt: slot(addDays(new Date(), 2), 8), capacity: 12, location: 'Weights Zone' },
  ]);
  await Booking.create({ gymClass: classes[0]._id, member: members[0]._id });

  // Programs
  await WorkoutPlan.create({
    member: members[0]._id, trainer: trainer._id, title: 'Push / Pull / Legs', goal: 'Muscle gain',
    days: [
      { day: 'Monday', focus: 'Push', exercises: [{ name: 'Bench Press', sets: 4, reps: '8-10', rest: '90s' }, { name: 'Overhead Press', sets: 3, reps: '10', rest: '60s' }] },
      { day: 'Wednesday', focus: 'Pull', exercises: [{ name: 'Deadlift', sets: 4, reps: '5', rest: '120s' }, { name: 'Pull-ups', sets: 3, reps: 'AMRAP', rest: '90s' }] },
      { day: 'Friday', focus: 'Legs', exercises: [{ name: 'Back Squat', sets: 4, reps: '8', rest: '120s' }, { name: 'Lunges', sets: 3, reps: '12', rest: '60s' }] },
    ],
  });
  await DietPlan.create({
    member: members[0]._id, trainer: trainer._id, title: 'Lean Bulk', goal: 'Muscle gain', caloriesTarget: 2800,
    meals: [
      { name: 'Breakfast', time: '08:00', items: 'Oats, 3 eggs, banana', calories: 650 },
      { name: 'Lunch', time: '13:00', items: 'Rice, dal, chicken curry, salad', calories: 850 },
      { name: 'Post-workout', time: '19:00', items: 'Whey shake, peanut butter toast', calories: 450 },
      { name: 'Dinner', time: '21:30', items: 'Roti, paneer, vegetables', calories: 750 },
    ],
  });
  await Progress.create([
    { member: members[0]._id, date: addDays(new Date(), -40), weight: 72, height: 175, bodyFat: 20, waist: 84, chest: 96 },
    { member: members[0]._id, date: addDays(new Date(), -20), weight: 73.5, height: 175, bodyFat: 19, waist: 83, chest: 98 },
    { member: members[0]._id, date: addDays(new Date(), -2), weight: 74.8, height: 175, bodyFat: 17.5, waist: 82, chest: 100 },
  ]);

  // Back-office
  await Equipment.create([
    { name: 'Treadmill', category: 'cardio', quantity: 6, status: 'working', purchaseDate: addDays(new Date(), -400), cost: 540000, lastServiceDate: addDays(new Date(), -80), nextServiceDate: addDays(new Date(), 2) },
    { name: 'Olympic Barbell', category: 'free-weights', quantity: 10, status: 'working', cost: 80000 },
    { name: 'Cable Crossover', category: 'strength', quantity: 1, status: 'maintenance', lastServiceDate: addDays(new Date(), -5), nextServiceDate: addDays(new Date(), 60) },
    { name: 'Rowing Machine', category: 'cardio', quantity: 2, status: 'out_of_order', notes: 'Chain snapped, spare ordered' },
  ]);
  await Expense.create([
    { title: 'Studio rent', category: 'rent', amount: 45000, date: addDays(new Date(), -5), createdBy: admin._id },
    { title: 'Trainer salaries', category: 'salary', amount: 56000, date: addDays(new Date(), -3), createdBy: admin._id },
    { title: 'Electricity bill', category: 'utilities', amount: 12400, date: addDays(new Date(), -12), createdBy: admin._id },
  ]);
  await Announcement.create({
    title: 'Holiday hours', message: 'The gym will open 7am - 12pm on 25 December. Happy holidays!', audience: 'all', createdBy: admin._id,
  });

  console.log('\nSeed complete. Demo logins:');
  console.log('  admin    admin@gym.com     / Admin@123');
  console.log('  trainer  trainer@gym.com   / Trainer@123');
  console.log('  member   member1@gym.com   / Member@123  (also member2..4)');
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
