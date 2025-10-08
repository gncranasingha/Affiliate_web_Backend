const { query } = require('../utils/database');

const getAllProducts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      category,
      merchant,
      minPrice,
      maxPrice,
      search,
      status = 'active',
      sortBy = 'created_at',
      sortOrder = 'DESC'
    } = req.query;

    let whereConditions = ['p.status = ?'];
    let params = [status];

    if (category) {
      whereConditions.push('p.category_id = ?');
      params.push(category);
    }

    if (merchant) {
      whereConditions.push('p.merchant_id = ?');
      params.push(merchant);
    }

    if (minPrice) {
      whereConditions.push('COALESCE(p.sale_price, p.price) >= ?');
      params.push(parseFloat(minPrice));
    }

    if (maxPrice) {
      whereConditions.push('COALESCE(p.sale_price, p.price) <= ?');
      params.push(parseFloat(maxPrice));
    }

    if (search) {
      whereConditions.push('(p.name LIKE ? OR p.description LIKE ? OR p.short_description LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
    const offset = (page - 1) * limit;

    const products = await query(
      `SELECT p.*, 
              m.name as merchant_name,
              m.logo_url as merchant_logo,
              m.commission_rate as merchant_commission,
              c.name as category_name,
              c.slug as category_slug,
              (SELECT AVG(rating) FROM user_reviews WHERE product_id = p.id AND status = 'approved') as average_rating,
              (SELECT COUNT(*) FROM user_reviews WHERE product_id = p.id AND status = 'approved') as review_count
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       LEFT JOIN categories c ON p.category_id = c.id
       ${whereClause}
       ORDER BY ${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [countResult] = await query(
      `SELECT COUNT(*) as total FROM products p ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: {
        products,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching products'
    });
  }
};

const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    const [product] = await query(
      `SELECT p.*, 
              m.name as merchant_name,
              m.description as merchant_description,
              m.website_url as merchant_website,
              m.logo_url as merchant_logo,
              m.commission_rate as merchant_commission,
              c.name as category_name,
              c.slug as category_slug
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ? AND p.status = 'active'`,
      [id]
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Get related products
    const relatedProducts = await query(
      `SELECT id, name, price, sale_price, image_url, slug
       FROM products 
       WHERE category_id = ? AND id != ? AND status = 'active'
       LIMIT 6`,
      [product.category_id, id]
    );

    // Get user reviews 
    let reviews = [];
    try {
      reviews = await query(
        `SELECT ur.*, u.username, u.avatar_url
         FROM user_reviews ur
         LEFT JOIN users u ON ur.user_id = u.id
         WHERE ur.product_id = ? AND ur.status = 'approved'
         ORDER BY ur.created_at DESC
         LIMIT 10`,
        [id]
      );
    } catch (error) {
      console.log('User reviews table not available yet:', error.message);
      
    }

    // Get posts featuring this product 
    let featuredPosts = [];
    try {
      featuredPosts = await query(
        `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image, u.username as author_name
         FROM posts p
         JOIN post_products pp ON p.id = pp.post_id
         JOIN users u ON p.author_id = u.id
         WHERE pp.product_id = ? AND p.status = 'published'
         ORDER BY p.created_at DESC
         LIMIT 5`,
        [id]
      );
    } catch (error) {
      console.log('Posts or post_products tables not available yet:', error.message);
      
    }

    res.json({
      success: true,
      data: {
        product,
        relatedProducts,
        reviews,
        featuredPosts
      }
    });

  } catch (error) {
    console.error('Get product error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching product'
    });
  }
};

const getProductBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const [product] = await query(
      `SELECT p.*, 
              m.name as merchant_name,
              m.description as merchant_description,
              m.website_url as merchant_website,
              m.logo_url as merchant_logo,
              m.commission_rate as merchant_commission,
              c.name as category_name,
              c.slug as category_slug
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.slug = ? AND p.status = 'active'`,
      [slug]
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      data: { product }
    });

  } catch (error) {
    console.error('Get product by slug error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching product'
    });
  }
};

const createProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      short_description,
      price,
      sale_price,
      image_url,
      gallery_images,
      merchant_id,
      category_id,
      affiliate_url,
      features,
      specifications,
      meta_title,
      meta_description
    } = req.body;

     if (!name || !merchant_id || !category_id) {
      return res.status(400).json({
        success: false,
        message: 'Name, merchant_id, and category_id are required fields'
      });
    }

    // Generate slug from name
    const slug = name.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    // Prepare data for insertion
    const insertData = [
      name,
      slug,
      description || null,
      short_description || null,
      price || null,
      sale_price || null,
      image_url || null,
      gallery_images ? JSON.stringify(gallery_images) : null,
      merchant_id,
      category_id,
      affiliate_url || null,
      features ? JSON.stringify(features) : null,
      specifications ? JSON.stringify(specifications) : null,
      meta_title || null,
      meta_description || null
    ];

    const result = await query(
      `INSERT INTO products 
       (name, slug, description, short_description, price, sale_price, image_url, 
        gallery_images, merchant_id, category_id, affiliate_url, features, 
        specifications, meta_title, meta_description) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      insertData
    );

    const [newProduct] = await query(
      `SELECT p.*, m.name as merchant_name, c.name as category_name
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ?`,
      [result.insertId]
    );

    // Parse JSON fields
    ['gallery_images', 'features', 'specifications'].forEach(field => {
      if (newProduct[field]) {
        newProduct[field] = JSON.parse(newProduct[field]);
      }
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: { product: newProduct }
    });

  } catch (error) {
    console.error('Create product error:', error);
    
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        message: 'Product with this name already exists'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error creating product'
    });
  }
};

const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Check if product exists
    const [existingProduct] = await query('SELECT * FROM products WHERE id = ?', [id]);
    if (!existingProduct) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Build update query dynamically
    const allowedFields = [
      'name', 'description', 'short_description', 'price', 'sale_price', 
      'image_url', 'gallery_images', 'merchant_id', 'category_id', 
      'affiliate_url', 'features', 'specifications', 'status', 
      'meta_title', 'meta_description'
    ];
    
    const updates = [];
    const values = [];

    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        updates.push(`${field} = ?`);
        
        // Handle JSON fields
        if (field === 'gallery_images' || field === 'features') {
          values.push(JSON.stringify(updateData[field] || []));
        } else if (field === 'specifications') {
          values.push(JSON.stringify(updateData[field] || {}));
        } else {
          values.push(updateData[field]);
        }
      }
    });

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update'
      });
    }

    values.push(id);

    await query(
      `UPDATE products SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      values
    );

    const [updatedProduct] = await query(
      `SELECT p.*, m.name as merchant_name, c.name as category_name
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ?`,
      [id]
    );

    res.json({
      success: true,
      message: 'Product updated successfully',
      data: { product: updatedProduct }
    });

  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating product'
    });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const [existingProduct] = await query('SELECT * FROM products WHERE id = ?', [id]);
    if (!existingProduct) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    await query('DELETE FROM products WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Product deleted successfully'
    });

  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting product'
    });
  }
};

const bulkCreateProducts = async (req, res) => {
  try {
    const { products } = req.body;

    if (!products || !Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Products array is required'
      });
    }

    const results = [];
    const errors = [];

    for (const productData of products) {
      try {
        const {
          name, 
          description, 
          short_description = '', 
          price, 
          sale_price = null, 
          image_url = '',
          gallery_images = [],
          merchant_id, 
          category_id, 
          affiliate_url, 
          features = [],
          specifications = {},
          status = 'draft'
        } = productData;

        if (!name || !description || !price || !merchant_id || !category_id || !affiliate_url) {
          errors.push({
            product: name || 'Unknown Product',
            error: 'Missing required fields: name, description, price, merchant_id, category_id, or affiliate_url'
          });
          continue; 
        }

        // Generate slug from name
        const slug = name.toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)+/g, '');

        const result = await query(
          `INSERT INTO products 
           (name, slug, description, short_description, price, sale_price, image_url, 
            gallery_images, merchant_id, category_id, affiliate_url, features, 
            specifications, status) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            name, 
            slug, 
            description, 
            short_description, 
            price, 
            sale_price,
            image_url,
            JSON.stringify(gallery_images),
            merchant_id, 
            category_id, 
            affiliate_url,
            JSON.stringify(features), 
            JSON.stringify(specifications), 
            status
          ]
        );

        const [newProduct] = await query(
          `SELECT p.*, m.name as merchant_name, c.name as category_name
           FROM products p
           LEFT JOIN merchants m ON p.merchant_id = m.id
           LEFT JOIN categories c ON p.category_id = c.id
           WHERE p.id = ?`,
          [result.insertId]
        );

        results.push(newProduct);

      } catch (error) {
        console.error('Error creating product:', error);
        errors.push({
          product: productData.name || 'Unknown Product',
          error: error.message
        });
      }
    }

    res.status(201).json({
      success: true,
      message: `Successfully created ${results.length} products, ${errors.length} failed`,
      data: {
        created: results,
        errors: errors
      }
    });

  } catch (error) {
    console.error('Bulk create products error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating products in bulk'
    });
  }
};
const bulkUpdateStatus = async (req, res) => {
  try {
    const { product_ids, status } = req.body;

    if (!product_ids || !Array.isArray(product_ids) || product_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Product IDs array is required'
      });
    }

    if (!['active', 'inactive', 'draft'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status value'
      });
    }

    // Convert array to comma-separated string for SQL IN clause
    const placeholders = product_ids.map(() => '?').join(',');
    
    const result = await query(
      `UPDATE products SET status = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id IN (${placeholders})`,
      [status, ...product_ids]
    );

    res.json({
      success: true,
      message: `Updated status for ${result.affectedRows} products`,
      data: {
        affected_rows: result.affectedRows
      }
    });

  } catch (error) {
    console.error('Bulk update status error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating product status in bulk'
    });
  }
};

const getProductsByMerchant = async (req, res) => {
  try {
    const { merchantId } = req.params;
    const { page = 1, limit = 10, status = 'active' } = req.query;
    const offset = (page - 1) * limit;

    const products = await query(
      `SELECT p.*, c.name as category_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.merchant_id = ? AND p.status = ?
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [merchantId, status, parseInt(limit), offset]
    );

    const [countResult] = await query(
      'SELECT COUNT(*) as total FROM products WHERE merchant_id = ? AND status = ?',
      [merchantId, status]
    );

    res.json({
      success: true,
      data: {
        products,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get products by merchant error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching products by merchant'
    });
  }
};

const getProductsByCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const { page = 1, limit = 10, status = 'active' } = req.query;
    const offset = (page - 1) * limit;

    const products = await query(
      `SELECT p.*, m.name as merchant_name, m.logo_url as merchant_logo
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       WHERE p.category_id = ? AND p.status = ?
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [categoryId, status, parseInt(limit), offset]
    );

    const [countResult] = await query(
      'SELECT COUNT(*) as total FROM products WHERE category_id = ? AND status = ?',
      [categoryId, status]
    );

    res.json({
      success: true,
      data: {
        products,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get products by category error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching products by category'
    });
  }
};

const searchProducts = async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        message: 'Search query is required'
      });
    }

    const offset = (page - 1) * limit;

    const products = await query(
      `SELECT p.*, m.name as merchant_name, c.name as category_name
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE (p.name LIKE ? OR p.description LIKE ? OR p.short_description LIKE ?)
       AND p.status = 'active'
       ORDER BY 
         CASE 
           WHEN p.name LIKE ? THEN 1
           WHEN p.name LIKE ? THEN 2
           ELSE 3
         END,
         p.created_at DESC
       LIMIT ? OFFSET ?`,
      [
        `%${q}%`, `%${q}%`, `%${q}%`,
        `${q}%`, `%${q}%`,
        parseInt(limit), offset
      ]
    );

    const [countResult] = await query(
      `SELECT COUNT(*) as total 
       FROM products 
       WHERE (name LIKE ? OR description LIKE ? OR short_description LIKE ?)
       AND status = 'active'`,
      [`%${q}%`, `%${q}%`, `%${q}%`]
    );

    res.json({
      success: true,
      data: {
        query: q,
        products,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Search products error:', error);
    res.status(500).json({
      success: false,
      message: 'Error searching products'
    });
  }
};

const getFeaturedProducts = async (req, res) => {
  try {
    const { limit = 8 } = req.query;

    const products = await query(
      `SELECT p.*, m.name as merchant_name, m.logo_url as merchant_logo
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       WHERE p.status = 'active'
       ORDER BY p.rating DESC, p.review_count DESC, p.created_at DESC
       LIMIT ?`,
      [parseInt(limit)]
    );

    res.json({
      success: true,
      data: { products }
    });

  } catch (error) {
    console.error('Get featured products error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching featured products'
    });
  }
};

const getProductsOnSale = async (req, res) => {
  try {
    const { page = 1, limit = 12 } = req.query;
    const offset = (page - 1) * limit;

    const products = await query(
      `SELECT p.*, m.name as merchant_name,
              ROUND(((p.price - p.sale_price) / p.price) * 100) as discount_percentage
       FROM products p
       LEFT JOIN merchants m ON p.merchant_id = m.id
       WHERE p.sale_price IS NOT NULL 
         AND p.sale_price < p.price 
         AND p.status = 'active'
       ORDER BY discount_percentage DESC
       LIMIT ? OFFSET ?`,
      [parseInt(limit), offset]
    );

    const [countResult] = await query(
      `SELECT COUNT(*) as total 
       FROM products 
       WHERE sale_price IS NOT NULL 
         AND sale_price < price 
         AND status = 'active'`
    );

    res.json({
      success: true,
      data: {
        products,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get products on sale error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching products on sale'
    });
  }
};

module.exports = {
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
};