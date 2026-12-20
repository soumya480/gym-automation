const router = require('express').Router();
const Plan = require('../models/Plan');
const crud = require('../controllers/crud');
const { protect, authorize } = require('../middleware/auth');

const c = crud(Plan, {
  searchFields: ['name'],
  sort: { price: 1 },
  // members only ever see plans they can actually buy
  scope: (req) => (req.user.role === 'member' ? { isActive: true } : {}),
});

router.use(protect);
router.get('/', c.list);
router.post('/', authorize('admin'), c.create);
router.put('/:id', authorize('admin'), c.update);
router.delete('/:id', authorize('admin'), c.remove);

module.exports = router;
