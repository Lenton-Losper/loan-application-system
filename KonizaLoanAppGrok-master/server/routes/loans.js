const express = require('express');
const router = express.Router();
const { authenticate, restrictTo } = require('../middleware/auth');
const auditTrail = require('../middleware/audit');
const pool = require('../config/db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const generateContract = require('../utils/generateContract');

// Use memory storage for multer
const loanUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'clientPhoto') {
      // Allow image files for client photos
      if (!file.mimetype.startsWith('image/')) {
        return cb(new Error('Only image files are allowed for client photos'));
      }
    } else {
      // For other documents, only allow PDFs
      if (file.mimetype !== 'application/pdf') {
        return cb(new Error('Only PDF files are allowed for documents'));
      }
    }
    cb(null, true);
  }
});

// Separate uploader for CSV files (allow text/csv)
const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = [
      'text/csv',
      'application/vnd.ms-excel',
      'application/csv',
      'text/plain',
      'application/octet-stream'
    ];
    if (!ok.includes(file.mimetype)) {
      return cb(new Error('Only CSV files are allowed'));
    }
    cb(null, true);
  }
});

// Ensure application_type column exists (lightweight runtime guard)
let ensuredAppTypeColumn = false;
async function ensureApplicationTypeColumn() {
  if (ensuredAppTypeColumn) return;
  try {
    await pool.query(
      "ALTER TABLE loans ADD COLUMN IF NOT EXISTS application_type VARCHAR(20) CHECK (application_type IN ('Online','Walk-in'))"
    );
    ensuredAppTypeColumn = true;
  } catch (e) {
    // no-op: if permissions restricted, insert may fail later; error will be returned
    console.warn('Could not ensure application_type column:', e.message);
  }
}

// Ensure repayment method/reference columns exist on loan_repayments (runtime guard)
let ensuredRepaymentMethodCols = false;
async function ensureRepaymentPaymentColumns() {
  if (ensuredRepaymentMethodCols) return;
  try {
    await pool.query("ALTER TABLE loan_repayments ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50)");
    await pool.query("ALTER TABLE loan_repayments ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(120)");
    ensuredRepaymentMethodCols = true;
  } catch (e) {
    console.warn('Could not ensure loan_repayments payment columns:', e.message);
  }
}

// Helper to log upload summary (call from request handlers where `req` exists)
function logUploadSummary(req) {
  try {
    const fileSummary = {};
    if (req.files) {
      Object.keys(req.files).forEach(k => {
        fileSummary[k] = req.files[k].map(f => ({ originalname: f.originalname, size: f.size, mimetype: f.mimetype }));
      });
    }
  // debug removed
  } catch (e) {
    console.warn('Could not log upload summary:', e.message);
  }
}

