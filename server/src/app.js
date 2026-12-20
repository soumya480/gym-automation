const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { notFound, errorHandler } = require('./middleware/error');
const { loginLimiter } = require('./middleware/rateLimit');

const app = express();

// Behind Vercel + a host like Render the real visitor IP is in X-Forwarded-For; needed for the login rate limiter.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

app.use(helmet());
app.use(
  cors({
    origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
    credentials: true,
  })
);
// Razorpay webhook must receive the raw body to verify its signature, so it is mounted before express.json()
app.post('/api/payments/razorpay/webhook', express.raw({ type: '*/*', limit: '1mb' }), require('./controllers/payments').razorpayWebhook);
// WhatsApp webhook also needs the raw body (signature check)
const whatsappCtl = require('./controllers/whatsapp');
app.get('/api/whatsapp/webhook', whatsappCtl.webhookVerify);
app.post('/api/whatsapp/webhook', express.raw({ type: '*/*', limit: '1mb' }), whatsappCtl.webhookReceive);
app.use(express.json({ limit: '2mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date() }));

app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/google', loginLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/plans', require('./routes/plans'));
app.use('/api/memberships', require('./routes/memberships'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/whatsapp', require('./routes/whatsapp'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/classes', require('./routes/classes'));
app.use('/api/workouts', require('./routes/workouts'));
app.use('/api/diets', require('./routes/diets'));
app.use('/api/progress', require('./routes/progress'));
app.use('/api/equipment', require('./routes/equipment'));
app.use('/api/expenses', require('./routes/expenses'));
app.use('/api/announcements', require('./routes/announcements'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/dashboard', require('./routes/dashboard'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
