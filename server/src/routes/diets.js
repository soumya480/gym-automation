const router = require('express').Router();
const DietPlan = require('../models/DietPlan');
const programs = require('../controllers/programs');
const { protect, authorize } = require('../middleware/auth');

const c = programs(DietPlan, 'diet plan');

router.use(protect);
router.get('/', c.list);
router.post('/', authorize('admin', 'trainer'), c.create);
router.put('/:id', authorize('admin', 'trainer'), c.update);
router.delete('/:id', authorize('admin', 'trainer'), c.remove);

module.exports = router;
