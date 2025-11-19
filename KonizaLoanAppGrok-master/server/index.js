const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cron = require('node-cron');
const pool = require('./config/db');
const { authenticate, restrictTo } = require('./middleware/auth');
const auditTrail = require('./middleware/audit');
// Load .env only when NOT on Railway to prevent local credentials from being used in production
(() => {
  const isOnRailway = !!(process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY);
  if (!isOnRailway) {
    try { 
      require('dotenv').config(); 
      console.log('[ENV] Loaded local .env file for development');
    } catch (e) { 
      console.log('[ENV] No .env file found or failed to load');
    }
  } else {
    console.log('[ENV] Railway environment detected - using Railway service variables');
  }
})();

const app = express();
// Security headers
app.use(helmet({
  contentSecurityPolicy: false, // disable default CSP to avoid breaking SPA; consider enabling with proper directives
}));

// CORS: allow configured frontend origin or default to permissive in dev
const allowedOrigin = process.env.FRONTEND_ORIGIN || process.env.CLIENT_ORIGIN || '*';
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (allowedOrigin === '*' || origin === allowedOrigin) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); // Serve static files from uploads directory
app.use('/public', express.static(path.join(__dirname, 'public'))); // Serve static files from public directory

// Multer for file uploads
const storage = multer.diskStorage({
  destination: './uploads/',
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});
const upload = multer({ storage });

// One-time DB connection info log (gated by DB_DEBUG/LOG_DB_DEBUG)
const _dbDebug = String(process.env.DB_DEBUG || process.env.LOG_DB_DEBUG || '').toLowerCase() === 'true';
async function logDbConnectionOnce() {
  if (!_dbDebug) return;
  try {
    const source = process.env.RAILWAY_DATABASE_URL ? 'RAILWAY_DATABASE_URL' : (process.env.DATABASE_URL ? 'DATABASE_URL' : 'discrete-env-vars');
    const res = await pool.query(
      `SELECT current_database() AS db,
              current_user AS usr,
              inet_server_addr()::text AS host,
              inet_server_port() AS port`
    );
    const row = res.rows && res.rows[0] ? res.rows[0] : {};
    console.log('[DB DEBUG] Active connection (source=' + source + ') -> host=' + (row.host || '?') + ' db=' + (row.db || '?') + ' user=' + (row.usr || '?') + ' port=' + (row.port || '?'));
  } catch (e) {
    console.log('[DB DEBUG] Failed to query active DB connection info:', e?.message || e);
  }
}
// moved to after app.listen to ensure log appears after server up

// Email transporter is configured in utils/mailer. Any verification/debug output is handled there.

