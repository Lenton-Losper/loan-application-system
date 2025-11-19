const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');

// GET /api/audits - return recent audit trail entries
router.get('/', authenticate, restrictTo('Audits','ManageConfig'), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 200;
    const result = await pool.query('SELECT id, user_id, action, entity_type, entity_id, details, created_at FROM audit_trail ORDER BY created_at DESC LIMIT $1', [limit]);
    res.json(result.rows);
  } catch (error) {
    console.error('Failed to fetch audits', error);
    res.status(500).json({ error: 'Failed to fetch audits' });
  }
});

module.exports = router;
