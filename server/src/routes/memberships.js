const router = require('express').Router();
const c = require('../controllers/memberships');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/', c.list);
router.post('/', authorize('admin'), c.assign);
router.post('/:id/renew', authorize('admin'), c.renew);
router.post('/:id/freeze', authorize('admin'), c.freeze);
router.post('/:id/unfreeze', authorize('admin'), c.unfreeze);
router.post('/:id/cancel', authorize('admin'), c.cancel);

module.exports = router;
