const router = require('express').Router();
const c = require('../controllers/whatsapp');
const { protect, authorize } = require('../middleware/auth');

router.use(protect, authorize('admin'));
router.get('/status', c.status);
router.get('/log', c.log);
router.post('/test', c.test);
router.get('/manual', c.manualList);
router.get('/offers/audience', c.audiencePreview);
router.get('/offers', c.listOffers);
router.post('/offers', c.createOffer);
router.put('/offers/:id', c.updateOffer);
router.delete('/offers/:id', c.deleteOffer);
router.post('/offers/:id/send', c.sendOfferNow);

module.exports = router;
