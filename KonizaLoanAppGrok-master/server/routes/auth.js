const express = require('express');
const router = express.Router();
const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const auditTrail = require('../middleware/audit');
// Load .env only when NOT on Railway to prevent local credentials from being used in production
(() => {
  const isOnRailway = !!(process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY);
  if (!isOnRailway) {
    try { 
      require('dotenv').config(); 
    } catch (e) { 
      /* ignore if not available */ 
    }
  }
})();
// helper to log 2FA code with timestamp similar to nodemailer debug lines
function log2FA(message) {
  try {
    const ts = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${ts.getFullYear()}-${pad(ts.getMonth() + 1)}-${pad(ts.getDate())} ${pad(ts.getHours())}:${pad(ts.getMinutes())}:${pad(ts.getSeconds())}`;
    console.log(`[${stamp}] INFO  [2FA] ${message}`);
  } catch {
    console.log(`[2FA] ${message}`);
  }
}

// Determine if we should log 2FA codes to console.
// Default: enabled in non-production for easier support. Override with LOG_2FA env.
const LOG_2FA = (() => {
  const val = process.env.LOG_2FA;
  if (typeof val === 'string') {
    return val.toLowerCase() === 'true';
  }
  const env = (process.env.NODE_ENV || '').toLowerCase();
  return env !== 'production';
})();
// Ensure 2FA columns exist on users table (2FA code + expiry)
let ensuredTwoFACols = false;
async function ensureTwoFACols() {
  if (ensuredTwoFACols) return;
  try {
    await db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS twofa_code_hash TEXT");
    await db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS twofa_expires TIMESTAMP");
  } catch (e) {
    console.warn('Could not ensure 2FA columns:', e.message);
  }
  ensuredTwoFACols = true;
}


// Login route (phase 1: password check and send 2FA)
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    await ensureTwoFACols();
    if (LOG_2FA) {
      log2FA(`Login attempt for ${email}`);
    }
    // Fetch user from database
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      if (LOG_2FA) {
        log2FA(`Invalid credentials for ${email} (user not found)`);
      }
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];

    // Check if user is active
    if (!user.is_active) {
      if (LOG_2FA) {
        log2FA(`Login blocked for ${email} (account disabled)`);
      }
      return res.status(403).json({ error: 'Account disabled. Please contact your administrator.' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      if (LOG_2FA) {
        log2FA(`Invalid credentials for ${email} (password mismatch)`);
      }
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // 2FA: generate 6-digit code, store hash+expiry, email to user
    const code = ('' + Math.floor(100000 + Math.random() * 900000));
    // Optionally log 2FA code to backend console for debugging
    if (LOG_2FA) {
      log2FA(`Login code for ${user.email}: ${code}`);
    }
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await db.query('UPDATE users SET twofa_code_hash = $1, twofa_expires = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3', [codeHash, expires, user.id]);

    // Send email
    try {
      const { twoFATemplate } = require('../utils/emailTemplates');
      const { sendMail } = require('../utils/mailer');
  const content = await twoFATemplate({ name: user.email.split('@')[0], email: user.email, code });
      await sendMail({ to: user.email, subject: content.subject, html: content.html, text: content.text });
    } catch (mailErr) {
      console.error('Failed to send 2FA email:', mailErr?.message || mailErr);
    }

    // Audit phase-1 login
    try {
      await db.query('INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [user.id, '2FA Code Sent', 'User', user.id, JSON.stringify({ ip: req.ip, email })]);
    } catch (auditErr) { /* noop */ }

    // Tell client to continue with 2FA verify
    res.json({
      twofaRequired: true,
      email: user.email
    });
  } catch (error) {
    console.error('Login error:', error);
    if (error.code === '22P02') {
      return res.status(500).json({ error: 'Internal server error: Invalid role data' });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Verify 2FA (phase 2): returns JWT on success
router.post('/verify-2fa', async (req, res) => {
  const { email, code } = req.body || {};
  if (!email || !code) return res.status(400).json({ error: 'Email and code are required' });
  try {
    await ensureTwoFACols();
    const userRes = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userRes.rows.length === 0) return res.status(400).json({ error: 'Invalid code' });
    const user = userRes.rows[0];
    // Block inactive accounts even if they somehow have a code
    if (!user.is_active) {
      return res.status(403).json({ error: 'Account disabled. Please contact your administrator.' });
    }
    if (!user.twofa_code_hash || !user.twofa_expires) return res.status(400).json({ error: 'No pending verification' });
    if (new Date(user.twofa_expires) < new Date()) return res.status(400).json({ error: 'Code expired' });
    const hash = crypto.createHash('sha256').update(String(code)).digest('hex');
    if (hash !== user.twofa_code_hash) return res.status(400).json({ error: 'Invalid code' });

    // Clear 2FA fields
    await db.query('UPDATE users SET twofa_code_hash = NULL, twofa_expires = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [user.id]);

    // Fetch permissions for the user's role
    const permissionsResult = await db.query(
      'SELECT module_name FROM permissions WHERE role_id = $1 AND can_access = true',
      [user.role_id]
    );
    const permissions = permissionsResult.rows.map(p => p.module_name);

    const token = jwt.sign(
      { id: user.id, roleId: user.role_id, permissions },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Audit successful login
    try {
      await db.query('INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [user.id, 'User Login', 'User', user.id, JSON.stringify({ ip: req.ip, email })]);
    } catch {}

    res.json({
      token,
      id: user.id,
      roleId: user.role_id,
      mustChangePassword: user.must_change_password,
      email: user.email,
      permissions
    });
  } catch (err) {
    console.error('Verify 2FA error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Resend 2FA code
router.post('/resend-2fa', async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'Email is required' });
  try {
    await ensureTwoFACols();
    if (LOG_2FA) {
      log2FA(`Resend 2FA requested for ${email}`);
    }
    const userRes = await db.query('SELECT id, email, is_active FROM users WHERE email = $1', [email]);
    if (userRes.rows.length === 0) return res.status(200).json({ message: 'If the email exists, a new code has been sent.' });
    const user = userRes.rows[0];
    // Do not send 2FA to inactive accounts; respond generically
    if (!user.is_active) {
      return res.status(200).json({ message: 'If the email exists, a new code has been sent.' });
    }
    const code = ('' + Math.floor(100000 + Math.random() * 900000));
    if (LOG_2FA) {
      log2FA(`Resent code for ${user.email}: ${code}`);
    }
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const expires = new Date(Date.now() + 10 * 60 * 1000);
    await db.query('UPDATE users SET twofa_code_hash = $1, twofa_expires = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3', [codeHash, expires, user.id]);

    try {
      const { twoFATemplate } = require('../utils/emailTemplates');
      const { sendMail } = require('../utils/mailer');
      const content = await twoFATemplate({ name: user.email.split('@')[0], email: user.email, code });
      await sendMail({ to: user.email, subject: content.subject, html: content.html, text: content.text });
    } catch (mailErr) { console.error('Failed to send 2FA email:', mailErr?.message || mailErr); }
    try {
      await db.query('INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [user.id, '2FA Code Resent', 'User', user.id, JSON.stringify({ ip: req.ip, email })]);
    } catch {}
    return res.json({ message: 'If the email exists, a new code has been sent.' });
  } catch (err) {
    console.error('Resend 2FA error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Get current user info (for AuthContext)
router.get('/me', require('../middleware/auth').authenticate, async (req, res) => {
  try {
    // Get basic user info
    const userResult = await db.query(
      'SELECT id, email, role_id, must_change_password FROM users WHERE id = $1',
      [req.user.id]
    );
    if (userResult.rows.length === 0) return res.status(404).json({ error: 'User not found' });

    // Get client personal info
    const personalResult = await db.query(
      'SELECT * FROM client_personal_info WHERE user_id = $1',
      [req.user.id]
    );
    const personal_info = personalResult.rows[0] || {};

    // Get occupation info
    let occupation_info = {};
    if (personal_info.id) {
      const occResult = await db.query(
        'SELECT * FROM client_occupation_info WHERE client_id = $1 AND is_active = true',
        [personal_info.id]
      );
      occupation_info = occResult.rows[0] || {};
    }

    // Get bank info
    let bank_info = {};
    if (personal_info.id) {
      const bankResult = await db.query(
        'SELECT * FROM client_bank_info WHERE client_id = $1 AND is_active = true',
        [personal_info.id]
      );
      bank_info = bankResult.rows[0] || {};
    }

    res.json({
      id: userResult.rows[0].id,
      email: userResult.rows[0].email,
      roleId: userResult.rows[0].role_id,
      mustChangePassword: userResult.rows[0].must_change_password,
      permissions: req.user.permissions,
      personal_info,
      occupation_info,
      bank_info
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Additional routes injected below for password reset flows

// Lightweight guard to ensure reset columns exist on users table
let ensuredResetCols = false;
async function ensureResetColumns() {
  if (ensuredResetCols) return;
  try {
    await db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_token TEXT");
    await db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMP");
  } catch (e) {
    console.warn('Could not ensure reset columns:', e.message);
  }
  ensuredResetCols = true;
}

// Request password reset: generates a token, stores hashed token and expiry, emails user a reset link
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Email is required' });
  }
  try {
    await ensureResetColumns();
    // Fetch user
  const result = await db.query('SELECT id, email, is_active FROM users WHERE email = $1', [email]);
    // Always respond 200 to avoid email enumeration; only proceed if user exists and is active
    if (result.rows.length > 0 && result.rows[0].is_active) {
      const user = result.rows[0];
      // Generate token and store hashed
      const token = crypto.randomBytes(32).toString('hex');
      const hashed = crypto.createHash('sha256').update(token).digest('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await db.query(
        'UPDATE users SET password_reset_token = $1, password_reset_expires = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
        [hashed, expiresAt, user.id]
      );

      // Build reset link pointing to client app (frontend) if provided
      const clientBase = process.env.CLIENT_URL || process.env.FRONTEND_URL || 'http://localhost:3000';
      const resetLink = `${clientBase}/reset-password?token=${token}&email=${encodeURIComponent(email)}`;

      // Send email using existing template
      try {
        const { accountNotificationTemplate } = require('../utils/emailTemplates');
        const { sendMail } = require('../utils/mailer');
  const displayName = email.split('@')[0];
        const emailContent = await accountNotificationTemplate({
          name: displayName,
          email: email,
          action: 'password_reset',
          resetLink
        });
        await sendMail({ to: email, subject: emailContent.subject, html: emailContent.html, text: emailContent.text });
      } catch (mailErr) {
        console.error('Failed to send password reset email:', mailErr?.message || mailErr);
      }

      // Audit trail (best-effort)
      try {
        await db.query('INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [
          user.id, 'Password Reset Requested', 'User', user.id, JSON.stringify({ email })
        ]);
      } catch (e) { /* ignore audit failures */ }
    }

    return res.json({ message: 'If an account with that email exists, a reset link has been sent.' });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ error: 'Failed to process request' });
  }
});

// Reset password: verifies token and updates user password
router.post('/reset-password', async (req, res) => {
  const { email, token, newPassword } = req.body || {};
  if (!email || !token || !newPassword) {
    return res.status(400).json({ error: 'Email, token, and new password are required' });
  }
  try {
    await ensureResetColumns();
    // Apply same complexity rules as change-password
    const rules = [
      { test: (p) => typeof p === 'string' && p.length >= 8, msg: 'Password must be at least 8 characters long' },
      { test: (p) => /[A-Z]/.test(p), msg: 'Password must include at least one uppercase letter' },
      { test: (p) => /[a-z]/.test(p), msg: 'Password must include at least one lowercase letter' },
      { test: (p) => /[0-9]/.test(p), msg: 'Password must include at least one number' },
      { test: (p) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(p), msg: 'Password must include at least one special character' },
    ];
    for (const r of rules) { if (!r.test(newPassword)) return res.status(400).json({ error: r.msg }); }

    // Verify user, token and expiry
    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    const now = new Date();
    const userRes = await db.query(
      'SELECT id, password, is_active FROM users WHERE email = $1 AND password_reset_token = $2 AND password_reset_expires IS NOT NULL AND password_reset_expires > $3',
      [email, hashed, now]
    );
    if (userRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }
    if (!userRes.rows[0].is_active) {
      return res.status(403).json({ error: 'Account disabled. Please contact your administrator.' });
    }
    const userId = userRes.rows[0].id;

    // Ensure the new password differs from current
    const currentHash = userRes.rows[0].password;
    const isSame = await bcrypt.compare(newPassword, currentHash);
    if (isSame) {
      return res.status(400).json({ error: 'New password must be different from your current password' });
    }

    // Update password and clear reset fields
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.query(
      `UPDATE users 
       SET password = $1, must_change_password = FALSE, password_reset_token = NULL, password_reset_expires = NULL, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $2`,
      [hashedPassword, userId]
    );

    // Send confirmation email (non-blocking)
    try {
      const { accountNotificationTemplate } = require('../utils/emailTemplates');
      const { sendMail } = require('../utils/mailer');
      const content = await accountNotificationTemplate({ name: email.split('@')[0], email, action: 'password_changed' });
      sendMail({ to: email, subject: content.subject, html: content.html, text: content.text })
        .catch(e => console.error('Failed to send password changed email:', e?.message || e));
    } catch (e) { /* ignore */ }

    // Audit trail
    try {
      await db.query('INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [
        userId, 'Password Reset Completed', 'User', userId, JSON.stringify({ email })
      ]);
    } catch (e) { /* ignore audit failures */ }

    return res.json({ message: 'Password has been reset successfully' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Failed to reset password' });
  }
});

module.exports = router;