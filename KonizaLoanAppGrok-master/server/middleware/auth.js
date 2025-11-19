const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Simple cached check for company configuration completeness
let _companyCfgCache = { ok: false, checkedAt: 0 };
const COMPANY_CFG_TTL_MS = 60 * 1000; // 1 minute cache

async function isCompanyConfigComplete() {
  const now = Date.now();
  if (_companyCfgCache && now - _companyCfgCache.checkedAt < COMPANY_CFG_TTL_MS) {
    return _companyCfgCache.ok;
  }
  try {
    const { rows } = await pool.query(
      `SELECT company_name, address, email, phone_number, bank_name, branch_code, account_number, account_type
       FROM company_config
       ORDER BY updated_at DESC NULLS LAST, id DESC
       LIMIT 1`
    );
    const cfg = rows[0] || {};
    const ok = [
      cfg.company_name,
      cfg.address,
      cfg.email,
      cfg.phone_number,
      cfg.bank_name,
      cfg.branch_code,
      cfg.account_number,
      cfg.account_type
    ].every(v => typeof v === 'string' && v.trim().length > 0);
    _companyCfgCache = { ok, checkedAt: now };
    return ok;
  } catch (e) {
    // If DB fails, consider it incomplete to be safe
    _companyCfgCache = { ok: false, checkedAt: now };
    return false;
  }
}

const authenticate = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;

    // Recheck active status in DB to handle deactivation after token issuance
    try {
      const r = await pool.query('SELECT is_active FROM users WHERE id = $1', [decoded.id]);
      if (r.rows.length === 0 || r.rows[0].is_active === false) {
        return res.status(403).json({ error: 'Account disabled. Please contact your administrator.' });
      }
    } catch (e) {
      // If DB fails, fall back to allowing but log; prefer fail-closed in strict environments
      // console.warn('Active check failed:', e?.message || e);
    }
    if (!decoded.permissions || !Array.isArray(decoded.permissions) || decoded.permissions.length === 0) {
      const permissions = await pool.query(
        'SELECT module_name FROM permissions WHERE role_id = $1 AND can_access = true',
        [decoded.roleId]
      );
      req.user.permissions = permissions.rows.map(p => p.module_name);
    }

    // Enforce company configuration for admins (those who can ManageConfig)
    // Exempt company-config endpoints and auth endpoints so setup can be completed and login works
    try {
      const url = (req.originalUrl || req.url || '').toLowerCase();
      const isCompanyCfgRoute = url.startsWith('/api/company-config');
      const isAuthRoute = url.startsWith('/api/auth');
      const isLogoRoute = url.startsWith('/api/company-config/logo');
      const isTestOverdue = url.startsWith('/api/test-overdue-loans');
      const adminLike = Array.isArray(req.user.permissions) && req.user.permissions.includes('ManageConfig');
      if (adminLike && !isCompanyCfgRoute && !isAuthRoute && !isLogoRoute && !isTestOverdue) {
        const ready = await isCompanyConfigComplete();
        if (!ready) {
          return res.status(428).json({
            error: 'Company setup required',
            reason: 'Company configuration is incomplete. Please complete setup before using other modules.',
            redirect: '/company-config'
          });
        }
      }
    } catch (_) {
      // On any error, fail closed for admins
      return res.status(428).json({ error: 'Company setup required' });
    }
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
};

const restrictTo = (...modules) => (req, res, next) => {
  if (!req.user || !Array.isArray(req.user.permissions) || !req.user.permissions.some(p => modules.includes(p))) {
    return res.status(403).json({ error: 'Access denied' });
  }
  next();
};

module.exports = { authenticate, restrictTo };