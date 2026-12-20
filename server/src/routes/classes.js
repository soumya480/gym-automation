const router = require('express').Router();
const c = require('../controllers/classes');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/', c.list);
router.post('/', authorize('admin', 'trainer'), c.create);
router.put('/:id', authorize('admin', 'trainer'), c.update);
router.delete('/:id', authorize('admin', 'trainer'), c.cancel);
router.get('/:id/bookings', authorize('admin', 'trainer'), c.bookings);
router.post('/:id/book', authorize('member'), c.book);
router.delete('/:id/book', authorize('member'), c.cancelBooking);

module.exports = router;
