const router = require('express').Router();
const Equipment = require('../models/Equipment');
const crud = require('../controllers/crud');
const { protect, authorize } = require('../middleware/auth');

const c = crud(Equipment, { searchFields: ['name'], sort: { name: 1 } });

router.use(protect);
router.get('/', authorize('admin', 'trainer'), c.list);
router.post('/', authorize('admin'), c.create);
router.put('/:id', authorize('admin'), c.update);
router.delete('/:id', authorize('admin'), c.remove);

module.exports = router;