// Ensure loan_signatures table exists to store interim signatures
let ensuredLoanSignatures = false;
async function ensureLoanSignaturesTable() {
  if (ensuredLoanSignatures) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS loan_signatures (
        loan_id INTEGER PRIMARY KEY REFERENCES loans(id) ON DELETE CASCADE,
        references_json JSONB,
        signature_locations JSONB,
        borrower_signature TEXT,
        borrower_initials TEXT,
        witness1_signature TEXT,
        witness1_initials TEXT,
        lender_signature TEXT,
        lender_initials TEXT,
        witness2_signature TEXT,
        witness2_initials TEXT,
        client_signed_at TIMESTAMP NULL,
        staff_signed_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    // Ensure update trigger exists (create function, then trigger if missing)
    await pool.query(`
      CREATE OR REPLACE FUNCTION set_loan_sigs_updated_at() RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    const trigExists = await pool.query(`SELECT 1 FROM pg_trigger WHERE tgname = 'trg_loan_sigs_updated_at'`);
    if (trigExists.rowCount === 0) {
      await pool.query(`
        CREATE TRIGGER trg_loan_sigs_updated_at
        BEFORE UPDATE ON loan_signatures
        FOR EACH ROW EXECUTE FUNCTION set_loan_sigs_updated_at();
      `);
    }
    ensuredLoanSignatures = true;
  } catch (e) {
    console.warn('Could not ensure loan_signatures table:', e.message);
  }
}

// Ensure the loans.status CHECK constraint allows 'Awaiting Staff'
let ensuredStatusCheck = false;
async function ensureLoanStatusCheck() {
  if (ensuredStatusCheck) return;
  try {
    const res = await pool.query(
      `SELECT pg_get_constraintdef(oid) AS def
       FROM pg_constraint
       WHERE conname = 'loans_status_check'`
    );
    const def = res.rows[0]?.def || '';
    const required = [
      'Pending',
      'Approved',
      'Rejected',
      'Outstanding',
      'Paid Off',
      'Awaiting Staff',
      'Awaiting Client',
      'Awaiting Approval',
      'Cancelled'
    ];
    const hasAll = required.every(s => def.includes(`'${s}'`));
    if (!hasAll) {
      await pool.query('ALTER TABLE loans DROP CONSTRAINT IF EXISTS loans_status_check');
      await pool.query(`
        ALTER TABLE loans ADD CONSTRAINT loans_status_check
        CHECK (status IN ('Pending','Approved','Rejected','Outstanding','Paid Off','Awaiting Staff','Awaiting Client','Awaiting Approval','Cancelled'))
      `);
    }
    ensuredStatusCheck = true;
  } catch (e) {
    console.warn('Could not ensure loans_status_check (will continue):', e.message);
  }
}

// Get all loans with repayments and calculated outstanding
router.get('/', authenticate, async (req, res) => {
  // If client, only return their own loans
  if (req.user.permissions?.includes('SignDocuments')) {
    try {
      const personalResult = await pool.query(
        'SELECT id, user_id, is_active FROM client_personal_info WHERE user_id = $1',
        [req.user.id]
      );
      if (personalResult.rows.length === 0) {
        return res.status(403).json({ error: 'Access denied: You must be logged in as a client to view your loans.' });
      }
      const clientInfo = personalResult.rows[0];
      if (!clientInfo.is_active) {
        return res.status(403).json({ error: 'Client account is not active' });
      }
      const clientId = clientInfo.id;
      const loansResult = await pool.query(
        `SELECT 
           l.*, 
           TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS "clientName",
           lr.name AS loan_reason_name
         FROM loans l
         JOIN client_personal_info cp ON l.client_id = cp.id
         LEFT JOIN loan_reasons lr ON lr.id = l.loan_reason_id
         WHERE l.client_id = $1
         ORDER BY l.created_at DESC`,
        [clientId]
      );
      const loans = loansResult.rows;
      const repaymentsResult = await pool.query('SELECT * FROM loan_repayments ORDER BY payment_date ASC');
      const repayments = repaymentsResult.rows;
      const loansWithRepayments = await Promise.all(loans.map(async loan => {
        const loanRepayments = repayments.filter(r => r.loan_id === loan.id);
        const totalPaid = loanRepayments.reduce((sum, r) => sum + Number(r.amount_paid), 0);
        const outstandingBase = loan.principal_amount_plus_interest !== null
          ? Math.max(0, Number(loan.principal_amount_plus_interest) - totalPaid)
          : 0;
        const outstanding = Number(outstandingBase.toFixed(2));
        // Fetch latest invoice penalty (do not recalc here)
        let penaltyInterest = 0;
        try {
          const invRes = await pool.query(
            `SELECT overdue_interest FROM invoices WHERE loan_id = $1
             ORDER BY due_date DESC NULLS LAST, created_at DESC LIMIT 1`,
            [loan.id]
          );
          if (invRes.rows.length && invRes.rows[0].overdue_interest != null) {
            const p = Number(invRes.rows[0].overdue_interest);
            penaltyInterest = Number.isFinite(p) ? p : 0;
          }
        } catch (e) { /* no-op */ }
        const totalDue = outstandingBase + penaltyInterest;
        return {
          ...loan,
          repayments: loanRepayments,
          outstanding,
          penalty_interest: Number(penaltyInterest.toFixed(2)),
          total_due: Number(totalDue.toFixed(2))
        };
      }));
      return res.json(loansWithRepayments);
    } catch (error) {
      console.error('Error fetching client loans:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }
  // Otherwise, staff/admin: return all loans
  try {
    const loansResult = await pool.query(
      `SELECT 
         l.*, 
         TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS "clientName",
         lr.name AS loan_reason_name
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       LEFT JOIN loan_reasons lr ON lr.id = l.loan_reason_id
       ORDER BY l.created_at DESC`
    );
    const loans = loansResult.rows;
    const repaymentsResult = await pool.query('SELECT * FROM loan_repayments ORDER BY payment_date ASC');
    const repayments = repaymentsResult.rows;
    const loansWithRepayments = await Promise.all(loans.map(async loan => {
      const loanRepayments = repayments.filter(r => r.loan_id === loan.id);
      const totalPaid = loanRepayments.reduce((sum, r) => sum + Number(r.amount_paid), 0);
      const outstandingBase = loan.principal_amount_plus_interest !== null
        ? Math.max(0, Number(loan.principal_amount_plus_interest) - totalPaid)
        : 0;
      const outstanding = Number(outstandingBase.toFixed(2));
      let penaltyInterest = 0;
      try {
        const invRes = await pool.query(
          `SELECT overdue_interest FROM invoices WHERE loan_id = $1
           ORDER BY due_date DESC NULLS LAST, created_at DESC LIMIT 1`,
          [loan.id]
        );
        if (invRes.rows.length && invRes.rows[0].overdue_interest != null) {
          const p = Number(invRes.rows[0].overdue_interest);
          penaltyInterest = Number.isFinite(p) ? p : 0;
        }
      } catch (e) { /* no-op */ }
      const totalDue = outstandingBase + penaltyInterest;
      return {
        ...loan,
        repayments: loanRepayments,
        outstanding,
        penalty_interest: Number(penaltyInterest.toFixed(2)),
        total_due: Number(totalDue.toFixed(2))
      };
    }));
    res.json(loansWithRepayments);
  } catch (error) {
    console.error('Error fetching loans:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Utility: minimal CSV parser for simple, comma-delimited files without embedded commas
function parseSimpleCsv(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#'));
  if (!lines.length) return { headers: [], rows: [] };
  const headers = lines[0].split(',').map(h => h.trim());
  const rows = lines.slice(1).map((line, idx) => {
    const cols = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i] ?? ''; });
    obj.__row = idx + 2; // 1-based including header
    return obj;
  });
  return { headers, rows };
}

function generateCsvFromRows(headers, rowsWithStatus) {
  const escape = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const outHeaders = [...headers, 'Status', 'Message'];
  const lines = [];
  lines.push(outHeaders.join(','));
  for (const r of rowsWithStatus) {
    const base = headers.map(h => escape(r.row[h]));
    base.push(escape(r.status));
    base.push(escape(r.message || ''));
    lines.push(base.join(','));
  }
  return lines.join('\r\n');
}

// Bulk repayments upload (CSV)
router.post('/bulk-repayments', authenticate, restrictTo('EnterRepayment','ManageLoans'), csvUpload.single('file'), async (req, res) => {
  try {
    await ensureRepaymentPaymentColumns();
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'CSV file is required' });
    }
    const text = req.file.buffer.toString('utf8');
    const { headers, rows } = parseSimpleCsv(text);
    const required = ['loan_id','amount_paid','payment_date','payment_method'];
    const missing = required.filter(h => !headers.includes(h));
    if (missing.length) {
      return res.status(400).json({ error: `Missing required CSV headers: ${missing.join(', ')}` });
    }
    const allowed = new Set([
      'Cash',
      'EFT/Bank Transfer',
      'Debit Order',
      'Card (POS/Speedpoint)',
      'PayToday',
      'PayPulse',
      'PayPulse (Bank Windhoek)',
      'BlueWallet',
      'FNB eWallet/Pay2Cell',
      'ATM Cash Deposit',
      'Stop Order',
      'MTC Pay',
      'Other'
    ]);

    const results = [];
    const successRows = [];
    const failedRows = [];
    let success = 0;
    for (const row of rows) {
      const rowNum = row.__row;
      const loanId = Number(row.loan_id);
      const amount = Number(row.amount_paid);
      const date = row.payment_date;
      const method = (row.payment_method || '').trim();
      const reference = (row.payment_reference || '').trim() || null;
      if (!Number.isFinite(loanId) || loanId <= 0) {
        results.push({ row: rowNum, status: 'error', message: 'Invalid loan_id' });
        failedRows.push({ row, status: 'Failed', message: 'Invalid loan_id' });
        continue;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        results.push({ row: rowNum, loanId, status: 'error', message: 'Invalid amount_paid' });
        failedRows.push({ row, status: 'Failed', message: 'Invalid amount_paid' });
        continue;
      }
      if (!date) {
        results.push({ row: rowNum, loanId, status: 'error', message: 'payment_date required' });
        failedRows.push({ row, status: 'Failed', message: 'payment_date required' });
        continue;
      }
      if (!method) {
        results.push({ row: rowNum, loanId, status: 'error', message: 'payment_method required' });
        failedRows.push({ row, status: 'Failed', message: 'payment_method required' });
        continue;
      }
      if (!allowed.has(method)) {
        results.push({ row: rowNum, loanId, status: 'error', message: 'Invalid payment_method' });
        failedRows.push({ row, status: 'Failed', message: 'Invalid payment_method' });
        continue;
      }

      try {
        await pool.query('BEGIN');
        // Fetch loan and client_id
        const loanRes = await pool.query('SELECT id, client_id, principal_amount_plus_interest, status FROM loans WHERE id = $1', [loanId]);
        if (!loanRes.rows.length) {
          await pool.query('ROLLBACK');
          results.push({ row: rowNum, loanId, status: 'error', message: 'Loan not found' });
          continue;
        }
        const loan = loanRes.rows[0];
        if ((loan.status || '').toLowerCase() === 'paid off') {
          await pool.query('ROLLBACK');
          const msg = 'Loan already Paid Off';
          results.push({ row: rowNum, loanId, status: 'error', message: msg });
          failedRows.push({ row, status: 'Failed', message: msg });
          continue;
        }

        // Insert repayment
        const repRes = await pool.query(
          'INSERT INTO loan_repayments (loan_id, client_id, amount_paid, payment_date, payment_method, payment_reference) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
          [loanId, loan.client_id, amount, date, method, reference]
        );

        // Recalculate totals
        const repaymentsResult = await pool.query('SELECT COALESCE(SUM(amount_paid), 0) AS total_paid FROM loan_repayments WHERE loan_id = $1', [loanId]);
        const total_paid = Number(repaymentsResult.rows[0].total_paid);
        const principal_amount_plus_interest = Number(loan.principal_amount_plus_interest || 0);
        const outstanding = principal_amount_plus_interest - total_paid;

        let newStatus = loan.status;
        if (outstanding <= 0 && loan.status !== 'Paid Off') {
          const up = await pool.query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING status', ['Paid Off', loanId]);
          newStatus = up.rows[0]?.status || newStatus;
        } else if (outstanding > 0 && (loan.status === 'Approved' || loan.status === 'Pending')) {
          if (loan.status !== 'Outstanding') {
            const up = await pool.query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING status', ['Outstanding', loanId]);
            newStatus = up.rows[0]?.status || newStatus;
          }
        }

        await pool.query('COMMIT');

        // Audit trail (best-effort, ignore failures)
        try {
          await pool.query(
            'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
            [req.user.id, 'Bulk Loan Repayment Added', 'LoanRepayment', repRes.rows[0].id, JSON.stringify({ row: rowNum, loanId, amount, date, payment_method: method, payment_reference: reference, newStatus })]
          );
        } catch {}

        success += 1;
  const okMsg = `Recorded N$${amount.toFixed(2)} (${method})`;
  results.push({ row: rowNum, loanId, status: 'success', message: okMsg });
  successRows.push({ row: { ...row, payment_method: method }, status: 'Success', message: okMsg });
      } catch (e) {
        await pool.query('ROLLBACK');
        const errMsg = e.message || 'Insert failed';
        results.push({ row: rowNum, loanId, status: 'error', message: errMsg });
        failedRows.push({ row, status: 'Failed', message: errMsg });
      }
    }

    // Build CSV outputs (same headers plus Status & Message)
    const failedCsv = generateCsvFromRows(headers, failedRows);
    const successCsv = generateCsvFromRows(headers, successRows);

    return res.json({ processed: rows.length, success, failed: rows.length - success, results, failedCsv, successCsv });
  } catch (error) {
    console.error('Bulk repayments error:', error);
    res.status(500).json({ error: 'Failed to process bulk repayments' });
  }
});

// Get loans for logged-in client (with repayments and calculated outstanding)
router.get('/my-loans', authenticate, async (req, res) => {
  try {
    const personalResult = await pool.query(
      'SELECT id, user_id, is_active FROM client_personal_info WHERE user_id = $1',
      [req.user.id]
    );
    
    if (personalResult.rows.length === 0) {
      const userCheck = await pool.query('SELECT id, email, role_id FROM users WHERE id = $1', [req.user.id]);
      return res.status(403).json({ error: 'Access denied: You must be logged in as a client to view your loans.' });
    }
    
    const clientInfo = personalResult.rows[0];
    
    if (!clientInfo.is_active) {
      return res.status(403).json({ error: 'Client account is not active' });
    }
    
    const clientId = clientInfo.id;
    
    const loansResult = await pool.query(
      `SELECT 
         l.*, 
         TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS "clientName",
         lr.name AS loan_reason_name
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       LEFT JOIN loan_reasons lr ON lr.id = l.loan_reason_id
       WHERE l.client_id = $1
       ORDER BY l.created_at DESC`,
      [clientId]
    );
    
    const loans = loansResult.rows;
  for (const loan of loans) {
      const repaymentsResult = await pool.query(
        'SELECT * FROM loan_repayments WHERE loan_id = $1 ORDER BY payment_date ASC',
        [loan.id]
      );
      loan.repayments = repaymentsResult.rows;
      const totalPaid = loan.repayments.reduce((sum, r) => sum + Number(r.amount_paid), 0);
      const outstandingBase = loan.principal_amount_plus_interest !== null
        ? Math.max(0, Number(loan.principal_amount_plus_interest) - totalPaid)
        : 0;
      loan.outstanding = Number(outstandingBase.toFixed(2));

      // Use latest invoice overdue interest (do not recalc here)
      let penaltyInterest = 0;
      try {
        const invRes = await pool.query(
          `SELECT overdue_interest FROM invoices WHERE loan_id = $1
           ORDER BY due_date DESC NULLS LAST, created_at DESC LIMIT 1`,
          [loan.id]
        );
        if (invRes.rows.length && invRes.rows[0].overdue_interest != null) {
          const p = Number(invRes.rows[0].overdue_interest);
          penaltyInterest = Number.isFinite(p) ? p : 0;
        }
      } catch (e) { /* no-op */ }

      const totalDue = outstandingBase + penaltyInterest;
      loan.penalty_interest = Number(penaltyInterest.toFixed(2));
      loan.total_due = Number(totalDue.toFixed(2));
    }
    
    res.json(loans);
  } catch (error) {
    console.error('Error fetching client loans:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Client submits signatures (borrower + witness1) and references for a loan
router.post('/:id/client-sign', authenticate, async (req, res) => {
  try {
    // Verify permissions based on application type (Online vs Walk-in)
    const { id } = req.params;
    // Ensure application_type column exists before selecting it
    await ensureApplicationTypeColumn();
    const loanRes = await pool.query('SELECT id, client_id, status, application_type FROM loans WHERE id = $1', [id]);
    if (loanRes.rows.length === 0) return res.status(404).json({ error: 'Loan not found' });
    const loan = loanRes.rows[0];

    // Allow: (a) the owning client, or (b) staff with ManageLoans for Walk-in applications
    const personalResult = await pool.query('SELECT id FROM client_personal_info WHERE user_id = $1', [req.user.id]);
    const isClientOwner = personalResult.rows.length > 0 && personalResult.rows[0].id === loan.client_id;
  const isStaff = Array.isArray(req.user.permissions) && (req.user.permissions.includes('EditLoan') || req.user.permissions.includes('ManageLoans'));
    const isWalkIn = loan.application_type === 'Walk-in';
    if (!(isClientOwner || (isStaff && isWalkIn))) {
      return res.status(403).json({ error: 'Not allowed for this loan' });
    }

    const {
      references: refs,
      signatureLocations,
      signature: borrower_signature,
      initials,
      witness1Signature,
      witness1Initials,
      lenderSignature,
      witness2Signature
    } = req.body || {};

    // Validation differs for Online (client) vs Walk-in (staff capturing all)
    if (!refs || !refs.reference1_name || !refs.reference1_tel || !refs.reference2_name || !refs.reference2_tel) {
      return res.status(400).json({ error: 'References are required' });
    }

    const isWalkInFlow = isStaff && isWalkIn;
  if (isWalkInFlow) {
      // Walk-in: Per business rule, only Borrower + Witness 1 are required at this stage.
      // Lender and Witness 2 will be captured later during "Awaiting Approval".
      const missing = [];
      if (!borrower_signature) missing.push('Borrower signature');
      if (!initials?.borrowerInitials) missing.push('Borrower initials');
      if (!witness1Signature) missing.push('Witness 1 signature');
      if (!initials?.witness1Initials) missing.push('Witness 1 initials');
      if (missing.length) {
        return res.status(400).json({ error: `Missing: ${missing.join(', ')}` });
      }
    } else {
      // Online: only borrower + witness1 at this step
      if (!borrower_signature || !initials || !initials.borrowerInitials || !witness1Signature || !initials.witness1Initials) {
        return res.status(400).json({ error: 'Borrower and Witness 1 signatures and initials are required' });
      }
    }

  await ensureLoanSignaturesTable();
  await ensureLoanStatusCheck();

    if (isWalkInFlow) {
      // Save available signatures now; mark both timestamps since staff captured on behalf of client
      await pool.query(
        `INSERT INTO loan_signatures (
          loan_id, references_json, signature_locations, borrower_signature, borrower_initials,
          witness1_signature, witness1_initials, lender_signature, lender_initials,
          witness2_signature, witness2_initials, client_signed_at, staff_signed_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
         ON CONFLICT (loan_id) DO UPDATE SET
          references_json = EXCLUDED.references_json,
          signature_locations = EXCLUDED.signature_locations,
          borrower_signature = EXCLUDED.borrower_signature,
          borrower_initials = EXCLUDED.borrower_initials,
          witness1_signature = EXCLUDED.witness1_signature,
          witness1_initials = EXCLUDED.witness1_initials,
          lender_signature = EXCLUDED.lender_signature,
          lender_initials = EXCLUDED.lender_initials,
          witness2_signature = EXCLUDED.witness2_signature,
          witness2_initials = EXCLUDED.witness2_initials,
          client_signed_at = NOW(),
          staff_signed_at = NOW()
        `,
        [
          id,
          JSON.stringify(refs),
          JSON.stringify(signatureLocations || {}),
          borrower_signature,
          initials.borrowerInitials,
          witness1Signature,
          initials.witness1Initials,
          // Lender and Witness 2 optional at this step
          lenderSignature || null,
          (initials && initials.lenderInitials) || null,
          witness2Signature || null,
          (initials && initials.witness2Initials) || null
        ]
      );
      // Move to Awaiting Approval; walk-in captured in-person and is ready for final approval
      await ensureLoanStatusCheck();
      await pool.query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', ['Awaiting Approval', id]);

      // Notify client of status change to Awaiting Approval (walk-in captured in-person)
      try {
        const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
        await sendLoanStatusChangeNotification({ loanId: id, oldStatus: loan.status || 'Pending', newStatus: 'Awaiting Approval', note: 'Your application is awaiting final approval.' });
  } catch (e) { console.error('Client status email (Awaiting Approval - walk-in) failed:', e.message); }

      req.audit = {
        userId: req.user.id,
        action: 'Walk-in Initial Signatures Saved',
        entityType: 'Loan',
        entityId: id,
        details: { status: 'Awaiting Approval' }
      };
      auditTrail(req, res, () => res.json({ message: 'Initial signatures saved. Status set to Awaiting Approval. Ready for final approval.', status: 'Awaiting Approval' }));
  } else {
      // Online: upsert borrower + witness1 and move to Awaiting Staff
      await pool.query(
        `INSERT INTO loan_signatures (
          loan_id, references_json, signature_locations, borrower_signature, borrower_initials,
          witness1_signature, witness1_initials, client_signed_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         ON CONFLICT (loan_id) DO UPDATE SET
          references_json = EXCLUDED.references_json,
          signature_locations = EXCLUDED.signature_locations,
          borrower_signature = EXCLUDED.borrower_signature,
          borrower_initials = EXCLUDED.borrower_initials,
          witness1_signature = EXCLUDED.witness1_signature,
          witness1_initials = EXCLUDED.witness1_initials,
          client_signed_at = NOW()
        `,
        [id, JSON.stringify(refs), JSON.stringify(signatureLocations || {}), borrower_signature, initials.borrowerInitials, witness1Signature, initials.witness1Initials]
      );

      await pool.query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', ['Awaiting Staff', id]);
      // Notify client of status change to Awaiting Staff
      try {
        const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
        await sendLoanStatusChangeNotification({ loanId: id, oldStatus: 'Pending', newStatus: 'Awaiting Staff', note: 'Your agreement was submitted. Our staff will review it shortly.' });
      } catch (e) { console.error('Client status email (Awaiting Staff) failed:', e.message); }

      req.audit = {
        userId: req.user.id,
        action: 'Client Signed Contract',
        entityType: 'Loan',
        entityId: id,
        details: { status: 'Awaiting Staff Signature' }
      };
      
  // Send email notification to client about loan status change
      try {
        // Import email utilities
        const { sendMail } = require('../utils/mailer');
        const { loanStatusChangeTemplate } = require('../utils/emailTemplates');
        
        // Get client details for the email
        const clientResult = await pool.query(
          `SELECT cp.first_name, cp.middle_name, cp.last_name, cp.email,
                  TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS full_name
           FROM client_personal_info cp
           WHERE cp.id = $1`,
          [loan.client_id]
        );
        
        if (clientResult.rows.length > 0) {
          const client = clientResult.rows[0];
          
          // Generate loan reference for notification
          const loanReference = `KFS-${id.toString().padStart(6, '0')}`;
          
          // Get email template
          const emailData = await loanStatusChangeTemplate({
            name: client.full_name || client.first_name || 'Client',
            email: client.email,
            loanId: id,
            loanReference: loanReference,
            oldStatus: 'Pending',
            newStatus: 'Awaiting Staff',
            note: 'Thank you for submitting your loan agreement. Our staff will review your application shortly. You will receive another notification when the loan has been processed.'
          });
          
          // Send email
          await sendMail({
            to: client.email,
            subject: emailData.subject,
            html: emailData.html,
            text: emailData.text
          });
          
          // debug removed
        }
      } catch (emailError) {
        // Log error but don't fail the request if email sending fails
        console.error('Failed to send loan status change email:', emailError);
      }

      // Notify staff/company email that the client has signed (online flow)
      try {
        const { sendClientSignedStaffNotification } = require('../notifications/clientSignedNotification');
        await sendClientSignedStaffNotification({ loanId: id });
      } catch (notifyErr) {
        console.error('Failed to send staff notification for client signed:', notifyErr);
      }
      
      auditTrail(req, res, () => res.json({ message: 'Submitted for staff review', status: 'Awaiting Staff Signature' }));
    }
  } catch (error) {
    console.error('Error in client-sign:', error);
    res.status(500).json({ error: 'Failed to submit signatures' });
  }
});

// Staff/Admin queue: list loans awaiting staff signature with client signature data
router.get('/awaiting-staff-signature', authenticate, restrictTo('ViewLoans','ManageLoans'), async (req, res) => {
  try {
    await ensureLoanSignaturesTable();
    const result = await pool.query(
      `SELECT l.*, 
              TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS "clientName",
              ls.references_json, ls.signature_locations,
              ls.borrower_signature, ls.borrower_initials,
              ls.witness1_signature, ls.witness1_initials,
              ls.client_signed_at
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       JOIN loan_signatures ls ON ls.loan_id = l.id
  WHERE l.status = 'Awaiting Staff'
       ORDER BY l.updated_at DESC NULLS LAST, l.created_at DESC`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching awaiting staff signature queue:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Staff finalizes: capture lender & witness2 signatures/initials, set status back to Pending (no PDF generation here)
router.post('/:id/staff-finalize', authenticate, restrictTo('EditLoan','ManageLoans'), async (req, res) => {
  const { id } = req.params;
  const {
    lenderSignature,
    witness2Signature,
    initials = {},
    signatureLocations: locFromBody
  } = req.body || {};
  try {
    await ensureLoanSignaturesTable();

    // Validate loan exists
    const loanRes = await pool.query(
      `SELECT l.*, cp.first_name, cp.middle_name, cp.last_name, cp.id_passport_no, cp.residential_address,
              cp.phone_number, cp.email, cp.postal_address,
              coi.occupation, coi.employer_phone, coi.employer_name, coi.employer_address, coi.payslip_number,
              cbi.bank_name, cbi.branch_code, cbi.account_number, cbi.account_type
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       LEFT JOIN client_occupation_info coi ON coi.client_id = cp.id
       LEFT JOIN client_bank_info cbi ON cbi.client_id = cp.id
       WHERE l.id = $1`, [id]
    );
    if (loanRes.rows.length === 0) return res.status(404).json({ error: 'Loan not found' });
    const loan = loanRes.rows[0];

    // Get stored client signatures
    const sigRes = await pool.query('SELECT * FROM loan_signatures WHERE loan_id = $1', [id]);
    if (sigRes.rows.length === 0) return res.status(400).json({ error: 'No client signatures found' });
    const sig = sigRes.rows[0];

    // Relaxed validation: allow moving to Awaiting Approval without final signatures here.
    // If any of the final signatures/initials are provided, we'll save them; otherwise preserve existing.

    // Merge signature locations
    const signature_locations = locFromBody || sig.signature_locations || {};

    // Update loan_signatures with provided staff signatures (preserve existing when not provided)
    await pool.query(
      `UPDATE loan_signatures
       SET lender_signature = COALESCE($1, lender_signature),
           lender_initials = COALESCE($2, lender_initials),
           witness2_signature = COALESCE($3, witness2_signature),
           witness2_initials = COALESCE($4, witness2_initials),
           signature_locations = COALESCE($5::jsonb, signature_locations),
           staff_signed_at = CASE WHEN $1 IS NOT NULL OR $3 IS NOT NULL THEN NOW() ELSE staff_signed_at END
       WHERE loan_id = $6`,
      [lenderSignature || null, initials?.lenderInitials || null, witness2Signature || null, initials?.witness2Initials || null, JSON.stringify(signature_locations || {}), id]
    );

    // Build data for PDF
    const clientData = {
      first_name: loan.first_name,
      middle_name: loan.middle_name,
      last_name: loan.last_name,
      id_passport_no: loan.id_passport_no,
      residential_address: loan.residential_address,
      phone_number: loan.phone_number,
      email: loan.email,
      postal_address: loan.postal_address,
      occupation: loan.occupation,
      employer_phone: loan.employer_phone,
      employer_name: loan.employer_name,
      employer_address: loan.employer_address,
      payslip_number: loan.payslip_number,
      bank_name: loan.bank_name,
      branch_code: loan.branch_code,
      account_number: loan.account_number,
      account_type: loan.account_type,
      reference1_name: sig.references_json?.reference1_name || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference1_name : undefined),
      reference1_tel: sig.references_json?.reference1_tel || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference1_tel : undefined),
      reference2_name: sig.references_json?.reference2_name || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference2_name : undefined),
      reference2_tel: sig.references_json?.reference2_tel || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference2_tel : undefined),
    };

    // Move to Awaiting Approval (management review stage)
    await ensureLoanStatusCheck();
    await pool.query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', ['Awaiting Approval', id]);
    // Notify client of status change to Awaiting Approval
    try {
      const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
      await sendLoanStatusChangeNotification({ loanId: id, oldStatus: 'Awaiting Staff', newStatus: 'Awaiting Approval', note: 'Your application is awaiting final approval.' });
    } catch (e) { console.error('Client status email (Awaiting Approval) failed:', e.message); }

    req.audit = {
      userId: req.user.id,
      action: 'Staff Signatures Saved',
      entityType: 'Loan',
      entityId: id,
      details: { status: 'Awaiting Approval' }
    };
    auditTrail(req, res, () => res.json({ message: 'Submitted for approval. Status set to Awaiting Approval.', loanStatus: 'Awaiting Approval' }));
  } catch (error) {
    console.error('Error in staff-finalize:', error);
    res.status(500).json({ error: 'Failed to finalize contract' });
  }
});

// Get all loan repayments (for dashboard, etc.)
router.get('/repayments/all', authenticate, restrictTo('ViewLoans','ManageLoans'), async (req, res) => {
  try {
    const repayments = await pool.query('SELECT * FROM loan_repayments ORDER BY payment_date ASC');
    res.json(repayments.rows);
  } catch (error) {
    console.error('Error fetching repayments:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get loan by ID with repayments and calculated outstanding
router.get('/:id', authenticate, restrictTo('ViewLoans','ManageLoans'), async (req, res) => {
  try {
    const loanResult = await pool.query(
      `SELECT 
         l.*, 
         TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS "clientName",
         lr.name AS loan_reason_name
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       LEFT JOIN loan_reasons lr ON lr.id = l.loan_reason_id
       WHERE l.id = $1`,
      [req.params.id]
    );
    if (loanResult.rows.length === 0) {
      return res.status(404).json({ error: 'Loan not found' });
    }
    const loan = loanResult.rows[0];
    const repaymentsResult = await pool.query('SELECT * FROM loan_repayments WHERE loan_id = $1 ORDER BY payment_date ASC', [loan.id]);
    loan.repayments = repaymentsResult.rows;
    const totalPaid = loan.repayments.reduce((sum, r) => sum + Number(r.amount_paid), 0);
    loan.outstanding = loan.principal_amount_plus_interest !== null
      ? Number(loan.principal_amount_plus_interest) - totalPaid
      : null;
    loan.outstanding = loan.outstanding !== null ? Number(loan.outstanding.toFixed(2)) : null;
    res.json(loan);
  } catch (error) {
    console.error('Error fetching loan:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get loan notes of type 'Client Message' (for client view)
router.get('/:id/notes', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const typeParam = (req.query.type || '').trim();
    if (typeParam) {
      // Support comma-separated list of types, e.g., ?type=Client%20Message,Cancellation
      const types = typeParam.split(',').map(t => t.trim()).filter(Boolean);
      const placeholders = types.map((_, i) => `$${i + 2}`).join(', ');
      const sql = `
        SELECT id, loan_id, created_by, note_text, note_type, is_internal, metadata, created_at
        FROM loan_notes
        WHERE loan_id = $1 AND note_type IN (${placeholders})
        ORDER BY created_at DESC`;
      const notesRes = await pool.query(sql, [id, ...types]);
      return res.json(notesRes.rows || []);
    } else {
      // Return all notes for the loan if no type filter is provided
      const notesRes = await pool.query(
        `SELECT id, loan_id, created_by, note_text, note_type, is_internal, metadata, created_at
         FROM loan_notes
         WHERE loan_id = $1
         ORDER BY created_at DESC`,
        [id]
      );
      return res.json(notesRes.rows || []);
    }
  } catch (error) {
    console.error('Error fetching loan notes:', error);
    res.status(500).json({ error: 'Failed to fetch notes' });
  }
});

// Get loan signatures (to pre-fill references / signatures)
router.get('/:id/signatures', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const sigRes = await pool.query('SELECT * FROM loan_signatures WHERE loan_id = $1', [id]);
    if (sigRes.rows.length === 0) return res.status(200).json(null);
    const sig = sigRes.rows[0];
    res.json(sig);
  } catch (error) {
    console.error('Error fetching loan signatures:', error);
    res.status(500).json({ error: 'Failed to fetch signatures' });
  }
});

// Get invoices for a loan (clients see own loan; staff with ManageLoans can see any)
router.get('/:id/invoices', authenticate, async (req, res) => {
  const { id } = req.params;
  try {
    // Ensure loan exists
    const loanRes = await pool.query('SELECT id, client_id FROM loans WHERE id = $1', [id]);
    if (loanRes.rows.length === 0) return res.status(404).json({ error: 'Loan not found' });
    const loan = loanRes.rows[0];

    // If client, ensure they own the loan
    const isClient = Array.isArray(req.user.permissions) && req.user.permissions.includes('SignDocuments');
    if (isClient) {
      const personal = await pool.query('SELECT id FROM client_personal_info WHERE user_id = $1', [req.user.id]);
      if (!personal.rows.length || personal.rows[0].id !== loan.client_id) {
        return res.status(403).json({ error: 'Access denied' });
      }
    } else {
  // If not client, require ViewLoans to view invoices
  const isStaff = Array.isArray(req.user.permissions) && (req.user.permissions.includes('ViewLoans') || req.user.permissions.includes('ManageLoans'));
      if (!isStaff) return res.status(403).json({ error: 'Access denied' });
    }

    const invRes = await pool.query(
      `SELECT id, loan_id, client_id, amount_due, overdue_interest, due_date, status, created_at
       FROM invoices
       WHERE loan_id = $1
       ORDER BY due_date DESC NULLS LAST, created_at DESC`,
      [id]
    );
    res.json(invRes.rows || []);
  } catch (error) {
    console.error('Error fetching loan invoices:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

// Update loan details and recalculate principal + interest, monthly payment
router.put('/:id', authenticate, restrictTo('EditLoan','ManageLoans'), async (req, res) => {
  const { id } = req.params;
  const { principal_amount, interest_rate, duration_months, due_date, deduction_day, loan_reason_id } = req.body;

  // Validate required fields
  if (
    principal_amount === undefined ||
    interest_rate === undefined ||
    duration_months === undefined ||
    !due_date ||
    deduction_day === undefined
  ) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // Calculate Principal + Interest (simple interest formula)
    const principal = Number(principal_amount);
    const rate = Number(interest_rate);
    const months = Number(duration_months);

    if (months > 5) {
      return res.status(400).json({ error: 'Duration cannot exceed 5 months' });
    }

    // --- Calculate start_date and due_date using the same logic as LoanForm/LoanEditForm ---
    // Calculate Start Date (next month, deduction day)
    const today = new Date();
    let nextMonth = today.getMonth() + 1;
    let nextYear = today.getFullYear();
    if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    const deductionDayInt = parseInt(deduction_day, 10);
    const startDate = (!isNaN(deductionDayInt))
      ? new Date(nextYear, nextMonth, deductionDayInt)
      : null;

    // Calculate Due Date
    let dueDateObj = null;
    if (startDate && !isNaN(months) && months > 0) {
      dueDateObj = new Date(startDate);
      if (months === 1) {
        dueDateObj.setTime(startDate.getTime());
      } else {
        dueDateObj.setMonth(startDate.getMonth() + (months - 1));
        if (dueDateObj.getDate() !== deductionDayInt) {
          dueDateObj.setDate(deductionDayInt);
        }
      }
    }

    // Format dates as YYYY-MM-DD for Postgres
    function formatDate(date) {
      if (!date) return null;
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    const start_date = formatDate(startDate);
    const due_date = formatDate(dueDateObj);

    const totalInterest = principal * rate / 100;
    const principal_amount_plus_interest = Number((principal + totalInterest).toFixed(2));
    const monthly_payment = Number((principal_amount_plus_interest / months).toFixed(2));

    // Update loan record
    // Parse reason id if provided
    const reasonId = loan_reason_id !== undefined && loan_reason_id !== null ? parseInt(loan_reason_id, 10) : null;
    const updateResult = await pool.query(
      `UPDATE loans SET principal_amount = $1, interest_rate = $2, duration_months = $3, due_date = $4,
        principal_amount_plus_interest = $5, monthly_payment = $6, updated_at = CURRENT_TIMESTAMP, start_date = $7,
        loan_reason_id = COALESCE($9, loan_reason_id)
       WHERE id = $8 RETURNING *`,
      [
        principal,
        rate,
        months,
        due_date,
        principal_amount_plus_interest,
        monthly_payment,
        start_date,
        id,
        Number.isFinite(reasonId) ? reasonId : null
      ]
    );

    if (updateResult.rows.length === 0) {
      return res.status(404).json({ error: 'Loan not found' });
    }

    // Calculate outstanding after update
    const repaymentsResult = await pool.query(
      'SELECT COALESCE(SUM(amount_paid), 0) AS total_paid FROM loan_repayments WHERE loan_id = $1',
      [id]
    );
    const total_paid = Number(repaymentsResult.rows[0].total_paid);
    const outstanding = principal_amount_plus_interest - total_paid;

    req.audit = { userId: req.user.id, action: 'Loan Updated', entityType: 'Loan', entityId: id, details: updateResult.rows[0] };
    auditTrail(req, res, () => res.json({ ...updateResult.rows[0], outstanding: Number(outstanding.toFixed(2)) }));
  } catch (error) {
    console.error('Error updating loan:', error);
    res.status(500).json({ error: 'Failed to update loan' });
  }
});

// Add a repayment for a loan
router.post('/:loanId/repayments', authenticate, restrictTo('EnterRepayment','ManageLoans'), async (req, res) => {
  const { loanId } = req.params;
  const { client_id, amount_paid, payment_date, payment_method, payment_reference } = req.body;
  
  try {
    // Ensure columns exist
    await ensureRepaymentPaymentColumns();

    // Basic validation
    const method = (payment_method || '').trim();
    if (!method) {
      return res.status(400).json({ error: 'payment_method is required' });
    }
    const allowed = new Set([
      'Cash',
      'EFT/Bank Transfer',
      'Debit Order',
      'Card (POS/Speedpoint)',
      'PayToday',
      'PayPulse',
      'PayPulse (Bank Windhoek)',
      'BlueWallet',
      'FNB eWallet/Pay2Cell',
      'ATM Cash Deposit',
      'Stop Order',
      'MTC Pay',
      'Other'
    ]);
    if (!allowed.has(method)) {
      return res.status(400).json({ error: 'Invalid payment_method' });
    }

    // Start a transaction to ensure data consistency
    await pool.query('BEGIN');
    
    // Insert the repayment
    const repaymentResult = await pool.query(
      'INSERT INTO loan_repayments (loan_id, client_id, amount_paid, payment_date, payment_method, payment_reference) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [loanId, client_id, amount_paid, payment_date, method, payment_reference || null]
    );

    // Get the loan's principal + interest amount
    const loanResult = await pool.query(
      'SELECT principal_amount_plus_interest, status FROM loans WHERE id = $1',
      [loanId]
    );
    
    if (loanResult.rows.length === 0) {
      await pool.query('ROLLBACK');
      return res.status(404).json({ error: 'Loan not found' });
    }
    
    const principal_amount_plus_interest = Number(loanResult.rows[0].principal_amount_plus_interest);
    const currentStatus = loanResult.rows[0].status;
    if ((currentStatus || '').toLowerCase() === 'paid off') {
      await pool.query('ROLLBACK');
      return res.status(400).json({ error: 'Loan already Paid Off' });
    }

    // Calculate total payments made
    const repaymentsResult = await pool.query(
      'SELECT COALESCE(SUM(amount_paid), 0) AS total_paid FROM loan_repayments WHERE loan_id = $1',
      [loanId]
    );
    const total_paid = Number(repaymentsResult.rows[0].total_paid);
    const outstanding = principal_amount_plus_interest - total_paid;

    // Update loan status to "Paid Off" if outstanding is zero or negative
    let updatedLoan = null;
    if (outstanding <= 0 && currentStatus !== 'Paid Off') {
      const updateResult = await pool.query(
        'UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
        ['Paid Off', loanId]
      );
      updatedLoan = updateResult.rows[0];
      // Notify client
      try {
        const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
        await sendLoanStatusChangeNotification({ loanId, oldStatus: currentStatus, newStatus: 'Paid Off', note: 'Your loan has been fully paid off. Thank you!' });
      } catch (e) { console.error('Client status email (Paid Off) failed:', e.message); }
      
      // Add audit trail for status change
      await pool.query(
        'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.user.id, 'Loan Status Changed to Paid Off', 'Loan', loanId, JSON.stringify({ 
          previousStatus: currentStatus,
          newStatus: 'Paid Off',
          totalPaid: total_paid,
          outstandingAmount: outstanding
        })]
      );
    } else if (outstanding > 0 && (currentStatus === 'Approved' || currentStatus === 'Pending')) {
      // Update status to Outstanding if there's still money owed and it's not already Outstanding
      if (currentStatus !== 'Outstanding') {
        const updateResult = await pool.query(
          'UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
          ['Outstanding', loanId]
        );
        updatedLoan = updateResult.rows[0];
        // Notify client
        try {
          const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
          await sendLoanStatusChangeNotification({ loanId, oldStatus: currentStatus, newStatus: 'Outstanding', note: 'There is an outstanding balance on your loan.' });
        } catch (e) { console.error('Client status email (Outstanding) failed:', e.message); }
        
        // Add audit trail for status change
        await pool.query(
          'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
          [req.user.id, 'Loan Status Changed to Outstanding', 'Loan', loanId, JSON.stringify({ 
            previousStatus: currentStatus,
            newStatus: 'Outstanding',
            totalPaid: total_paid,
            outstandingAmount: outstanding
          })]
        );
      }
    }

    // Commit the transaction
    await pool.query('COMMIT');

    // Prepare response
    const response = {
      ...repaymentResult.rows[0],
      outstanding: Number(outstanding.toFixed(2)),
      loanStatus: updatedLoan ? updatedLoan.status : currentStatus
    };

    req.audit = { 
      userId: req.user.id, 
      action: 'Loan Repayment Added', 
      entityType: 'LoanRepayment', 
      entityId: repaymentResult.rows[0].id, 
      details: {
        ...repaymentResult.rows[0],
        outstandingAfterPayment: outstanding,
        statusChanged: updatedLoan ? true : false,
        newStatus: updatedLoan ? updatedLoan.status : currentStatus
      }
    };
    
    auditTrail(req, res, () => res.status(201).json(response));
    
  } catch (error) {
    await pool.query('ROLLBACK');
    console.error('Error adding repayment:', error);
    res.status(500).json({ error: 'Failed to add repayment' });
  }
});

// Undo a specific repayment (restricted). Intended for reversing the last payment that caused Paid Off.
router.post('/:loanId/repayments/:repaymentId/undo', authenticate, restrictTo('UndoRePayments','ManageLoans'), async (req, res) => {
  const { loanId, repaymentId } = req.params;
  try {
    await pool.query('BEGIN');

    // Fetch loan and ensure it exists
    const loanRes = await pool.query('SELECT id, client_id, principal_amount_plus_interest, status FROM loans WHERE id = $1 FOR UPDATE', [loanId]);
    if (!loanRes.rows.length) {
      await pool.query('ROLLBACK');
      return res.status(404).json({ error: 'Loan not found' });
    }
    const loan = loanRes.rows[0];

    // Enforce business rule: only allow undo when loan is currently Paid Off
    if ((loan.status || '').toLowerCase() !== 'paid off') {
      await pool.query('ROLLBACK');
      return res.status(400).json({ error: 'Undo allowed only when loan is in Paid Off status' });
    }

    // Fetch repayment and ensure it belongs to this loan
    const repRes = await pool.query('SELECT * FROM loan_repayments WHERE id = $1 AND loan_id = $2', [repaymentId, loanId]);
    if (!repRes.rows.length) {
      await pool.query('ROLLBACK');
      return res.status(404).json({ error: 'Repayment not found for this loan' });
    }
    const repayment = repRes.rows[0];

    // Delete the repayment (soft reversal could be implemented later with a column)
    await pool.query('DELETE FROM loan_repayments WHERE id = $1', [repaymentId]);

    // Recompute totals after deletion
    const sumRes = await pool.query('SELECT COALESCE(SUM(amount_paid), 0) AS total_paid FROM loan_repayments WHERE loan_id = $1', [loanId]);
    const total_paid = Number(sumRes.rows[0].total_paid);
    const principal_plus_interest = Number(loan.principal_amount_plus_interest || 0);
    const outstanding = principal_plus_interest - total_paid;

    // If now outstanding > 0, flip status back to Outstanding
    let newStatus = loan.status;
    if (outstanding > 0 && loan.status === 'Paid Off') {
      const up = await pool.query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING status', ['Outstanding', loanId]);
      newStatus = up.rows[0]?.status || newStatus;

      // Notify client of status change back to Outstanding (best effort)
      try {
        const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
        await sendLoanStatusChangeNotification({ loanId, oldStatus: 'Paid Off', newStatus: 'Outstanding', note: 'A recent repayment was reversed by our staff. There is an outstanding balance on your loan.' });
      } catch (e) {
        console.error('Client status email (Undo -> Outstanding) failed:', e.message);
      }
    }

    await pool.query('COMMIT');

    // Audit trail
    try {
      await pool.query(
        'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)',
        [req.user.id, 'Loan Repayment Undone', 'Loan', loanId, JSON.stringify({ repaymentId, amount: repayment.amount_paid, payment_date: repayment.payment_date, newStatus, outstandingAfterUndo: outstanding })]
      );
    } catch {}

    return res.json({
      message: 'Repayment undone',
      loanId: Number(loanId),
      repaymentId: Number(repaymentId),
      outstanding: Number(outstanding.toFixed(2)),
      loanStatus: newStatus
    });
  } catch (error) {
    await pool.query('ROLLBACK');
    console.error('Error undoing repayment:', error);
    return res.status(500).json({ error: 'Failed to undo repayment' });
  }
});

// Approve loan
router.put('/:id/approve', authenticate, restrictTo('ApproveLoans','ManageLoans'), async (req, res) => {
  const { id } = req.params;
  try {
  // Ensure dependent tables/constraints exist
  await ensureLoanSignaturesTable();

    // Fetch loan with client details
    const loanRes = await pool.query(
      `SELECT l.*, cp.first_name, cp.middle_name, cp.last_name, cp.id_passport_no, cp.residential_address,
              cp.phone_number, cp.email, cp.postal_address, cp.marital_status,
              coi.occupation, coi.employer_phone, coi.employer_name, coi.employer_address, coi.payslip_number,
              cbi.bank_name, cbi.branch_code, cbi.account_number, cbi.account_type
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       LEFT JOIN client_occupation_info coi ON coi.client_id = cp.id
       LEFT JOIN client_bank_info cbi ON cbi.client_id = cp.id
       WHERE l.id = $1`, [id]
    );
    if (loanRes.rows.length === 0) return res.status(404).json({ error: 'Loan not found' });
    const loan = loanRes.rows[0];

    // Fetch signatures collected (client + staff)
    const sigRes = await pool.query('SELECT * FROM loan_signatures WHERE loan_id = $1', [id]);
    if (sigRes.rows.length === 0) {
      return res.status(400).json({ error: 'No signatures captured. Please collect client and staff signatures first.' });
    }
    const sig = sigRes.rows[0];

    // Ensure all signatures and initials exist
    const missingSigs = [];
    if (!sig.borrower_signature) missingSigs.push('Borrower');
    if (!sig.witness1_signature) missingSigs.push('Witness 1');
    if (!sig.lender_signature) missingSigs.push('Lender');
    if (!sig.witness2_signature) missingSigs.push('Witness 2');
    if (missingSigs.length) {
      return res.status(400).json({ error: `Missing signatures: ${missingSigs.join(', ')}` });
    }
    const missingInits = [];
    if (!sig.borrower_initials) missingInits.push('Borrower');
    if (!sig.witness1_initials) missingInits.push('Witness 1');
    if (!sig.lender_initials) missingInits.push('Lender');
    if (!sig.witness2_initials) missingInits.push('Witness 2');
    if (missingInits.length) {
      return res.status(400).json({ error: `Missing initials: ${missingInits.join(', ')}` });
    }

    // Build client data
    const refs = (() => {
      try {
        if (!sig.references_json) return {};
        if (typeof sig.references_json === 'string') return JSON.parse(sig.references_json);
        return sig.references_json;
      } catch { return {}; }
    })();
    const locs = (() => {
      try {
        if (!sig.signature_locations) return {};
        if (typeof sig.signature_locations === 'string') return JSON.parse(sig.signature_locations);
        return sig.signature_locations;
      } catch { return {}; }
    })();

    const clientData = {
      first_name: loan.first_name,
      middle_name: loan.middle_name,
      last_name: loan.last_name,
      id_passport_no: loan.id_passport_no,
      residential_address: loan.residential_address,
      phone_number: loan.phone_number,
      email: loan.email,
      postal_address: loan.postal_address,
      marital_status: loan.marital_status,
      occupation: loan.occupation,
      employer_phone: loan.employer_phone,
      employer_name: loan.employer_name,
      employer_address: loan.employer_address,
      payslip_number: loan.payslip_number,
      bank_name: loan.bank_name,
      branch_code: loan.branch_code,
      account_number: loan.account_number,
      account_type: loan.account_type,
      reference1_name: refs.reference1_name,
      reference1_tel: refs.reference1_tel,
      reference2_name: refs.reference2_name,
      reference2_tel: refs.reference2_tel,
    };

    const initialsPack = {
      borrowerInitials: sig.borrower_initials,
      lenderInitials: sig.lender_initials,
      witness1Initials: sig.witness1_initials,
      witness2Initials: sig.witness2_initials,
    };

    // Generate PDF now upon approval
    const documentRow = await generateContract({
      loanData: loan,
      clientData,
      signature: sig.borrower_signature,
      lenderSignature: sig.lender_signature,
      witness1Signature: sig.witness1_signature,
      witness2Signature: sig.witness2_signature,
      borrowerLocation: locs.borrowerLocation || 'Windhoek',
      lenderLocation: locs.lenderLocation || 'Windhoek',
      initials: initialsPack,
    });

    // Update loan status to Approved
    await pool.query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', ['Approved', id]);
  // status updated; queue email sending in background

    // Respond to client immediately to avoid UI hanging while email sends
    req.audit = { userId: req.user.id, action: 'Loan Approved', entityType: 'Loan', entityId: id, details: { documentId: documentRow.id } };
    const responseBody = { message: 'Loan approved and contract generated', document: documentRow, emailQueued: true };
    auditTrail(req, res, () => res.json(responseBody));

    // Fire-and-forget email sending in background (does not block HTTP response)
    setImmediate(async () => {
      try {
        const { sendLoanApprovedNotification } = require('../notifications/loanApprovedNotification');
        await sendLoanApprovedNotification({ loanId: id });
      } catch (attachErr) {
        // Final fallback to generic status-change email
        try {
          const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
          await sendLoanStatusChangeNotification({ loanId: id, oldStatus: 'Pending', newStatus: 'Approved', note: 'Your loan has been approved.' });
        } catch (e2) {
          // swallow
        }
      }
    });
  } catch (error) {
    console.error('Error approving loan:', error);
    res.status(500).json({ error: 'Failed to approve loan' });
  }
});

// Reject loan
router.put('/:id/reject', authenticate, restrictTo('RejectLoans','ManageLoans'), async (req, res) => {
  const { id } = req.params;
  const { rejection_reason } = req.body;
  
  try {
  // Enforce mandatory rejection reason
  if (!rejection_reason || !String(rejection_reason).trim()) {
    return res.status(400).json({ error: 'Rejection reason is required' });
  }
  // Fetch current status to include as oldStatus in notification
  let oldStatus = 'Pending';
  try {
    const beforeRes = await pool.query('SELECT status FROM loans WHERE id = $1', [id]);
    if (beforeRes.rows.length) oldStatus = beforeRes.rows[0].status || oldStatus;
  } catch (e) { /* ignore */ }

  const result = await pool.query(
      'UPDATE loans SET status = $1, rejection_reason = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *',
      ['Rejected', rejection_reason || null, id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Loan not found' });
    }
    
    // Save a loan note for the rejection reason (like other notes)
    if (rejection_reason && rejection_reason.trim()) {
      try {
        await pool.query(
          `INSERT INTO loan_notes (loan_id, created_by, note_text, note_type, is_internal, metadata)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [id, req.user.id, rejection_reason, 'Rejection', true, JSON.stringify({})]
        );
      } catch (noteErr) {
        console.warn('Failed to insert loan rejection note:', noteErr.message);
      }
    }

    req.audit = { 
      userId: req.user.id, 
      action: 'Loan Rejected', 
      entityType: 'Loan', 
      entityId: id, 
      details: { rejection_reason } 
    };
    // Notify client
    try {
      const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
  await sendLoanStatusChangeNotification({ loanId: id, oldStatus, newStatus: 'Rejected', note: rejection_reason || 'Your loan was rejected.' });
    } catch (e) { console.error('Client status email (Rejected) failed:', e.message); }

    auditTrail(req, res, () => res.json({ message: 'Loan rejected', loan: result.rows[0] }));
  } catch (error) {
    console.error('Error rejecting loan:', error);
    res.status(500).json({ error: 'Failed to reject loan' });
  }
});

