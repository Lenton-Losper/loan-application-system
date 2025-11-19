const pool = require('../config/db');
const { sendMail, transporter } = require('../utils/mailer');
const generateContract = require('../utils/generateContract');
const { generateInvoice } = require('../utils/generateInvoice');
const { loanStatusChangeTemplate } = require('../utils/emailTemplates');

function ref(loanId) { return `KFS-${loanId.toString().padStart(6, '0')}`; }

async function getClientByLoan(loanId) {
  const res = await pool.query(
    `SELECT 
        cp.*,
        l.*,
        u.email AS user_email,
        TRIM(CONCAT_WS(' ', cp.first_name, cp.middle_name, cp.last_name)) AS full_name
       FROM loans l
       JOIN client_personal_info cp ON l.client_id = cp.id
       JOIN users u ON u.id = cp.user_id
      WHERE l.id = $1`,
    [loanId]
  );
  if (!res.rows.length) return null;
  const row = res.rows[0];
  return { client: row, loan: row };
}

async function getCompanyName() {
  try {
    const r = await pool.query('SELECT company_name FROM company_config WHERE id = 1');
    return r.rows[0]?.company_name || 'Your Company';
  } catch {
    return 'Your Company';
  }
}

/**
 * Sends the Approved notification with contract and invoice attached
 */
async function sendLoanApprovedNotification({ loanId }) {
  if (!loanId) return;
  const ctx = await getClientByLoan(loanId);
  if (!ctx) return;
  const { client, loan } = ctx;
  const toEmail = (client.email && String(client.email).trim()) || (client.user_email && String(client.user_email).trim());
  if (!toEmail) return;

  // Build base email content from template
  const emailData = await loanStatusChangeTemplate({
  name: client.full_name || [client.first_name, client.middle_name, client.last_name].filter(Boolean).join(' ') || 'Client',
  email: toEmail,
    loanId,
    loanReference: ref(loanId),
    oldStatus: 'Pending',
    newStatus: 'Approved',
    note: 'Congratulations! Your loan has been approved. Please find your signed contract and invoice attached for your records.'
  });
  // Force subject to requested format
  const companyName = await getCompanyName();
  emailData.subject = `Congratulations! Your ${companyName} Loan #${ref(loanId)} Has Been Approved`;
  // subject already set by template and company

  // Ensure contract exists and fetch buffer
  let contractBuffer, contractFilename;
  try {
    const contractDoc = await pool.query("SELECT id, file_data, file_path FROM documents WHERE loan_id = $1 AND document_type = 'Signed Contract'", [loanId]);
    if (contractDoc.rows.length && contractDoc.rows[0].file_data) {
      contractBuffer = contractDoc.rows[0].file_data;
      contractFilename = contractDoc.rows[0].file_path || `loan_contract_${loanId}.pdf`;
    } else {
      // If not present (edge-case), regenerate via generateContract using available data
      const sigRes = await pool.query('SELECT * FROM loan_signatures WHERE loan_id = $1', [loanId]);
      const sig = sigRes.rows[0] || {};
      const initials = {
        borrowerInitials: sig.borrower_initials,
        lenderInitials: sig.lender_initials,
        witness1Initials: sig.witness1_initials,
        witness2Initials: sig.witness2_initials,
      };
      const docRow = await generateContract({
        loanData: loan,
        clientData: {
          first_name: client.first_name,
          middle_name: client.middle_name,
          last_name: client.last_name,
          id_passport_no: client.id_passport_no,
          residential_address: client.residential_address,
          phone_number: client.phone_number,
          email: client.email,
          postal_address: client.postal_address,
          marital_status: client.marital_status,
          occupation: client.occupation,
          employer_phone: client.employer_phone,
          employer_name: client.employer_name,
          employer_address: client.employer_address,
          payslip_number: client.payslip_number,
          bank_name: client.bank_name,
          branch_code: client.branch_code,
          account_number: client.account_number,
          account_type: client.account_type,
          reference1_name: sig.references_json?.reference1_name || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference1_name : undefined),
          reference1_tel: sig.references_json?.reference1_tel || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference1_tel : undefined),
          reference2_name: sig.references_json?.reference2_name || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference2_name : undefined),
          reference2_tel: sig.references_json?.reference2_tel || (typeof sig.references_json === 'string' ? JSON.parse(sig.references_json).reference2_tel : undefined),
        },
        signature: sig.borrower_signature,
        lenderSignature: sig.lender_signature,
        witness1Signature: sig.witness1_signature,
        witness2Signature: sig.witness2_signature,
        borrowerLocation: 'Windhoek',
        lenderLocation: 'Windhoek',
        initials
      });
      contractBuffer = docRow.file_data;
      contractFilename = docRow.file_path || `loan_contract_${loanId}.pdf`;
    }
  } catch (err) {
    // silent failure; we'll proceed without contract if needed
  }

  // Generate or fetch invoice
  let invoiceBuffer, invoiceFilename;
  try {
    const invDoc = await pool.query("SELECT id, file_data, file_path FROM documents WHERE loan_id = $1 AND document_type = 'Invoice'", [loanId]);
    if (invDoc.rows.length && invDoc.rows[0].file_data) {
      invoiceBuffer = invDoc.rows[0].file_data;
      invoiceFilename = invDoc.rows[0].file_path || `invoice_${loanId}.pdf`;
    } else {
      // Generate invoice but do not save to documents
      const timeoutMs = Number(process.env.INVOICE_GEN_TIMEOUT_MS || 12000);
      const invResult = await Promise.race([
        generateInvoice({ loan, client, saveToDB: false }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Invoice generation timeout')), timeoutMs))
      ]);
      const { buffer, filename } = invResult || {};
      invoiceBuffer = buffer;
      invoiceFilename = filename;
    }
  } catch (err) {
    // proceed without invoice attachment
  }

  const attachments = [];
  if (contractBuffer) attachments.push({ filename: contractFilename, content: contractBuffer, contentType: 'application/pdf' });
  if (invoiceBuffer) attachments.push({ filename: invoiceFilename, content: invoiceBuffer, contentType: 'application/pdf' });

  try {
    // Use transporter directly for a simpler send path (no inline branding) to avoid any potential conflicts
    const fromAddr = (process.env.EMAIL_USER || process.env.EMAIL_FROM || '').trim();
    const mailOptions = {
      from: `${companyName} <${fromAddr || 'no-reply@localhost'}>`,
      to: toEmail,
      subject: emailData.subject,
      html: emailData.html,
      text: emailData.text,
      attachments
    };
    const info = await transporter.sendMail(mailOptions);
    // optionally return info for upstream
  } catch (err) {
    // As an additional attempt, use the wrapper (adds signature/branding)
    try {
      const info2 = await sendMail({
        to: toEmail,
        subject: emailData.subject,
        html: emailData.html,
        text: emailData.text,
        attachments
      });
    } catch (err2) {
      throw err2;
    }
  }
  return { to: toEmail, subject: emailData.subject, attachments: attachments.map(a => a.filename) };
}

module.exports = { sendLoanApprovedNotification };
