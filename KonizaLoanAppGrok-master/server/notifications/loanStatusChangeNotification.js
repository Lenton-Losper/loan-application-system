// Sends an email to the client whenever a loan status changes
// Usage: await sendLoanStatusChangeNotification({ loanId, oldStatus, newStatus, note })

const pool = require('../config/db');
const { sendMail } = require('../utils/mailer');
const { loanStatusChangeTemplate } = require('../utils/emailTemplates');

function makeReference(loanId) {
  return `KFS-${loanId.toString().padStart(6, '0')}`;
}

async function getClientByLoan(loanId) {
  const res = await pool.query(
    `SELECT 
        cp.email, 
        TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS full_name,
        u.email AS user_email
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       JOIN users u ON u.id = cp.user_id
      WHERE l.id = $1`,
    [loanId]
  );
  return res.rows[0];
}

async function sendLoanStatusChangeNotification({ loanId, oldStatus = 'N/A', newStatus, note = null }) {
  if (!loanId || !newStatus) return;
  const client = await getClientByLoan(loanId);
  const toEmail = (client?.email && String(client.email).trim()) || (client?.user_email && String(client.user_email).trim());
  if (!toEmail) return;

  const emailData = await loanStatusChangeTemplate({
    name: client.full_name || 'Client',
  email: toEmail,
    loanId,
    loanReference: makeReference(loanId),
    oldStatus,
    newStatus,
    note
  });

  await sendMail({ to: toEmail, subject: emailData.subject, html: emailData.html, text: emailData.text });
  return { to: toEmail, subject: emailData.subject };
}

module.exports = { sendLoanStatusChangeNotification };
