const { query } = require('../utils/database');
const { validatePost } = require('../utils/validation');

const getAllPosts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      post_type,
      status = 'published',
      category,
      author,
      search,
      sortBy = 'created_at',
      sortOrder = 'DESC'
    } = req.query;

    let whereConditions = ['p.status = ?'];
    let params = [status];

    if (post_type) {
      whereConditions.push('p.post_type = ?');
      params.push(post_type);
    }

    if (category) {
      whereConditions.push('p.category_id = ?');
      params.push(category);
    }

    if (author) {
      whereConditions.push('p.author_id = ?');
      params.push(author);
    }

    if (search) {
      whereConditions.push('(p.title LIKE ? OR p.content LIKE ? OR p.excerpt LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
    const offset = (page - 1) * limit;

    const posts = await query(
      `SELECT p.*, 
              u.username as author_name,
              u.avatar_url as author_avatar,
              c.name as category_name
       FROM posts p
       LEFT JOIN users u ON p.author_id = u.id
       LEFT JOIN categories c ON p.category_id = c.id
       ${whereClause}
       ORDER BY ${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [countResult] = await query(
      `SELECT COUNT(*) as total FROM posts p ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: {
        posts,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching posts'
    });
  }
};

const getPostById = async (req, res) => {
  try {
    const { id } = req.params;
    const isSlug = isNaN(id);

    const [post] = await query(
      `SELECT p.*, 
              u.username as author_name,
              u.avatar_url as author_avatar,
              c.name as category_name,
              c.slug as category_slug
       FROM posts p
       LEFT JOIN users u ON p.author_id = u.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE ${isSlug ? 'p.slug = ?' : 'p.id = ?'} AND p.status = 'published'`,
      [id]
    );

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    const products = await query(
      `SELECT pp.*, p.name, p.price, p.sale_price, p.image_url, p.slug, p.rating
       FROM post_products pp
       LEFT JOIN products p ON pp.product_id = p.id
       WHERE pp.post_id = ?
       ORDER BY pp.position ASC`,
      [post.id]
    );

    // Increment view count
    await query(
      'UPDATE posts SET view_count = view_count + 1 WHERE id = ?',
      [post.id]
    );

    res.json({
      success: true,
      data: {
        post,
        products
      }
    });

  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching post'
    });
  }
};

const createPost = async (req, res) => {
  try {
    const {
      title,
      content,
      excerpt,
      post_type = 'blog',
      category_id,
      featured_image,
      rating,
      meta_title,
      meta_description,
      is_featured = false,
      products = []
    } = req.body;

    // Validate category_id if provided 
    if (category_id) {
      const [category] = await query(
        'SELECT id FROM categories WHERE id = ?',
        [category_id]
      );

      if (!category) {
        return res.status(400).json({
          success: false,
          message: 'Invalid category_id: Category does not exist'
        });
      }
    }

    // Generate slug from title
    const slug = title.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    const result = await query(
      `INSERT INTO posts 
       (title, slug, content, excerpt, author_id, post_type, category_id, 
        featured_image, rating, meta_title, meta_description, is_featured) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title, 
        slug, 
        content, 
        excerpt, 
        req.user.id, 
        post_type, 
        category_id || null,
        featured_image, 
        rating, 
        meta_title, 
        meta_description, 
        is_featured
      ]
    );

   if (products && products.length > 0) {
      for (const product of products) {
        await query(
          'INSERT INTO post_products (post_id, product_id, affiliate_link_custom, position) VALUES (?, ?, ?, ?)',
          [result.insertId, product.product_id, product.affiliate_link_custom, product.position || 0]
        );
      }
    }

    const [newPost] = await query(
      `SELECT p.*, u.username as author_name 
       FROM posts p 
       LEFT JOIN users u ON p.author_id = u.id 
       WHERE p.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Post created successfully',
      data: { post: newPost }
    });

  } catch (error) {
    console.error('Create post error:', error);
    
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        message: 'Post with this slug already exists'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error creating post'
    });
  }
};

const updatePost = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Check if post exists and user has permission
    const [existingPost] = await query(
      'SELECT * FROM posts WHERE id = ?',
      [id]
    );

    if (!existingPost) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check authorization 
    if (existingPost.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only update your own posts.'
      });
    }

    const allowedFields = [
      'title', 'content', 'excerpt', 'post_type', 'category_id', 
      'featured_image', 'rating', 'status', 'meta_title', 
      'meta_description', 'is_featured', 'published_at'
    ];

    const updates = [];
    const values = [];

    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(updateData[field]);
      }
    });

    if (updates.length === 0 && !updateData.products) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update'
      });
    }

    // Update post fields if there are any
    if (updates.length > 0) {
      values.push(id);
      await query(
        `UPDATE posts SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        values
      );
    }

    // Update products if provided
    if (updateData.products !== undefined) {
      if (updateData.products && updateData.products.length > 0) {
        const productIds = updateData.products.map(p => p.product_id);
        const placeholders = productIds.map(() => '?').join(',');
        
        const existingProducts = await query(
          `SELECT id FROM products WHERE id IN (${placeholders})`,
          productIds
        );

        const existingProductIds = existingProducts.map(p => p.id);
        const invalidProductIds = productIds.filter(id => !existingProductIds.includes(id));

        if (invalidProductIds.length > 0) {
          return res.status(400).json({
            success: false,
            message: `Invalid product IDs: ${invalidProductIds.join(', ')}`,
            validProducts: await query('SELECT id, name FROM products LIMIT 10')
          });
        }
      }

      // Remove existing products
      await query('DELETE FROM post_products WHERE post_id = ?', [id]);
      
      // Add new products
      if (updateData.products && updateData.products.length > 0) {
        for (const product of updateData.products) {
          await query(
            'INSERT INTO post_products (post_id, product_id, affiliate_link_custom, position) VALUES (?, ?, ?, ?)',
            [id, product.product_id, product.affiliate_link_custom || null, product.position || 0]
          );
        }
      }
    }

    const [updatedPost] = await query(
      `SELECT p.*, u.username as author_name 
       FROM posts p 
       LEFT JOIN users u ON p.author_id = u.id 
       WHERE p.id = ?`,
      [id]
    );

    res.json({
      success: true,
      message: 'Post updated successfully',
      data: { post: updatedPost }
    });

  } catch (error) {
    console.error('Update post error:', error);
    
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        message: 'Post with this slug already exists'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error updating post'
    });
  }
};

const deletePost = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if post exists
    const [existingPost] = await query(
      'SELECT * FROM posts WHERE id = ?',
      [id]
    );

    if (!existingPost) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check authorization
    if (existingPost.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only delete your own posts.'
      });
    }

    await query('DELETE FROM posts WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Post deleted successfully'
    });

  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting post'
    });
  }
};

const getPostsByAuthor = async (req, res) => {
  try {
    const { authorId } = req.params;
    const { page = 1, limit = 10, status = 'published' } = req.query;
    const offset = (page - 1) * limit;

    const posts = await query(
      `SELECT p.*, u.username as author_name, u.avatar_url as author_avatar
       FROM posts p
       LEFT JOIN users u ON p.author_id = u.id
       WHERE p.author_id = ? AND p.status = ?
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [authorId, status, parseInt(limit), offset]
    );

    const [countResult] = await query(
      'SELECT COUNT(*) as total FROM posts WHERE author_id = ? AND status = ?',
      [authorId, status]
    );

    res.json({
      success: true,
      data: {
        posts,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get author posts error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching author posts'
    });
  }
};

module.exports = {
  getAllPosts,
  getPostById,
  createPost,
  updatePost,
  deletePost,
  getPostsByAuthor
};