// Cancel loan (store cancel reason in loan_notes)
router.put('/:id/cancel', authenticate, restrictTo('CancelLoan','ManageLoans'), async (req, res) => {
  const { id } = req.params;
  const { cancel_reason } = req.body;
  try {
    // Enforce mandatory cancellation reason
    if (!cancel_reason || !String(cancel_reason).trim()) {
      return res.status(400).json({ error: 'Cancellation reason is required' });
    }
    // Fetch current status to include as oldStatus in notification
    let oldStatus = 'Pending';
    try {
      const beforeRes = await pool.query('SELECT status FROM loans WHERE id = $1', [id]);
      if (beforeRes.rows.length) oldStatus = beforeRes.rows[0].status || oldStatus;
    } catch (e) { /* ignore */ }

    // Update loan status to Cancelled
  const result = await pool.query(
      'UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      ['Cancelled', id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Loan not found' });
    }

    // Insert a loan note recording the cancellation reason
    if (cancel_reason && cancel_reason.trim()) {
      try {
        await pool.query(
          `INSERT INTO loan_notes (loan_id, created_by, note_text, note_type, is_internal, metadata)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [id, req.user.id, cancel_reason, 'Cancellation', true, JSON.stringify({})]
        );
      } catch (noteErr) {
        console.warn('Failed to insert loan cancellation note:', noteErr.message);
      }
    }

    req.audit = {
      userId: req.user.id,
      action: 'Loan Cancelled',
      entityType: 'Loan',
      entityId: id,
      details: { cancel_reason }
    };
    // Notify client
    try {
      const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
  await sendLoanStatusChangeNotification({ loanId: id, oldStatus, newStatus: 'Cancelled', note: cancel_reason || 'Your loan was cancelled.' });
    } catch (e) { console.error('Client status email (Cancelled) failed:', e.message); }

    auditTrail(req, res, () => res.json({ message: 'Loan cancelled', loan: result.rows[0] }));
  } catch (error) {
    console.error('Error cancelling loan:', error);
    res.status(500).json({ error: 'Failed to cancel loan' });
  }
});

// Revert loan status to pending
router.put('/:id/revert-to-pending', authenticate, restrictTo('RevertLoan','ManageLoans'), async (req, res) => {
  try {
    const { id } = req.params;
    
    const loanId = parseInt(id, 10);
    if (isNaN(loanId)) {
      return res.status(400).json({ error: 'Invalid loan ID format' });
    }
    
    const loanCheck = await pool.query('SELECT id, status, updated_at FROM loans WHERE id = $1', [loanId]);
    
    if (loanCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Loan not found' });
    }
    
    const currentStatus = loanCheck.rows[0].status;
    const updatedAt = loanCheck.rows[0].updated_at;
    
    if (currentStatus !== 'Rejected') {
      return res.status(400).json({ error: `Only rejected loans can be reverted to pending. Current status: ${currentStatus}` });
    }
    
    // Check if within 5-day time limit
    const rejectionDate = new Date(updatedAt);
    const currentDate = new Date();
    const daysDifference = Math.floor((currentDate - rejectionDate) / (1000 * 60 * 60 * 24));
    
    if (daysDifference > 5) {
      return res.status(400).json({ 
        error: `Cannot revert loan status. The 5-day time limit has expired. Loan was rejected ${daysDifference} days ago.` 
      });
    }
    
  const result = await pool.query(
      'UPDATE loans SET status = $1, rejection_reason = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      ['Pending', loanId]
    );
    
    req.audit = { 
      userId: req.user.id, 
      action: 'Loan Status Reverted to Pending', 
      entityType: 'Loan', 
      entityId: loanId, 
      details: { 
        previousStatus: 'Rejected', 
        newStatus: 'Pending',
        daysAfterRejection: daysDifference
      } 
    };
    
    // Notify client
    try {
      const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
      await sendLoanStatusChangeNotification({ loanId, oldStatus: 'Rejected', newStatus: 'Pending', note: 'Your loan has been reverted to Pending within the allowed time window.' });
    } catch (e) { console.error('Client status email (Reverted to Pending) failed:', e.message); }

    auditTrail(req, res, () => res.json({ 
      message: 'Loan status changed to pending', 
      loan: result.rows[0] 
    }));
  } catch (error) {
    console.error('Error in revert-to-pending route:', error);
    res.status(500).json({ error: 'Failed to change loan status', details: error.message });
  }
});

// Staff reviews loan during 'Awaiting Staff' - modify loan details, add a note, and resubmit to client
router.put('/:id/staff-review', authenticate, restrictTo('EditLoan','ManageLoans'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      principal_amount,
      interest_rate,
      duration_months,
      due_date,
      deduction_day,
      loan_reason_id,
      note_text,
      note_type,
      is_internal,
      metadata
    } = req.body || {};
    await ensureLoanStatusCheck();

    // Fetch loan and ensure it's in Awaiting Staff
  const loanCheck = await pool.query('SELECT id, status, application_type FROM loans WHERE id = $1', [id]);
    if (loanCheck.rows.length === 0) return res.status(404).json({ error: 'Loan not found' });
  const currentStatus = loanCheck.rows[0].status;
  const appType = loanCheck.rows[0].application_type || 'Online';
    // Allow staff review from 'Awaiting Staff', 'Pending', or 'Awaiting Approval' to request more details
    if (!['Awaiting Staff', 'Pending', 'Awaiting Approval'].includes(currentStatus)) {
      return res.status(400).json({ error: `Loan must be in 'Awaiting Staff', 'Pending', or 'Awaiting Approval' to request more details. Current status: ${currentStatus}` });
    }

    // Validate numeric fields if provided
    const principal = principal_amount !== undefined ? Number(principal_amount) : null;
    const rate = interest_rate !== undefined ? Number(interest_rate) : null;
    const months = duration_months !== undefined ? parseInt(duration_months, 10) : null;

    if (principal !== null && (isNaN(principal) || principal <= 0)) {
      return res.status(400).json({ error: 'Invalid principal_amount' });
    }
    if (rate !== null && (isNaN(rate) || rate < 0)) {
      return res.status(400).json({ error: 'Invalid interest_rate' });
    }
    if (months !== null && (isNaN(months) || months <= 0 || months > 5)) {
      return res.status(400).json({ error: 'Invalid duration_months (must be 1-5)'});
    }

    // Recalculate derived values only when required fields are provided; otherwise preserve existing values
    const loanRes = await pool.query('SELECT * FROM loans WHERE id = $1', [id]);
    const loan = loanRes.rows[0];

    const usePrincipal = principal !== null ? principal : Number(loan.principal_amount);
    const useRate = rate !== null ? rate : Number(loan.interest_rate);
    const useMonths = months !== null ? months : Number(loan.duration_months);

    // --- Calculate start_date and due_date using same logic as update route ---
    const today = new Date();
    let nextMonth = today.getMonth() + 1;
    let nextYear = today.getFullYear();
    if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    const deductionDayInt = deduction_day !== undefined ? parseInt(deduction_day, 10) : null;
    const startDate = (!isNaN(deductionDayInt) && deductionDayInt !== null)
      ? new Date(nextYear, nextMonth, deductionDayInt)
      : (loan.start_date ? new Date(loan.start_date) : null);

    // Calculate Due Date
    let dueDateObj = null;
    if (due_date) {
      dueDateObj = new Date(due_date);
    } else if (startDate && !isNaN(useMonths) && useMonths > 0) {
      dueDateObj = new Date(startDate);
      if (useMonths === 1) {
        dueDateObj.setTime(startDate.getTime());
      } else {
        dueDateObj.setMonth(startDate.getMonth() + (useMonths - 1));
        if (deductionDayInt && dueDateObj.getDate() !== deductionDayInt) {
          dueDateObj.setDate(deductionDayInt);
        }
      }
    }

    function formatDate(date) {
      if (!date) return null;
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    const start_date = formatDate(startDate);
    const computed_due_date = formatDate(dueDateObj);

    const totalInterest = usePrincipal * useRate / 100;
    const principal_amount_plus_interest = Number((usePrincipal + totalInterest).toFixed(2));
    const monthly_payment = Number((principal_amount_plus_interest / useMonths).toFixed(2));

  // Update loan record and set status to Awaiting Client
    // Decide target status based on application type
    const targetStatus = appType === 'Walk-in' ? 'Awaiting Staff' : 'Awaiting Client';

    const reasonId = loan_reason_id !== undefined && loan_reason_id !== null ? parseInt(loan_reason_id, 10) : null;
    const updateResult = await pool.query(
      `UPDATE loans SET principal_amount = $1, interest_rate = $2, duration_months = $3, due_date = $4,
        principal_amount_plus_interest = $5, monthly_payment = $6, updated_at = CURRENT_TIMESTAMP, start_date = $7, status = $8,
        loan_reason_id = COALESCE($10, loan_reason_id)
       WHERE id = $9 RETURNING *`,
      [usePrincipal, useRate, useMonths, computed_due_date, principal_amount_plus_interest, monthly_payment, start_date, targetStatus, id, Number.isFinite(reasonId) ? reasonId : null]
    );

    // Persist a note for the review; require minimal text
    const rawNote = typeof note_text === 'string' ? note_text.trim() : '';
    if (!rawNote) {
      return res.status(400).json({ error: 'A staff note is required for review.' });
    }
    const safeType = (note_type && String(note_type).trim()) || 'Staff Note';
    await pool.query(
      `INSERT INTO loan_notes (loan_id, created_by, note_text, note_type, is_internal, metadata)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, req.user.id, rawNote, safeType, is_internal === true || is_internal === 'true', JSON.stringify(metadata || {})]
    );

  // Notify client of status change to Awaiting Client, include note if present
  try {
      const { sendLoanStatusChangeNotification } = require('../notifications/loanStatusChangeNotification');
      await sendLoanStatusChangeNotification({
        loanId: id,
        oldStatus: currentStatus,
        newStatus: targetStatus,
    note: rawNote || (appType === 'Walk-in'
          ? 'Additional details were requested by staff. We will contact you if needed.'
          : 'Additional details are required for your loan. Please review the note in your account.')
      });
    } catch (e) {
      console.error('Client status email (Awaiting Client) failed:', e.message);
    }

    req.audit = { userId: req.user.id, action: 'Staff Reviewed and Resubmitted Loan', entityType: 'Loan', entityId: id, details: { updatedFields: { principal_amount: usePrincipal, interest_rate: useRate, duration_months: useMonths }, status: 'Awaiting Client' } };
    auditTrail(req, res, () => res.json({ message: 'Loan updated and resubmitted to client', loan: updateResult.rows[0] }));
  } catch (error) {
    console.error('Error in staff-review:', error);
    res.status(500).json({ error: 'Failed to process staff review' });
  }
});

