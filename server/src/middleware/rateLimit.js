// Tiny in-memory limiter for login attempts (use Redis-backed limiter if you scale to many instances)
const hits = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 20;

exports.loginLimiter = (req, res, next) => {
  if (req.method !== 'POST') return next();
  const key = req.ip;
  const now = Date.now();
  const entry = hits.get(key) || { count: 0, reset: now + WINDOW_MS };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + WINDOW_MS;
  }
  entry.count += 1;
  hits.set(key, entry);
  if (entry.count > MAX_ATTEMPTS) {
    return res.status(429).json({ message: 'Too many login attempts. Try again later.' });
  }
  next();
};
