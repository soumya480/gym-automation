const router = require('express').Router();
const c = require('../controllers/dashboard');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/admin', authorize('admin'), c.admin);
router.get('/trainer', authorize('trainer'), c.trainer);
router.get('/member', authorize('member'), c.member);

module.exports = router;
