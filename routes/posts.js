const express = require('express');
const {
  getAllPosts,
  getPostById,
  createPost,
  updatePost,
  deletePost,
  getPostsByAuthor
} = require('../controllers/postController');
const { validatePost } = require('../utils/validation');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/', getAllPosts);
router.get('/:id', getPostById);
router.get('/author/:authorId', getPostsByAuthor);

router.post('/', authenticateToken, authorizeRoles('admin', 'publisher'), validatePost, createPost);
router.put('/:id', authenticateToken, authorizeRoles('admin', 'publisher'), validatePost, updatePost);
router.delete('/:id', authenticateToken, authorizeRoles('admin', 'publisher'), deletePost);

module.exports = router;

