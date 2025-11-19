const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');

router.get('/', authenticate, restrictTo('ManageUsers'), async (req, res) => {
  const totalLoans = await pool.query('SELECT COUNT(*) FROM loans');
  const overdueInvoices = await pool.query('SELECT COUNT(*) FROM invoices WHERE status = $1', ['Overdue']);
  res.json({
    totalLoans: parseInt(totalLoans.rows[0].count),
    overdueInvoices: parseInt(overdueInvoices.rows[0].count),
  });
});

module.exports = router;