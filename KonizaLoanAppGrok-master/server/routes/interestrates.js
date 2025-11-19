const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');

// Get all interest rates
router.get('/', authenticate, async (req, res) => {
  const result = await pool.query('SELECT * FROM interest_rates ORDER BY rate ASC');
  res.json(result.rows);
});

// Create interest rate
router.post('/', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { rate, description, is_active } = req.body;
  const result = await pool.query(
    'INSERT INTO interest_rates (rate, description, is_active) VALUES ($1, $2, $3) RETURNING *',
    [rate, description, is_active ?? true]
  );
  res.json(result.rows[0]);
});

// Update interest rate
router.put('/:id', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { rate, description, is_active } = req.body;
  const { id } = req.params;
  const result = await pool.query(
    'UPDATE interest_rates SET rate=$1, description=$2, is_active=$3, updated_at=NOW() WHERE id=$4 RETURNING *',
    [rate, description, is_active, id]
  );
  res.json(result.rows[0]);
});

// Disable interest rate (instead of delete)
router.put('/:id/disable', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { id } = req.params;
  const result = await pool.query(
    'UPDATE interest_rates SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING *',
    [id]
  );
  res.json(result.rows[0]);
});

// Enable interest rate
router.put('/:id/enable', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { id } = req.params;
  const result = await pool.query(
    'UPDATE interest_rates SET is_active = true, updated_at = NOW() WHERE id = $1 RETURNING *',
    [id]
  );
  res.json(result.rows[0]);
});

module.exports = router;
