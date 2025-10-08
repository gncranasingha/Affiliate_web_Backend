const validator = require('validator');
const { body, validationResult } = require('express-validator');

// Custom validation functions
const isValidUsername = (username) => {
  return /^[a-zA-Z0-9_]{3,30}$/.test(username);
};

const isStrongPassword = (password) => {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(password);
};

// Validation result formatter
const formatValidationErrors = (errors) => {
  return errors.array().map(error => ({
    field: error.path,
    message: error.msg,
    value: error.value
  }));
};

// Express validation middleware handler
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: formatValidationErrors(errors)
    });
  }
  next();
};

// Registration validation rules
const validateRegistration = [
  // Username validation
  body('username')
    .notEmpty()
    .withMessage('Username is required')
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be between 3 and 30 characters')
    .custom((value) => {
      if (!isValidUsername(value)) {
        throw new Error('Username can only contain letters, numbers, and underscores');
      }
      return true;
    })
    .trim()
    .escape(),

  // Email validation
  body('email')
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail()
    .custom((value) => {
      if (!validator.isEmail(value)) {
        throw new Error('Invalid email format');
      }
      return true;
    }),

  // Password validation
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .custom((value) => {
      if (!isStrongPassword(value)) {
        throw new Error('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character');
      }
      return true;
    }),

  // Confirm password validation
  body('confirmPassword')
    .notEmpty()
    .withMessage('Please confirm your password')
    .custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error('Passwords do not match');
      }
      return true;
    }),

  // First name validation
  body('first_name')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name must be between 1 and 50 characters')
    .trim()
    .escape(),

  // Last name validation
  body('last_name')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name must be between 1 and 50 characters')
    .trim()
    .escape(),

  // Handle validation errors
  handleValidationErrors
];

// Login validation rules
const validateLogin = [
  // Email validation
  body('email')
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  // Password validation
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 1 })
    .withMessage('Password is required'),

  // Handle validation errors
  handleValidationErrors
];

// Product validation rules
const validateProduct = [
  body('name')
    .notEmpty()
    .withMessage('Product name is required')
    .isLength({ min: 2, max: 255 })
    .withMessage('Product name must be between 2 and 255 characters')
    .trim()
    .escape(),

  body('description')
    .notEmpty()
    .withMessage('Product description is required')
    .isLength({ min: 10, max: 2000 })
    .withMessage('Description must be between 10 and 2000 characters')
    .trim(),

  body('short_description')
    .optional()
    .isLength({ max: 300 })
    .withMessage('Short description cannot exceed 300 characters')
    .trim(),

  body('price')
    .notEmpty()
    .withMessage('Price is required')
    .isFloat({ min: 0 })
    .withMessage('Price must be a positive number'),

  body('sale_price')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Sale price must be a positive number')
    .custom((value, { req }) => {
      if (value && req.body.price && value >= req.body.price) {
        throw new Error('Sale price must be less than regular price');
      }
      return true;
    }),

  body('merchant_id')
    .notEmpty()
    .withMessage('Merchant ID is required')
    .isInt({ min: 1 })
    .withMessage('Valid merchant ID is required'),

  body('category_id')
    .notEmpty()
    .withMessage('Category ID is required')
    .isInt({ min: 1 })
    .withMessage('Valid category ID is required'),

  body('affiliate_url')
    .notEmpty()
    .withMessage('Affiliate URL is required')
    .isURL()
    .withMessage('Please provide a valid URL'),

  body('image_url')
    .optional()
    .isURL()
    .withMessage('Please provide a valid image URL'),

  body('gallery_images')
    .optional()
    .isArray()
    .withMessage('Gallery images must be an array'),

  body('features')
    .optional()
    .isArray()
    .withMessage('Features must be an array'),

  body('specifications')
    .optional()
    .isObject()
    .withMessage('Specifications must be an object'),

  body('status')
    .optional()
    .isIn(['active', 'inactive', 'draft'])
    .withMessage('Invalid status value'),

  handleValidationErrors
];

