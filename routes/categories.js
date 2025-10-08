const express = require('express');
const {
  getAllCategories,
  createCategory
} = require('../controllers/categoryController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/', getAllCategories);

router.post('/', authenticateToken, authorizeRoles('admin'), createCategory);

module.exports = router;