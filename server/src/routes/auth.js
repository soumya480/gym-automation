const router = require('express').Router();
const c = require('../controllers/auth');
const { protect } = require('../middleware/auth');

router.post('/register', c.register);
router.post('/login', c.login);
router.post('/google', c.googleLogin);
router.get('/me', protect, c.me);
router.put('/me', protect, c.updateMe);
router.put('/password', protect, c.changePassword);

module.exports = router;
