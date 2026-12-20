const router = require('express').Router();
const Expense = require('../models/Expense');
const crud = require('../controllers/crud');
const { protect, authorize } = require('../middleware/auth');

const c = crud(Expense, {
  searchFields: ['title'],
  sort: { date: -1 },
  prepare: (req, body) => ({ ...body, createdBy: req.user._id }),
});

router.use(protect, authorize('admin'));
router.get('/', c.list);
router.post('/', c.create);
router.put('/:id', c.update);
router.delete('/:id', c.remove);

module.exports = router;
