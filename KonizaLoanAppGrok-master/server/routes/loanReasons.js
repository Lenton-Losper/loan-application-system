const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');

// GET /api/loan-reasons - list active reasons
router.get('/', authenticate, async (req, res) => {
  try {
    const all = String(req.query.all || '').toLowerCase();
    let showAll = all === '1' || all === 'true' || all === 'yes';
    // Only allow listing ALL reasons (including inactive) if user has explicit view permission or ManageConfig
    if (showAll) {
      const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
      const canViewAll = perms.includes('LoanReason.View') || perms.includes('ManageConfig');
      if (!canViewAll) showAll = false;
    }
    const sql = showAll
      ? `SELECT id, name, description, is_active
         FROM loan_reasons
         ORDER BY is_active DESC, name ASC`
      : `SELECT id, name, description, is_active
         FROM loan_reasons
         WHERE is_active = TRUE
         ORDER BY name ASC`;
    const result = await pool.query(sql);
    res.json(result.rows || []);
  } catch (e) {
    console.error('Failed to fetch loan reasons:', e);
    res.status(500).json({ error: 'Failed to fetch loan reasons' });
  }
});

// Admin/Staff with permission: Create a new loan reason
router.post('/', authenticate, restrictTo('LoanReason.Create', 'ManageConfig'), async (req, res) => {
  const { name, description, is_active } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Name is required' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO loan_reasons (name, description, is_active)
       VALUES ($1, $2, COALESCE($3, TRUE))
       ON CONFLICT (name) DO UPDATE SET
         description = EXCLUDED.description,
         is_active = EXCLUDED.is_active,
         updated_at = CURRENT_TIMESTAMP
       RETURNING id, name, description, is_active`,
      [name.trim(), description || null, typeof is_active === 'boolean' ? is_active : true]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    console.error('Failed to create loan reason:', e);
    res.status(500).json({ error: 'Failed to create loan reason' });
  }
});

// Admin/Staff with permission: Update a reason (by id)
router.put('/:id', authenticate, restrictTo('LoanReason.Edit', 'ManageConfig'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid id' });
  const { name, description, is_active } = req.body || {};
  try {
    const { rows } = await pool.query(
      `UPDATE loan_reasons
       SET
         name = COALESCE($1, name),
         description = COALESCE($2, description),
         is_active = COALESCE($3, is_active),
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING id, name, description, is_active`,
      [name, description, typeof is_active === 'boolean' ? is_active : null, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) {
    console.error('Failed to update loan reason:', e);
    res.status(500).json({ error: 'Failed to update loan reason' });
  }
});

// Admin/Staff with permission: Toggle active state
router.patch('/:id/toggle', authenticate, restrictTo('LoanReason.Toggle', 'ManageConfig'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid id' });
  try {
    const { rows } = await pool.query(
      `UPDATE loan_reasons
       SET is_active = NOT is_active, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id, name, description, is_active`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) {
    console.error('Failed to toggle loan reason:', e);
    res.status(500).json({ error: 'Failed to toggle loan reason' });
  }
});

module.exports = router;