// Cron job for overdue invoices
async function processOverdueLoans() {
  const systemDate = process.env.SYSTEM_DATE ? new Date(process.env.SYSTEM_DATE) : new Date();
  // Select all loans, not just 'Outstanding'
  // Only process loans that are not 'Paid Off' or 'Rejected'
  const loans = await pool.query("SELECT * FROM loans WHERE status NOT IN ('Paid Off', 'Rejected')");
  for (const loan of loans.rows) {
    // Parse due date from DB
    let parsedDueDate = loan.due_date ? new Date(loan.due_date) : null;
    let parsedStartDate = loan.start_date ? new Date(loan.start_date) : null;
    // Calculate expected due date from start_date + duration_months
    let expectedDueDate = parsedStartDate;
    if (expectedDueDate) expectedDueDate.setMonth(expectedDueDate.getMonth() + loan.duration_months);
    // Only process if not Paid Off or Rejected
    if (loan.status !== 'Paid Off' && loan.status !== 'Rejected') {
      // Use parsedDueDate from DB for comparison
      if (parsedDueDate && systemDate > parsedDueDate) {
        // Always set status to 'Outstanding' if overdue
        const clientConn = await pool.connect();
        try {
          await clientConn.query('BEGIN');
          await clientConn.query('UPDATE loans SET status = $1 WHERE id = $2', ['Outstanding', loan.id]);
          // Calculate overdue duration and apply a 1-month grace period before any penalties
          // Business rule: penalties start accruing only after one full month past due date
          const daysOverdue = Math.floor((systemDate - parsedDueDate) / (1000 * 60 * 60 * 24));
          const rawMonthsOverdue = Math.ceil(daysOverdue / 30);
          // Apply grace: subtract 1 month, clamp between 0 and 3 months
          const monthsOverdue = Math.min(3, Math.max(0, rawMonthsOverdue - 1));
          // Compute total paid and outstanding base (principal+interest minus total payments)
          let outstandingBase = 0;
          try {
            const rep = await pool.query('SELECT COALESCE(SUM(amount_paid),0) AS total_paid FROM loan_repayments WHERE loan_id = $1', [loan.id]);
            const totalPaid = Number(rep.rows[0]?.total_paid || 0);
            const base = Number(loan.principal_amount_plus_interest || 0) - totalPaid;
            outstandingBase = base > 0 ? base : 0;
          } catch (e) { outstandingBase = Number(loan.principal_amount_plus_interest || 0); }
          // Penalty interest (compounded): 5% per month for up to 3 months on outstanding amount, after grace
          // Formula: outstanding * ((1 + r)^n - 1), r = 0.05; if monthsOverdue === 0 then no penalty
          const compoundedPenalty = monthsOverdue > 0 ? (outstandingBase * (Math.pow(1.05, monthsOverdue) - 1)) : 0;
          const overdueInterest = Number((compoundedPenalty || 0).toFixed(2));

          // Upsert latest overdue invoice: update most recent invoice for this loan if exists, else insert
          const existingInv = await clientConn.query(
            `SELECT id FROM invoices
             WHERE loan_id = $1
             ORDER BY due_date DESC NULLS LAST, created_at DESC
             LIMIT 1`,
            [loan.id]
          );
          if (existingInv.rows.length > 0) {
            await clientConn.query(
              `UPDATE invoices
               SET amount_due = $1, overdue_interest = $2, due_date = $3, status = $4
               WHERE id = $5`,
              [loan.monthly_payment, overdueInterest, parsedDueDate, 'Overdue', existingInv.rows[0].id]
            );
          } else {
            await clientConn.query(
              'INSERT INTO invoices (loan_id, client_id, amount_due, overdue_interest, due_date, status) VALUES ($1, $2, $3, $4, $5, $6)',
              [loan.id, loan.client_id, loan.monthly_payment, overdueInterest, parsedDueDate, 'Overdue']
            );
          }
          await clientConn.query('COMMIT');
          // Send email only after penalty calculation
          // Fetch client contact details from client_personal_info (schema source of first_name/last_name/email)
          const client = await pool.query(
            'SELECT first_name, last_name, email FROM client_personal_info WHERE id = $1',
            [loan.client_id]
          );
          
          // Import mailer utility and email templates
          const { sendMail } = require('./utils/mailer');
          const { paymentReminderTemplate } = require('./utils/emailTemplates');
          
          // Generate a nice loan reference
          const loanReference = `KFS-${loan.id.toString().padStart(6, '0')}`;
          
          // Get client name (first and last if available)
          const clientName = [client.rows[0]?.first_name, client.rows[0]?.last_name]
            .filter(Boolean)
            .join(' ') || 'Valued Client';
          
          // Generate email using our beautiful template
          const emailContent = await paymentReminderTemplate({
            name: clientName,
            email: client.rows[0]?.email,
            loanId: loan.id,
            loanReference: loanReference,
            dueDate: parsedDueDate,
            amountDue: loan.monthly_payment,
            overdueInterest: overdueInterest,
            isOverdue: true // This is an overdue notice
          });
          
          // Send the email with dynamic subject and beautiful formatting
          await sendMail({
            to: client.rows[0]?.email,
            subject: emailContent.subject,
            html: emailContent.html,
            text: emailContent.text
          });
        } catch (err) {
          await clientConn.query('ROLLBACK');
          throw err;
        } finally {
          clientConn.release();
        }
      }
    }
  }
}

// Schedule cron job as before
cron.schedule('0 0 * * *', processOverdueLoans);

