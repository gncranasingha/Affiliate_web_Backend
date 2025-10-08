const { query } = require('../utils/database');
const { v4: uuidv4 } = require('uuid');

const createAffiliateLink = async (req, res) => {
  try {
    const { original_url, product_id, post_id, name } = req.body;

    const short_code = uuidv4().substring(0, 8);

    const result = await query(
      `INSERT INTO affiliate_links (original_url, short_code, user_id, product_id, post_id, name) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [original_url, short_code, req.user.id, product_id, post_id, name]
    );

    const [newLink] = await query(
      `SELECT al.*, p.name as product_name, po.title as post_title
       FROM affiliate_links al
       LEFT JOIN products p ON al.product_id = p.id
       LEFT JOIN posts po ON al.post_id = po.id
       WHERE al.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Affiliate link created successfully',
      data: { affiliate_link: newLink }
    });

  } catch (error) {
    console.error('Create affiliate link error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating affiliate link'
    });
  }
};

const getUserAffiliateLinks = async (req, res) => {
  try {
    const { page = 1, limit = 20, product_id, post_id } = req.query;
    const offset = (page - 1) * limit;

    let whereConditions = ['al.user_id = ?'];
    let params = [req.user.id];

    if (product_id) {
      whereConditions.push('al.product_id = ?');
      params.push(product_id);
    }

    if (post_id) {
      whereConditions.push('al.post_id = ?');
      params.push(post_id);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const links = await query(
      `SELECT al.*, p.name as product_name, p.image_url as product_image,
              po.title as post_title, po.slug as post_slug
       FROM affiliate_links al
       LEFT JOIN products p ON al.product_id = p.id
       LEFT JOIN posts po ON al.post_id = po.id
       ${whereClause}
       ORDER BY al.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [countResult] = await query(
      `SELECT COUNT(*) as total FROM affiliate_links al ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: {
        affiliate_links: links,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult.total,
          pages: Math.ceil(countResult.total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Get affiliate links error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching affiliate links'
    });
  }
};

const trackClick = async (req, res) => {
  try {
    const { short_code } = req.params;

    const [affiliateLink] = await query(
      `SELECT al.*, u.id as user_id
       FROM affiliate_links al
       LEFT JOIN users u ON al.user_id = u.id
       WHERE al.short_code = ?`,
      [short_code]
    );

    if (!affiliateLink) {
      return res.status(404).json({
        success: false,
        message: 'Affiliate link not found'
      });
    }

     const userIp = req.ip || null;
    const userAgent = req.get('User-Agent') || null;
    const referralUrl = req.get('Referer') || null;

    await query(
      'INSERT INTO clicks_tracking (affiliate_link_id, user_ip, user_agent, referral_url) VALUES (?, ?, ?, ?)',
      [affiliateLink.id, userIp, userAgent, referralUrl]
    );

    await query(
      'UPDATE affiliate_links SET clicks = clicks + 1 WHERE id = ?',
      [affiliateLink.id]
    );

     await query(
      'INSERT INTO commissions (user_id, product_id, affiliate_link_id, click_date) VALUES (?, ?, ?, NOW())',
      [
        affiliateLink.user_id, 
        affiliateLink.product_id || null, 
        affiliateLink.id
      ]
    );

    res.redirect(affiliateLink.original_url);

  } catch (error) {
    console.error('Track click error:', error);
    res.status(500).json({
      success: false,
      message: 'Error processing affiliate link'
    });
  }
};

const getClickStats = async (req, res) => {
  try {
    const { days = 30, affiliate_link_id } = req.query;

    let whereConditions = ['al.user_id = ?'];
    let params = [req.user.id];

    if (affiliate_link_id) {
      whereConditions.push('ct.affiliate_link_id = ?');
      params.push(affiliate_link_id);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const dailyClicks = await query(
      `SELECT DATE(ct.created_at) as date, COUNT(*) as clicks
       FROM clicks_tracking ct
       JOIN affiliate_links al ON ct.affiliate_link_id = al.id
       ${whereClause} AND ct.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
       GROUP BY DATE(ct.created_at)
       ORDER BY date DESC`,
      [...params, parseInt(days)]
    );

    const topLinks = await query(
      `SELECT al.id, al.name, al.short_code, al.clicks, 
              p.name as product_name, po.title as post_title,
              COUNT(ct.id) as recent_clicks
       FROM affiliate_links al
       LEFT JOIN products p ON al.product_id = p.id
       LEFT JOIN posts po ON al.post_id = po.id
       LEFT JOIN clicks_tracking ct ON al.id = ct.affiliate_link_id AND ct.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
       WHERE al.user_id = ?
       GROUP BY al.id
       ORDER BY recent_clicks DESC
       LIMIT 10`,
      [parseInt(days), req.user.id]
    );

    res.json({
      success: true,
      data: {
        daily_clicks: dailyClicks,
        top_links: topLinks
      }
    });

  } catch (error) {
    console.error('Get click stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching click statistics'
    });
  }
};

const recordCommission = async (req, res) => {
  try {
    const { order_id, product_id, amount, commission_rate, affiliate_link_id, conversion_date } = req.body;

    const [commission] = await query(
      `SELECT id, user_id, click_date 
       FROM commissions 
       WHERE affiliate_link_id = ? AND product_id = ? AND status = 'pending'
       ORDER BY click_date DESC 
       LIMIT 1`,
      [affiliate_link_id, product_id]
    );

    if (!commission) {
      return res.status(404).json({
        success: false,
        message: 'No pending commission found for this link and product'
      });
    }

    await query(
      `UPDATE commissions 
       SET order_id = ?, amount = ?, commission_rate = ?, conversion_date = ?, status = 'approved'
       WHERE id = ?`,
      [order_id, amount, commission_rate, conversion_date || new Date(), commission.id]
    );

    res.json({
      success: true,
      message: 'Commission recorded successfully'
    });

  } catch (error) {
    console.error('Record commission error:', error);
    res.status(500).json({
      success: false,
      message: 'Error recording commission'
    });
  }
};

module.exports = {
  createAffiliateLink,
  getUserAffiliateLinks,
  trackClick,
  getClickStats,
  recordCommission
};