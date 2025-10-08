const { query } = require('../utils/database');

const getAllCategories = async (req, res) => {
  try {
    const { include_inactive = false } = req.query;

    const whereCondition = include_inactive ? '' : 'WHERE is_active = TRUE';
    
    const categories = await query(
      `SELECT c.*, 
              parent.name as parent_name,
              COUNT(p.id) as product_count
       FROM categories c
       LEFT JOIN categories parent ON c.parent_id = parent.id
       LEFT JOIN products p ON c.id = p.category_id AND p.status = 'active'
       ${whereCondition}
       GROUP BY c.id
       ORDER BY c.parent_id IS NULL DESC, c.name ASC`
    );

    // Build hierarchical structure
    const buildTree = (categories, parentId = null) => {
      return categories
        .filter(category => category.parent_id === parentId)
        .map(category => ({
          ...category,
          children: buildTree(categories, category.id)
        }));
    };

    const categoryTree = buildTree(categories);

    res.json({
      success: true,
      data: {
        categories: categoryTree,
        flat: categories
      }
    });

  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching categories'
    });
  }
};

const createCategory = async (req, res) => {
  try {
    const { name, slug, description, parent_id, image_url, meta_title, meta_description } = req.body;

    if (!name || !slug) {
      return res.status(400).json({
        success: false,
        message: 'Name and slug are required fields'
      });
    }

    const result = await query(
      `INSERT INTO categories (name, slug, description, parent_id, image_url, meta_title, meta_description) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        slug,
        description || null,
        parent_id || null,
        image_url || null,
        meta_title || null,
        meta_description || null
      ]
    );

    const [newCategory] = await query(
      `SELECT c.*, parent.name as parent_name
       FROM categories c
       LEFT JOIN categories parent ON c.parent_id = parent.id
       WHERE c.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: { category: newCategory }
    });

  } catch (error) {
    console.error('Create category error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating category'
    });
  }
};

module.exports = {
  getAllCategories,
  createCategory
};