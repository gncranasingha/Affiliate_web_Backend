const express = require('express');
const {
  createAffiliateLink,
  getUserAffiliateLinks,
  trackClick,
  getClickStats,
  recordCommission
} = require('../controllers/affiliateController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/click/:short_code', trackClick);

router.post('/links', authenticateToken, authorizeRoles('admin', 'publisher'), createAffiliateLink);
router.get('/links', authenticateToken, authorizeRoles('admin', 'publisher'), getUserAffiliateLinks);
router.get('/stats/clicks', authenticateToken, authorizeRoles('admin', 'publisher'), getClickStats);

// Webhook route for commission tracking 
router.post('/webhook/commission', recordCommission);

module.exports = router;

