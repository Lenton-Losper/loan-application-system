// Sends a staff notification when a client has reviewed and signed the contract (online flow)
// Destination: company email address from company_config

const pool = require('../config/db');
const { sendMail } = require('../utils/mailer');

async function getCompany() {
  const res = await pool.query('SELECT company_name, email, phone_number FROM company_config WHERE id = 1');
  const row = res.rows[0] || {};
  // Fallback to environment email if DB email missing (previous behavior)
  if (!row.email && process.env.EMAIL_FROM) {
    row.email = process.env.EMAIL_FROM;
  }
  return row;
}

function makeReference(loanId) {
  return `KFS-${loanId.toString().padStart(6, '0')}`;
}

async function fetchLoanContext(loanId) {
  const loanRes = await pool.query(
    `SELECT l.*, 
            TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS client_name,
            cp.email AS client_email
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
      WHERE l.id = $1`,
    [loanId]
  );
  if (!loanRes.rows.length) return null;
  return loanRes.rows[0];
}

async function sendClientSignedStaffNotification({ loanId }) {
  if (!loanId) return;
  const company = await getCompany();
  const ctx = await fetchLoanContext(loanId);
  if (!ctx) return;

  const ref = makeReference(loanId);
  const subject = `Client Signed Loan ${ref} - Awaiting Staff Review`;

  // Derive a web URL from the company email's domain if present
  // Prefer configured CLIENT_URL/APP_URL/SERVER_URL if available; otherwise fall back to email domain
  const envBase = (process.env.CLIENT_URL || process.env.APP_URL || process.env.SERVER_URL || '').trim().replace(/\/$/, '');
  const domain = (company.email && company.email.includes('@')) ? company.email.split('@')[1] : '';
  const websiteUrl = envBase || (domain ? `https://www.${domain}` : 'http://localhost:3000');

  const html = `
    <div style="background:#f6f8fa;padding:20px 0;font-family:Arial, Helvetica, sans-serif;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
        <div style="background:#0d6efd;color:#fff;padding:20px;text-align:center;">
          <h2 style="margin:0;font-size:20px;">Client Signed Contract</h2>
        </div>
        <div style="padding:24px;color:#111827;">
          <p style="margin:0 0 12px 0;">Hello ${company.company_name} Team,</p>
          <p style="margin:0 0 16px 0;">The client has reviewed and signed the loan agreement. Details below:</p>
          <div style="background:#f3f4f6;border-left:4px solid #0d6efd;padding:12px 16px;margin:16px 0;">
            <p style="margin:0 0 6px 0;"><strong>Loan Reference:</strong> ${ref}</p>
            <p style="margin:0 0 6px 0;"><strong>Client:</strong> ${ctx.client_name || 'Client'}</p>
            <p style="margin:0 0 6px 0;"><strong>Status:</strong> ${ctx.status || 'Awaiting Staff'}</p>
            <p style="margin:0;"><strong>Signed At:</strong> ${new Date().toLocaleString()}</p>
          </div>
          <p style="margin:0 0 16px 0;">Please log in to the staff dashboard to review and complete the processing.</p>
          <div style="text-align:center;margin:24px 0;">
            <a href="${websiteUrl}/login" style="display:inline-block;background:#0d6efd;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:bold;">Open Dashboard</a>
          </div>
          <p style="margin:0;color:#374151;">If you need further details, you can search by the reference <strong>${ref}</strong>.</p>
        </div>
        <div style="padding:12px 16px;text-align:center;color:#6b7280;font-size:12px;border-top:1px solid #e5e7eb;">
          <p style="margin:0;">© ${new Date().getFullYear()} ${company.company_name}. All rights reserved.</p>
        </div>
      </div>
    </div>`;

  const text = `Client Signed Contract\n\nLoan Reference: ${ref}\nClient: ${ctx.client_name || 'Client'}\nStatus: ${ctx.status || 'Awaiting Staff'}\n\nPlease log in to the staff dashboard to review and complete the processing.\nDashboard: ${websiteUrl}/login`;

  await sendMail({ to: company.email, subject, html, text });
  return { to: company.email, subject };
}

module.exports = { sendClientSignedStaffNotification };
