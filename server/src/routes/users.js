const router = require('express').Router();
const c = require('../controllers/users');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/', authorize('admin', 'trainer'), c.list);
router.post('/', authorize('admin'), c.create);
router.get('/:id/overview', authorize('admin', 'trainer'), c.overview);
router.get('/:id', c.getOne);
router.put('/:id', authorize('admin'), c.update);
router.delete('/:id', authorize('admin'), c.remove);

module.exports = router;
