const express = require('express');
const {
  getAllMerchants,
  createMerchant,
  updateMerchant
} = require('../controllers/merchantController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/', getAllMerchants);

router.post('/', authenticateToken, authorizeRoles('admin'), createMerchant);
router.put('/:id', authenticateToken, authorizeRoles('admin'), updateMerchant);

module.exports = router;