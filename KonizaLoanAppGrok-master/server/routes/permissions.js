const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');

// List all permission records (admin diagnostics)
router.get('/', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  try {
    const result = await pool.query('SELECT id, module_name, role_id, can_access FROM permissions ORDER BY module_name, role_id');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch all permissions' });
  }
});

// List distinct modules defined in permissions (admin only)
router.get('/modules', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  try {
    const result = await pool.query('SELECT DISTINCT module_name FROM permissions ORDER BY module_name');
    res.json(result.rows.map(r => r.module_name));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch permission modules' });
  }
});

// Get normalized permissions for a role: { module_name: boolean }
router.get('/role/:role_id', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { role_id } = req.params;
  try {
    // Ensure role exists
    const r = await pool.query('SELECT 1 FROM roles WHERE id = $1', [role_id]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Role not found' });

    const modulesRes = await pool.query('SELECT DISTINCT module_name FROM permissions');
    const modules = modulesRes.rows.map(r => r.module_name);
    const permsRes = await pool.query('SELECT module_name, can_access FROM permissions WHERE role_id = $1', [role_id]);
    const map = Object.fromEntries(modules.map(m => [m, false]));
    permsRes.rows.forEach(row => { map[row.module_name] = row.can_access; });
    res.json(map);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch role permissions' });
  }
});

// Idempotent update of a role's permissions. Body: { permissions: { [module_name]: boolean } }
router.put('/role/:role_id', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { role_id } = req.params;
  const { permissions } = req.body || {};
  if (!permissions || typeof permissions !== 'object') {
    return res.status(400).json({ error: 'permissions object is required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Validate role exists
    const r = await client.query('SELECT 1 FROM roles WHERE id = $1', [role_id]);
    if (r.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Role not found' });
    }

    // Ensure all modules exist in global registry (permissions table as registry)
    const existingModulesRes = await client.query('SELECT DISTINCT module_name FROM permissions');
    const existingModules = new Set(existingModulesRes.rows.map(r => r.module_name));
    const toSeed = [];
    for (const mod of Object.keys(permissions)) {
      if (!existingModules.has(mod)) toSeed.push(mod);
    }
    if (toSeed.length > 0) {
      const rolesRes = await client.query('SELECT id FROM roles');
      for (const rr of rolesRes.rows) {
        for (const mod of toSeed) {
          await client.query('INSERT INTO permissions (module_name, role_id, can_access) VALUES ($1, $2, $3)', [mod, rr.id, false]);
        }
      }
    }

    // Upsert per module for this role using unique index (role_id, module_name)
    for (const [mod, can] of Object.entries(permissions)) {
      await client.query(
        `INSERT INTO permissions (module_name, role_id, can_access)
         VALUES ($1, $2, $3)
         ON CONFLICT (role_id, module_name)
         DO UPDATE SET can_access = EXCLUDED.can_access`,
        [mod, role_id, !!can]
      );
    }
    await client.query('COMMIT');
    // Audit trail (best-effort; do not block response if fails)
    try {
      await pool.query(
        'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.user?.id || null, 'Update Permissions', 'role', role_id, JSON.stringify({ permissions })]
      );
    } catch (e) {
      console.warn('Audit logging failed for permissions update', e?.message || e);
    }
    res.json({ message: 'Permissions updated' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Failed updating role permissions:', error);
    res.status(500).json({ error: 'Failed to update permissions' });
  } finally {
    client.release();
  }
});

// Backward-compatible bulk assign endpoint
router.post('/assign', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { role_id, permissions } = req.body; // permissions: [{module_name, can_access}]
  if (!role_id || !Array.isArray(permissions)) return res.status(400).json({ error: 'role_id and permissions[] are required' });
  const normalized = Object.fromEntries(permissions.map(p => [p.module_name, !!p.can_access]));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query('SELECT 1 FROM roles WHERE id = $1', [role_id]);
    if (r.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Role not found' });
    }

    const existingModulesRes = await client.query('SELECT DISTINCT module_name FROM permissions');
    const existingModules = new Set(existingModulesRes.rows.map(r => r.module_name));
    const toSeed = [];
    for (const mod of Object.keys(normalized)) {
      if (!existingModules.has(mod)) toSeed.push(mod);
    }
    if (toSeed.length > 0) {
      const rolesRes = await client.query('SELECT id FROM roles');
      for (const rr of rolesRes.rows) {
        for (const mod of toSeed) {
          await client.query('INSERT INTO permissions (module_name, role_id, can_access) VALUES ($1, $2, $3)', [mod, rr.id, false]);
        }
      }
    }

    for (const [mod, can] of Object.entries(normalized)) {
      await client.query(
        `INSERT INTO permissions (module_name, role_id, can_access)
         VALUES ($1, $2, $3)
         ON CONFLICT (role_id, module_name)
         DO UPDATE SET can_access = EXCLUDED.can_access`,
        [mod, role_id, !!can]
      );
    }
    await client.query('COMMIT');
    // Audit trail (best-effort)
    try {
      await pool.query(
        'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.user?.id || null, 'Assign Permissions (legacy)', 'role', role_id, JSON.stringify({ permissions: normalized })]
      );
    } catch (e) {
      console.warn('Audit logging failed for legacy assign', e?.message || e);
    }
    res.json({ message: 'Permissions updated' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Failed updating role permissions (assign):', error);
    res.status(500).json({ error: 'Failed to update permissions' });
  } finally {
    client.release();
  }
});

// Create a new permission module and seed it for all existing roles (default can_access = false)
router.post('/create', authenticate, restrictTo('ManageConfig'), async (req, res) => {
  const { module_name } = req.body;
  if (!module_name || !String(module_name).trim()) return res.status(400).json({ error: 'module_name is required' });
  const name = String(module_name).trim();

  try {
    // If module already present anywhere, just acknowledge
    const existing = await pool.query('SELECT 1 FROM permissions WHERE module_name = $1 LIMIT 1', [name]);
    if (existing.rows.length > 0) {
      return res.status(200).json({ message: 'Permission module already exists' });
    }

    // Seed for every role
    const rolesRes = await pool.query('SELECT id FROM roles');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const r of rolesRes.rows) {
        await client.query('INSERT INTO permissions (module_name, role_id, can_access) VALUES ($1, $2, $3)', [name, r.id, false]);
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    res.status(201).json({ message: 'Permission module created' });
  } catch (error) {
    console.error('Error creating permission module', error);
    res.status(500).json({ error: 'Failed to create permission module' });
  }
});

module.exports = router;