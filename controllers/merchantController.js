const { query } = require('../utils/database');

const getAllMerchants = async (req, res) => {
  try {
    const { page = 1, limit = 20, status = 'active', search, sortBy = 'name', sortOrder = 'ASC' } = req.query;
    const offset = (page - 1) * limit;

    let whereConditions = ['1=1'];
    let params = [];

    if (status) {
      whereConditions.push('status = ?');
      params.push(status);
    }

    if (search) {
      whereConditions.push('(name LIKE ? OR description LIKE ? OR affiliate_network LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const merchants = await query(
      `SELECT m.*, 
              COUNT(p.id) as product_count,
              AVG(p.rating) as average_rating
       FROM merchants m
       LEFT JOIN products p ON m.id = p.merchant_id AND p.status = 'active'
       ${whereClause}
       GROUP BY m.id
       ORDER BY ${sortBy} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [countResult] = await query(
      `SELECT COUNT(*) as total FROM merchants ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: {
        merchants,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get merchants error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching merchants'
    });
  }
};

const createMerchant = async (req, res) => {
  try {
    const { name, description, website_url, logo_url, affiliate_network, commission_rate, contact_email } = req.body;

    const result = await query(
      `INSERT INTO merchants (name, description, website_url, logo_url, affiliate_network, commission_rate, contact_email) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, description, website_url, logo_url, affiliate_network, commission_rate, contact_email]
    );

    const [newMerchant] = await query('SELECT * FROM merchants WHERE id = ?', [result.insertId]);

    res.status(201).json({
      success: true,
      message: 'Merchant created successfully',
      data: { merchant: newMerchant }
    });

  } catch (error) {
    console.error('Create merchant error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating merchant'
    });
  }
};

const updateMerchant = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const [existingMerchant] = await query('SELECT * FROM merchants WHERE id = ?', [id]);
    if (!existingMerchant) {
      return res.status(404).json({
        success: false,
        message: 'Merchant not found'
      });
    }

    const allowedFields = ['name', 'description', 'website_url', 'logo_url', 'affiliate_network', 'commission_rate', 'contact_email', 'status'];
    const updates = [];
    const values = [];

    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(updateData[field]);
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
      `UPDATE merchants SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    const [updatedMerchant] = await query('SELECT * FROM merchants WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Merchant updated successfully',
      data: { merchant: updatedMerchant }
    });

  } catch (error) {
    console.error('Update merchant error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating merchant'
    });
  }
};

module.exports = {
  getAllMerchants,
  createMerchant,
  updateMerchant
};