// Simple loan creation without documents
router.post('/add-loans', authenticate, (req, res, next) => {
  // Allow staff/admin (ManageLoans) or clients (SignDocuments or ViewProfile)
  const allowed = req.user.permissions?.includes('EditLoan') || req.user.permissions?.includes('ManageLoans') || req.user.permissions?.includes('SignDocuments') || req.user.permissions?.includes('ViewProfile');
  if (!allowed) {
    return res.status(403).json({ error: 'Access denied' });
  }
  next();
}, loanUpload.fields([
  { name: 'bankStatement', maxCount: 1 },
  { name: 'payslip', maxCount: 1 },
  { name: 'clientPhoto', maxCount: 1 }
]), async (req, res) => {
  try {
  await ensureApplicationTypeColumn();
  // Log upload summary for debugging
  logUploadSummary(req);
    const {
      client_id,
      principal_amount,
      interest_rate,
      duration_months,
      monthly_payment,
      start_date,
      due_date,
      principal_amount_plus_interest,
      contract_url, // <-- contract file path from frontend
      application_type,
      loan_reason_id
    } = req.body;

    // Basic validation and parsing
    const parsedClientId = client_id ? parseInt(client_id, 10) : null;
    if (!parsedClientId || isNaN(parsedClientId)) {
      return res.status(400).json({ error: 'Invalid or missing client_id' });
    }
    const parsedPrincipal = principal_amount ? parseFloat(principal_amount) : null;
    const parsedInterest = interest_rate ? parseFloat(interest_rate) : null;
    const parsedDuration = duration_months ? parseInt(duration_months, 10) : null;
    const parsedMonthly = monthly_payment ? parseFloat(monthly_payment) : null;

    if (parsedPrincipal === null || isNaN(parsedPrincipal) || parsedInterest === null || isNaN(parsedInterest) || parsedDuration === null || isNaN(parsedDuration) || parsedMonthly === null || isNaN(parsedMonthly)) {
      return res.status(400).json({ error: 'Missing or invalid numeric loan fields' });
    }

  // Block creation if client has any loan not in Paid Off, Rejected or Cancelled
    try {
    const existing = await pool.query(
        `SELECT id, status FROM loans
     WHERE client_id = $1 AND status NOT IN ('Paid Off','Rejected','Cancelled')
         ORDER BY updated_at DESC NULLS LAST, created_at DESC
         LIMIT 1`,
      [parsedClientId]
      );
      if (existing.rows.length > 0) {
        const s = existing.rows[0].status;
        return res.status(400).json({
      error: `This client already has a loan in status '${s}'. New applications are only allowed when all prior loans are Paid Off, Rejected or Cancelled.`
        });
      }
    } catch (e) {
      // If the check fails unexpectedly, continue to avoid blocking but log it
      console.warn('Pre-check existing loans failed:', e.message);
    }

    // Create the loan first
    const appType = application_type && (application_type === 'Online' || application_type === 'Walk-in')
      ? application_type
      : 'Online';

    const reasonId = loan_reason_id !== undefined && loan_reason_id !== null ? parseInt(loan_reason_id, 10) : null;
    const loanResult = await pool.query(
      `INSERT INTO loans (client_id, principal_amount, interest_rate, duration_months, monthly_payment, start_date, due_date, status, principal_amount_plus_interest, application_type, loan_reason_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [parsedClientId, parsedPrincipal, parsedInterest, parsedDuration, parsedMonthly, start_date, due_date, 'Pending', principal_amount_plus_interest, appType, Number.isFinite(reasonId) ? reasonId : null]
    );

    const loan = loanResult.rows[0];

    // Insert contract document if contract_url is provided - use parsedClientId
    if (contract_url && req.files && req.files.contract) {
      const contractFile = req.files.contract[0];
      await pool.query(
        `INSERT INTO documents (client_id, loan_id, document_type, file_path, file_data, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (loan_id, document_type) DO UPDATE SET file_path = EXCLUDED.file_path, file_data = EXCLUDED.file_data, created_at = NOW()`,
        [parsedClientId, loan.id, 'Signed Contract', contract_url, contractFile.buffer]
      );
    }

    // Handle document uploads if files are provided
    if (req.files) {
      if (req.files.bankStatement) {
        const bankStatement = req.files.bankStatement[0];
        await pool.query(
          `INSERT INTO documents (client_id, loan_id, document_type, file_path, file_data, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [parsedClientId, loan.id, 'Bank Statement', bankStatement.originalname, bankStatement.buffer]
        );
      }
      if (req.files.payslip) {
        const payslip = req.files.payslip[0];
        await pool.query(
          `INSERT INTO documents (client_id, loan_id, document_type, file_path, file_data, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [parsedClientId, loan.id, 'Payslip', payslip.originalname, payslip.buffer]
        );
      }
      if (req.files.clientPhoto) {
        const clientPhoto = req.files.clientPhoto[0];
        await pool.query(
          `INSERT INTO documents (client_id, loan_id, document_type, file_path, file_data, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [parsedClientId, loan.id, 'Online Client Photo', clientPhoto.originalname, clientPhoto.buffer]
        );
  // debug removed
      }
    }

    req.audit = { userId: req.user.id, action: 'Loan Created', entityType: 'Loan', entityId: loan.id };
    
    // Send email notification to client when an online loan is created by staff (delegated to notification module)
    if (appType === 'Online') {
      try {
        const { sendNewLoanReadyNotification } = require('../notifications/newLoanReadyNotification');
        await sendNewLoanReadyNotification({
          clientId: parsedClientId,
          loan,
          principal: parsedPrincipal,
          interest: parsedInterest,
          duration: parsedDuration,
          monthly: parsedMonthly
        });
      } catch (emailError) {
        console.error('Failed to send loan creation email:', emailError);
      }
    }
    
    auditTrail(req, res, () => res.status(201).json({ message: 'Loan created successfully', loan }));
  } catch (error) {
    console.error('Error creating loan:', error);
    res.status(500).json({ message: 'Error creating loan' });
  }
});


module.exports = router;