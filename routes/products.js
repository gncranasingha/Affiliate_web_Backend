const express = require('express');
const {
  getAllProducts,
  getProductById,
  getProductBySlug,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkCreateProducts,
  bulkUpdateStatus,
  getProductsByMerchant,
  getProductsByCategory,
  searchProducts,
  getFeaturedProducts,
  getProductsOnSale
} = require('../controllers/productController');
const { validateProduct } = require('../utils/validation');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();


router.get('/', getAllProducts);
router.get('/search', searchProducts);
router.get('/featured', getFeaturedProducts);
router.get('/sale', getProductsOnSale);
router.get('/merchant/:merchantId', getProductsByMerchant);
router.get('/category/:categoryId', getProductsByCategory);
router.get('/:id', getProductById);
router.get('/slug/:slug', getProductBySlug);

router.post('/', authenticateToken, authorizeRoles('admin', 'publisher'), validateProduct, createProduct);
router.put('/:id', authenticateToken, authorizeRoles('admin', 'publisher'),  updateProduct);
router.delete('/:id', authenticateToken, authorizeRoles('admin'), deleteProduct);

router.post('/bulk/create', authenticateToken, authorizeRoles('admin'), bulkCreateProducts);
router.put('/bulk/status', authenticateToken, authorizeRoles('admin'), bulkUpdateStatus);

module.exports = router;

