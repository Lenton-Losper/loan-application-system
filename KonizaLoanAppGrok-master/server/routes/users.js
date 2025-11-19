const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');
const auditTrail = require('../middleware/audit');
const bcrypt = require('bcryptjs'); // Add this line to import bcrypt

router.get('/api/users', authenticate, restrictTo('ManageUsers'), async (req, res) => {
  try {
    const users = await pool.query(
      `SELECT u.id, u.email, u.is_active, r.name AS role_name, u.role_id 
       FROM users u 
       LEFT JOIN roles r ON u.role_id = r.id`
    );
    res.json(users.rows);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Internal server errors' });
  }
});

router.post('/api/register', authenticate, restrictTo('ManageUsers'), async (req, res) => {
  const { email, roleId, isActive, firstName, lastName } = req.body;
  try {
    // Generate a secure temporary password
    const password = Math.random().toString(36).slice(-8) + Math.random().toString(36).slice(-4).toUpperCase() + "!1";
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Get the role name for better context in emails
    const roleQuery = await pool.query('SELECT name FROM roles WHERE id = $1', [roleId]);
    const roleName = roleQuery.rows.length > 0 ? roleQuery.rows[0].name : 'User';
    
    // Create the user account (use only existing columns)
    const result = await pool.query(
      `INSERT INTO users (
        email, password, role_id, is_active, must_change_password
      ) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [email, hashedPassword, roleId, isActive, true]
    );
    
    // Log the audit trail
    req.audit = { 
      userId: req.user.id, 
      action: 'User Registered', 
      entityType: 'User', 
      entityId: result.rows[0].id, 
      details: { email, role: roleName } 
    };
    
  // Send welcome email with login credentials
    const { accountNotificationTemplate } = require('../utils/emailTemplates');
    const { sendMail } = require('../utils/mailer');
  const { getCompanyDetails } = require('../utils/logoHelper');
    
    // Prepare a nice display name
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || email.split('@')[0];
    
    // Generate beautiful welcome email with login details
    const company = await getCompanyDetails();
    const emailContent = await accountNotificationTemplate({
      name: displayName,
      email: email,
      action: 'account_created',
      password: password,
      additionalInfo: `You have been registered as a ${roleName} at ${company.company_name}. Use your email address as your login credential.`
    });
    
    // Send the email asynchronously (don't wait for it to complete)
    sendMail({
      to: email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text
    }).catch(err => console.error('Failed to send welcome email:', err));
    
    // Return success response
    auditTrail(req, res, () => res.status(201).json({ 
      message: 'User registered successfully', 
      userId: result.rows[0].id,
      emailSent: true
    }));
  } catch (error) {
    console.error('Registration error:', error);
    if (error.code === '23505') { // Unique constraint violation (e.g., duplicate email)
      return res.status(400).json({ error: 'Email already exists' });
    } else if (error.code === '23503') { // Foreign key violation (e.g., invalid roleId)
      return res.status(400).json({ error: 'Invalid role ID' });
    }
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.put('/api/users/:id', authenticate, restrictTo('ManageUsers'), async (req, res) => {
  const { id } = req.params;
  const { email, roleId, isActive } = req.body;
  try {
    await pool.query(
      'UPDATE users SET email = $1, role_id = $2, is_active = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4',
      [email, roleId, isActive, id]
    );
    req.audit = { userId: req.user.id, action: 'User Updated', entityType: 'User', entityId: id, details: { email } };
    auditTrail(req, res, () => res.json({ message: 'User updated' }));
  } catch (error) {
    res.status(500).json({ error: 'Update failed' });
  }
});

router.put('/api/users/:id/activate', authenticate, restrictTo('ManageUsers'), async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('UPDATE users SET is_active = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [id]);
    req.audit = { userId: req.user.id, action: 'User Activated', entityType: 'User', entityId: id, details: {} };
    auditTrail(req, res, () => res.json({ message: 'User activated' }));
  } catch (error) {
    res.status(500).json({ error: 'Activation failed' });
  }
});

router.put('/api/users/:id/deactivate', authenticate, restrictTo('ManageUsers'), async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('UPDATE users SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [id]);
    req.audit = { userId: req.user.id, action: 'User Deactivated', entityType: 'User', entityId: id, details: {} };
    auditTrail(req, res, () => res.json({ message: 'User deactivated' }));
  } catch (error) {
    res.status(500).json({ error: 'Deactivation failed' });
  }
});

module.exports = router;

// Change password for the logged-in user
router.post('/api/change-password', authenticate, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'New password is required' });
    }

    // Server-side complexity validation (mirrors frontend)
    const rules = [
      { test: (p) => p.length >= 8, msg: 'Password must be at least 8 characters long' },
      { test: (p) => /[A-Z]/.test(p), msg: 'Password must include at least one uppercase letter' },
      { test: (p) => /[a-z]/.test(p), msg: 'Password must include at least one lowercase letter' },
      { test: (p) => /[0-9]/.test(p), msg: 'Password must include at least one number' },
      { test: (p) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(p), msg: 'Password must include at least one special character' },
    ];
    for (const r of rules) {
      if (!r.test(newPassword)) {
        return res.status(400).json({ error: r.msg });
      }
    }

    // Fetch current hash and must_change_password flag
    const currentRes = await pool.query('SELECT password, must_change_password FROM users WHERE id = $1', [req.user.id]);
    if (currentRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const { password: currentHash, must_change_password } = currentRes.rows[0];

    // If this is a first-time change (or always if desired), ensure new password differs from current
    const isSame = await bcrypt.compare(newPassword, currentHash);
    if (isSame && must_change_password) {
      return res.status(400).json({ error: 'New password must be different from your current password' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.query(
      'UPDATE users SET password = $1, must_change_password = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [hashed, req.user.id]
    );

    // Audit trail entry
    req.audit = { userId: req.user.id, action: 'Password Changed', entityType: 'User', entityId: req.user.id, details: { selfService: true } };
    auditTrail(req, res, () => res.json({ message: 'Password updated successfully' }));
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to update password' });
  }
});