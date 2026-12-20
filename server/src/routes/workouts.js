const router = require('express').Router();
const WorkoutPlan = require('../models/WorkoutPlan');
const programs = require('../controllers/programs');
const { protect, authorize } = require('../middleware/auth');

const c = programs(WorkoutPlan, 'workout plan');

router.use(protect);
router.get('/', c.list);
router.post('/', authorize('admin', 'trainer'), c.create);
router.put('/:id', authorize('admin', 'trainer'), c.update);
router.delete('/:id', authorize('admin', 'trainer'), c.remove);

module.exports = router;
