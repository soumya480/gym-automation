const router = require('express').Router();
const c = require('../controllers/payments');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/online/config', c.onlineConfig);
router.post('/razorpay/order', authorize('member'), c.razorpayOrder);
router.post('/razorpay/verify', authorize('member'), c.razorpayVerify);
router.post('/razorpay/cancel', authorize('member'), c.razorpayCancel);
router.get('/export', authorize('admin'), c.exportCsv);
router.get('/', authorize('admin', 'member'), c.list);
router.post('/', authorize('admin'), c.create);
router.get('/:id/invoice', authorize('admin', 'member'), c.invoice);

module.exports = router;
