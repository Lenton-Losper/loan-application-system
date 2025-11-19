const express = require('express');
const router = express.Router();
const pool = require('../config/db'); // Changed from '../config/database' to '../config/db'
const { authenticate, restrictTo } = require('../middleware/auth');

// Get all roles
router.get('/', authenticate, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM roles ORDER BY name');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// Get a single role by ID
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM roles WHERE id = $1', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching role:', error);
    res.status(500).json({ error: 'Failed to fetch role' });
  }
});

// Create a new role
router.post('/', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  try {
    const { name, description, is_active } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Role name is required' });

    // Prevent duplicates
    const exists = await pool.query('SELECT id FROM roles WHERE lower(name) = lower($1)', [name.trim()]);
    if (exists.rows.length > 0) return res.status(400).json({ error: 'Role name already exists' });

    const result = await pool.query(
      'INSERT INTO roles (name, description, is_active, created_at) VALUES ($1, $2, $3, NOW()) RETURNING *',
      [name.trim(), description || null, is_active === false ? false : true]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating role:', error);
    res.status(500).json({ error: 'Failed to create role' });
  }
});

// Update an existing role
router.put('/:id', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, is_active } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Role name is required' });

    // Check for duplicate name on other roles
    const dup = await pool.query('SELECT id FROM roles WHERE lower(name) = lower($1) AND id != $2', [name.trim(), id]);
    if (dup.rows.length > 0) return res.status(400).json({ error: 'Role name already exists' });

    const result = await pool.query(
      'UPDATE roles SET name=$1, description=$2, is_active=$3, updated_at=NOW() WHERE id=$4 RETURNING *',
      [name.trim(), description || null, is_active === false ? false : true, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating role:', error);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// Enable role
router.put('/:id/enable', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('UPDATE roles SET is_active = true, updated_at = NOW() WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    res.json({ message: 'Role enabled', role: result.rows[0] });
  } catch (error) {
    console.error('Error enabling role:', error);
    res.status(500).json({ error: 'Failed to enable role' });
  }
});

// Disable role
router.put('/:id/disable', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('UPDATE roles SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    res.json({ message: 'Role disabled', role: result.rows[0] });
  } catch (error) {
    console.error('Error disabling role:', error);
    res.status(500).json({ error: 'Failed to disable role' });
  }
});

module.exports = router;