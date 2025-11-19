const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');

// Get all loan ranges
router.get('/', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const result = await pool.query('SELECT * FROM loan_ranges ORDER BY min_amount ASC');
  res.json(result.rows);
});

// Create loan range
router.post('/', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { min_amount, max_amount, min_payment_period, max_payment_period, description, is_active } = req.body;
  const result = await pool.query(
    'INSERT INTO loan_ranges (min_amount, max_amount, min_payment_period, max_payment_period, description, is_active) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [min_amount, max_amount, min_payment_period, max_payment_period, description, is_active ?? true]
  );
  res.json(result.rows[0]);
});

// Update loan range
router.put('/:id', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { min_amount, max_amount, min_payment_period, max_payment_period, description, is_active } = req.body;
  const { id } = req.params;
  const result = await pool.query(
    'UPDATE loan_ranges SET min_amount=$1, max_amount=$2, min_payment_period=$3, max_payment_period=$4, description=$5, is_active=$6, updated_at=NOW() WHERE id=$7 RETURNING *',
    [min_amount, max_amount, min_payment_period, max_payment_period, description, is_active, id]
  );
  res.json(result.rows[0]);
});

// Disable loan range
router.put('/:id/disable', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { id } = req.params;
  const result = await pool.query(
    'UPDATE loan_ranges SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING *',
    [id]
  );
  res.json(result.rows[0]);
});

// Enable loan range
router.put('/:id/enable', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { id } = req.params;
  const result = await pool.query(
    'UPDATE loan_ranges SET is_active = true, updated_at = NOW() WHERE id = $1 RETURNING *',
    [id]
  );
  res.json(result.rows[0]);
});

module.exports = router;