const pool = require('../config/db');

// Central audit middleware helper. Routes should set `req.audit = { userId, action, entityType, entityId, details }`
// and then call await auditTrail(req, res, () => {}); or use it in the middleware chain.
const auditTrail = async (req, res, next) => {
  try {
    const { userId, action, entityType, entityId, details } = req.audit || {};
    if (userId && action) {
      // Ensure details is stored as JSON string for jsonb column
      const detailsValue = details && typeof details === 'object' ? JSON.stringify(details) : details || null;
      await pool.query(
        'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
        [userId, action, entityType || null, entityId || null, detailsValue]
      );
    }
  } catch (err) {
    // Audit failures should not block main request flow; log and continue
    console.error('Audit middleware failed:', err?.message || err);
  }
  if (typeof next === 'function') next();
};

module.exports = auditTrail;