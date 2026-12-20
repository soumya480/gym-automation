const router = require('express').Router();
const c = require('../controllers/attendance');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/', c.list);
router.get('/today', authorize('admin', 'trainer'), c.today);
router.post('/check-in', c.checkIn); // staff by memberCode/member id; members only if ALLOW_SELF_CHECKIN=true
router.post('/check-out', authorize('admin', 'trainer', 'member'), c.checkOut);

module.exports = router;
