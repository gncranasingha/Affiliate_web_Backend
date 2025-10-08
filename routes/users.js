const express = require('express');
const {
  getAllUsers,
  getUserById,
  updateProfile,
  changePassword,
  updateUserRole,
  toggleUserStatus
} = require('../controllers/userController');
const { validateProfileUpdate, validatePasswordChange } = require('../utils/validation');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/:id', getUserById);

router.get('/', authenticateToken, authorizeRoles('admin'), getAllUsers);
router.put('/profile/:id', authenticateToken, validateProfileUpdate, updateProfile);
router.put('/change-password', authenticateToken, validatePasswordChange, changePassword);
router.put('/:id/role', authenticateToken, authorizeRoles('admin'), updateUserRole);
router.put('/:id/status', authenticateToken, authorizeRoles('admin','user'), toggleUserStatus);

module.exports = router;