// Add test route to trigger overdue loan processing manually
app.post('/api/test-overdue-loans', async (req, res) => {
  try {
    await processOverdueLoans();
    res.status(200).json({ message: 'Overdue loan processing completed.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DB health check route
app.get('/api/health/db', async (req, res) => {
  try {
    const r = await pool.query('SELECT NOW() AS now');
    res.json({ ok: true, now: r.rows?.[0]?.now || null });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
});

// Mount route files
app.use('/', require('./routes/users'));
app.use('/api/clients', require('./routes/clients'));
app.use('/api/document', require('./routes/document'));
// Backward/forward-compatible alias: allow both /api/document and /api/documents
app.use('/api/documents', require('./routes/document'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/roles', require('./routes/roles')); // Mount the roles route
app.use('/api/auth', require('./routes/auth')); // Mount the auth route
app.use('/api/permissions', require('./routes/permissions'));
app.use('/api/interestrates', require('./routes/interestrates'));
app.use('/api/loanRanges', require('./routes/loanRanges'));
app.use('/api/loans', require('./routes/loans'));
app.use('/api/loan-reasons', require('./routes/loanReasons'));
app.use('/api', require('./routes/contractRoutes'));
app.use('/api/audits', require('./routes/audits'));
app.use('/api/company-config', require('./routes/companyConfig'));
// In production, serve the React build (if present) from ../client/build
{
  const clientBuildPath = path.join(__dirname, '..', 'client', 'build');
  const indexHtmlPath = path.join(clientBuildPath, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(clientBuildPath));
    // For any non-API route, serve index.html (SPA fallback)
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/public')) return next();
      res.sendFile(indexHtmlPath);
    });
    console.log('Serving client build from', clientBuildPath);
  } else {
    console.warn('Client build not found, running in API-only mode.');
    // Optional: respond with a simple message for root when no client build is present
    app.get('/', (req, res) => {
      res.json({ status: 'ok', message: 'Koniza API running (no client build found).' });
    });
  }
}
const PORT = process.env.PORT || 5000;

// Add detailed server startup debugging
const isRailway = !!(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_PROJECT_ID);
const isProduction = process.env.NODE_ENV === 'production' || !!process.env.RAILWAY_ENVIRONMENT;

console.log('\n🚀 ===== SERVER STARTUP DEBUG =====');
console.log(`📍 Environment: ${isProduction ? 'PRODUCTION' : 'DEVELOPMENT'}`);
console.log(`🚂 Railway Detected: ${isRailway ? 'YES' : 'NO'}`);
console.log(`🌐 Server Port: ${PORT}`);
console.log(`📡 NODE_ENV: ${process.env.NODE_ENV || 'undefined'}`);
console.log(`🔗 RAILWAY_ENVIRONMENT: ${process.env.RAILWAY_ENVIRONMENT || 'undefined'}`);

if (isRailway) {
  console.log(`🌍 RAILWAY_PUBLIC_DOMAIN: ${process.env.RAILWAY_PUBLIC_DOMAIN || 'undefined'}`);
  console.log(`🌍 RAILWAY_STATIC_URL: ${process.env.RAILWAY_STATIC_URL || 'undefined'}`);
}

app.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log(`🌐 Server accessible at: ${isRailway ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN || process.env.RAILWAY_STATIC_URL || 'unknown'}` : `http://localhost:${PORT}`}`);
  
  // After server starts, display database connection settings (gated by DB_DEBUG/LOG_DB_DEBUG)
  logDbConnectionOnce();

  // Idempotent seed of granular Loan Reason permission modules
  (async () => {
    try {
      const needed = ['LoanReason.View', 'LoanReason.Create', 'LoanReason.Edit', 'LoanReason.Toggle'];
      const existing = await pool.query('SELECT DISTINCT module_name FROM permissions');
      const present = new Set(existing.rows.map(r => r.module_name));
      const toCreate = needed.filter(n => !present.has(n));
      if (toCreate.length > 0) {
        const roles = await pool.query('SELECT id, name FROM roles');
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          for (const r of roles.rows) {
            // Default all new modules to false
            for (const mod of toCreate) {
              await client.query('INSERT INTO permissions (module_name, role_id, can_access) VALUES ($1, $2, $3)', [mod, r.id, false]);
            }
          }
          await client.query('COMMIT');
          console.log('[PERMS] Seeded modules:', toCreate.join(', '));
        } catch (e) {
          await client.query('ROLLBACK');
          console.error('[PERMS] Failed seeding LoanReason.* modules', e?.message || e);
        } finally {
          client.release();
        }
        // Best-effort: grant these to roles that already have ManageConfig
        try {
          const adminRoles = await pool.query(
            `SELECT DISTINCT role_id FROM permissions WHERE module_name = 'ManageConfig' AND can_access = true`
          );
          for (const row of adminRoles.rows) {
            for (const mod of toCreate) {
              await pool.query(
                `UPDATE permissions SET can_access = true WHERE role_id = $1 AND module_name = $2`,
                [row.role_id, mod]
              );
            }
          }
          console.log('[PERMS] Granted LoanReason.* to admin-like roles');
        } catch (e) {
          console.warn('[PERMS] Failed to auto-grant LoanReason.* to admin roles', e?.message || e);
        }
      }
    } catch (e) {
      console.warn('[PERMS] Permission seed check failed', e?.message || e);
    }
  })();
});

// Basic rate limiting for auth-sensitive routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX || '200', 10),
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/auth', authLimiter);