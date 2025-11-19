// Sends the "New Loan Application Ready for Your Review" email notification
// Keep this module focused on building and sending the email; call it from routes.

const pool = require('../config/db');
const { sendMail } = require('../utils/mailer');
const { loanStatusChangeTemplate } = require('../utils/emailTemplates');

// Format currency NAD with thousands separators
function formatCurrency(amount) {
  return new Intl.NumberFormat('en-NA', {
    style: 'currency',
    currency: 'NAD',
    minimumFractionDigits: 2
  }).format(Number(amount || 0));
}

async function getCompanyName() {
  try {
    const companyRes = await pool.query('SELECT company_name FROM company_config WHERE id = 1');
    return companyRes.rows[0]?.company_name || 'Your Company';
  } catch {
    return 'Your Company';
  }
}

// Build and send the notification
// input: { clientId, loan, principal, interest, duration, monthly }
// loan: expects { id }
async function sendNewLoanReadyNotification({ clientId, loan, principal, interest, duration, monthly }) {
  if (!clientId || !loan?.id) return;

  // Fetch client details
  const clientResult = await pool.query(
    `SELECT cp.first_name, cp.middle_name, cp.last_name, cp.email,
            TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS full_name
     FROM client_personal_info cp
     WHERE cp.id = $1`,
    [clientId]
  );
  if (clientResult.rows.length === 0) return;

  const client = clientResult.rows[0];
  const loanReference = `KFS-${loan.id.toString().padStart(6, '0')}`;
  const companyName = await getCompanyName();

  // Base template
  const emailData = await loanStatusChangeTemplate({
    name: client.full_name || client.first_name || 'Client',
    email: client.email,
    loanId: loan.id,
    loanReference,
    oldStatus: 'N/A',
    newStatus: 'Pending',
    note: `A loan application has been created for you with the following details:\n\n` +
          `Loan Amount: ${formatCurrency(principal)}\n` +
          `Interest Rate: ${Number(interest)}%\n` +
          `Duration: ${Number(duration)} month(s)\n` +
          `Monthly Payment: ${formatCurrency(monthly)}`
  });

  // Inject Important Next Steps right before the "You can view..." line
  const nextStepsHTML = `
    <div style="margin: 20px 0; padding: 15px; background-color: #e8f4fd; border-radius: 4px; border-left: 4px solid #0070D0;">
      <p style="margin: 0 0 10px 0; font-weight: bold; color: #0070D0;">Important Next Steps:</p>
      <ol style="margin: 0; padding-left: 25px;">
        <li style="margin-bottom: 8px;">Please log in to your account to review and verify all loan details and terms.</li>
        <li style="margin-bottom: 8px;">Fill in the required reference information (two personal references with contact details).</li>
        <li style="margin-bottom: 8px;">Upload any missing required documents (ID, bank statements, payslips).</li>
  <li style="margin-bottom: 8px;">Take a clear photo of yourself holding your ID and upload it under Documents.</li>
  <li style="margin-bottom: 8px;">Sign the loan agreement electronically.</li>
      </ol>
      <p style="margin: 10px 0 0 0; font-weight: bold;">Your loan cannot be processed until all requirements are completed. If you have any questions, please contact our customer service team.</p>
    </div>
  `;

  emailData.html = emailData.html.replace(
    /(<p[^>]*>\s*)You can view the complete details of your loan by logging into your account\./i,
    `${nextStepsHTML}$1You can view the complete details of your loan by logging into your account.`
  );

  const nextStepsText = `\n\nImportant Next Steps:\n1. Please log in to your account to review and verify all loan details and terms.\n2. Fill in the required reference information (two personal references with contact details).\n3. Upload any missing required documents (ID, bank statements, payslips).\n4. Take a clear photo of yourself holding your ID and upload it under Documents.\n5. Sign the loan agreement electronically.\n\nYour loan cannot be processed until all requirements are completed. If you have any questions, please contact our customer service team.`;
  emailData.text = emailData.text.replace(
    /You can view the complete details of your loan by logging into your account\./i,
    nextStepsText + '\nYou can view the complete details of your loan by logging into your account.'
  );

  emailData.subject = `New Loan Application Ready for Your Review - ${companyName}`;

  await sendMail({
    to: client.email,
    subject: emailData.subject,
    html: emailData.html,
    text: emailData.text
  });

  return { to: client.email, subject: emailData.subject };
}

module.exports = { sendNewLoanReadyNotification };
