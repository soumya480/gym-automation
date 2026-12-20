require('dotenv').config();
process.env.TZ = process.env.TZ || 'Asia/Kolkata';

if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET in environment. Copy .env.example to .env first.');
  process.exit(1);
}

const app = require('./src/app');
const connectDB = require('./src/config/db');
const { startJobs } = require('./src/jobs/scheduler');

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
    startJobs();
  })
  .catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