// Bulk product validation
const validateBulkProducts = [
  body('products')
    .isArray({ min: 1 })
    .withMessage('Products array is required and cannot be empty'),
  
  body('products.*.name')
    .notEmpty()
    .withMessage('Product name is required')
    .isLength({ min: 2, max: 255 })
    .withMessage('Product name must be between 2 and 255 characters'),

  body('products.*.description')
    .notEmpty()
    .withMessage('Product description is required')
    .isLength({ min: 10 })
    .withMessage('Description must be at least 10 characters'),

  body('products.*.price')
    .notEmpty()
    .withMessage('Price is required')
    .isFloat({ min: 0 })
    .withMessage('Price must be a positive number'),

  body('products.*.merchant_id')
    .notEmpty()
    .withMessage('Merchant ID is required')
    .isInt({ min: 1 })
    .withMessage('Valid merchant ID is required'),

  body('products.*.category_id')
    .notEmpty()
    .withMessage('Category ID is required')
    .isInt({ min: 1 })
    .withMessage('Valid category ID is required'),

  body('products.*.affiliate_url')
    .notEmpty()
    .withMessage('Affiliate URL is required')
    .isURL()
    .withMessage('Please provide a valid URL'),

  handleValidationErrors
];

// Bulk status update validation
const validateBulkStatus = [
  body('product_ids')
    .isArray({ min: 1 })
    .withMessage('Product IDs array is required and cannot be empty'),

  body('product_ids.*')
    .isInt({ min: 1 })
    .withMessage('Each product ID must be a positive integer'),

  body('status')
    .isIn(['active', 'inactive', 'draft'])
    .withMessage('Status must be one of: active, inactive, draft'),

  handleValidationErrors
];

// Post validation rules
const validatePost = [
  body('title')
    .notEmpty()
    .withMessage('Post title is required')
    .isLength({ min: 5, max: 255 })
    .withMessage('Title must be between 5 and 255 characters')
    .trim()
    .escape(),

  body('content')
    .notEmpty()
    .withMessage('Post content is required')
    .isLength({ min: 50 })
    .withMessage('Content must be at least 50 characters long')
    .trim(),

  body('excerpt')
    .optional()
    .isLength({ max: 300 })
    .withMessage('Excerpt cannot exceed 300 characters')
    .trim(),

  body('post_type')
    .optional()
    .isIn(['blog', 'review', 'tutorial', 'comparison'])
    .withMessage('Invalid post type'),

  body('rating')
    .optional()
    .isFloat({ min: 0, max: 5 })
    .withMessage('Rating must be between 0 and 5'),

  handleValidationErrors
];

// User review validation
const validateUserReview = [
  body('rating')
    .notEmpty()
    .withMessage('Rating is required')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be between 1 and 5'),

  body('review_text')
    .optional()
    .isLength({ min: 10, max: 1000 })
    .withMessage('Review text must be between 10 and 1000 characters')
    .trim()
    .escape(),

  body('product_id')
    .notEmpty()
    .withMessage('Product ID is required')
    .isInt({ min: 1 })
    .withMessage('Valid product ID is required'),

  handleValidationErrors
];

// Profile update validation
const validateProfileUpdate = [
  body('first_name')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name must be between 1 and 50 characters')
    .trim()
    .escape(),

  body('last_name')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name must be between 1 and 50 characters')
    .trim()
    .escape(),

  body('bio')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Bio cannot exceed 500 characters')
    .trim(),

  body('avatar_url')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for avatar'),

  handleValidationErrors
];

// Password change validation
const validatePasswordChange = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),

  body('newPassword')
    .notEmpty()
    .withMessage('New password is required')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters long')
    .custom((value) => {
      if (!isStrongPassword(value)) {
        throw new Error('New password must contain at least one uppercase letter, one lowercase letter, one number, and one special character');
      }
      return true;
    }),

  body('confirmPassword')
    .notEmpty()
    .withMessage('Please confirm your new password')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('New passwords do not match');
      }
      return true;
    }),

  handleValidationErrors
];

// Newsletter subscription validation
const validateNewsletterSubscription = [
  body('email')
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('first_name')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name must be between 1 and 50 characters')
    .trim()
    .escape(),

  handleValidationErrors
];

module.exports = {
  validateRegistration,
  validateLogin,
  validateProduct,
  validatePost,
  validateUserReview,
  validateProfileUpdate,
  validatePasswordChange,
  validateNewsletterSubscription,
  handleValidationErrors,
  formatValidationErrors,
  isValidUsername,
  isStrongPassword
};