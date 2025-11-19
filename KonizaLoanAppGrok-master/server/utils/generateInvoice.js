const PDFDocument = require('pdfkit');
const streamBuffers = require('stream-buffers');
const pool = require('../config/db');
const { getLogoFiles, getCompanyDetails } = require('./logoHelper');

function formatCurrency(n) {
  const num = Number(n || 0);
  return `N$${num.toFixed(2)}`;
}

async function getCompany() {
  // Retain legacy function but include bank details for invoices
  const res = await pool.query('SELECT company_name, address, phone_number, email, bank_name, branch_code, account_number, account_type FROM company_config WHERE id = 1');
  return res.rows[0] || { company_name: 'Your Company', phone_number: '', email: '' };
}

/**
 * Generate an invoice PDF for a loan approval. Returns Buffer and optionally stores in documents.
 * @param {Object} params
 * @param {Object} params.loan - loan row with pricing fields
 * @param {Object} params.client - client info row
 * @param {boolean} [params.saveToDB=true] - whether to save the invoice into documents table
 * @returns {Promise<{buffer: Buffer, documentRow?: any, filename: string}>}
 */
async function generateInvoice({ loan, client, saveToDB = true }) {
  const company = await getCompany();
  const logo = await getLogoFiles();
  const ref = `KFS-${loan.id.toString().padStart(6, '0')}`;
  const filename = `invoice_${loan.id}_${Date.now()}.pdf`;

  // Build PDF in memory
  const writableStreamBuffer = new streamBuffers.WritableStreamBuffer({ initialSize: 100 * 1024, incrementAmount: 10 * 1024 });
  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  doc.pipe(writableStreamBuffer);

  // Header with logo (if available)
  if (logo?.buffer) {
    try {
      // pdfkit can embed PNG and JPEG buffers; SVG is not supported by pdfkit
      if ((logo.mime || '').includes('png') || (logo.mime || '').includes('jpeg') || (logo.mime || '').includes('jpg')) {
        const img = logo.buffer;
        doc.image(img, { fit: [120, 60] });
      }
    } catch (e) { /* ignore logo draw errors */ }
  } else if (logo?.path) {
    try {
      doc.image(logo.path, { fit: [120, 60] });
    } catch (e) { /* ignore */ }
  }

  doc.moveUp(0.5);
  doc.font('Helvetica-Bold').fontSize(20).text(company.company_name || 'Your Company', { align: 'left' });
  doc.moveDown(0.25);
  doc.font('Helvetica').fontSize(10).text(company.address || '', { continued: false });
  doc.text(`${company.phone_number || ''} | ${company.email || ''}`);
  doc.moveDown(1);

  doc.font('Helvetica-Bold').fontSize(16).text('Invoice', { align: 'right' });
  doc.font('Helvetica').fontSize(10).text(`Date: ${new Date().toLocaleDateString()}`, { align: 'right' });
  doc.text(`Invoice Ref: ${ref}`, { align: 'right' });
  doc.moveDown(1);

  // Bill To
  const clientName = [client.first_name, client.middle_name, client.last_name].filter(Boolean).join(' ');
  doc.font('Helvetica-Bold').text('Bill To:');
  doc.font('Helvetica').text(clientName || 'Client');
  if (client.residential_address) doc.text(client.residential_address);
  if (client.email) doc.text(client.email);
  if (client.phone_number) doc.text(client.phone_number);
  doc.moveDown(1);

  // Loan details
  const principal = Number(loan.principal_amount || 0);
  const rate = Number(loan.interest_rate || 0);
  const interestAmount = principal * rate / 100;
  const totalRepayable = Number(loan.principal_amount_plus_interest ?? (principal + interestAmount));
  const monthly = Number(loan.monthly_payment || (totalRepayable / Number(loan.duration_months || 1)));

  const tableTop = doc.y;
  const leftX = doc.page.margins.left;
  const rightX = doc.page.width - doc.page.margins.right;

  function row(label, value) {
    doc.font('Helvetica-Bold').text(label, leftX, doc.y, { continued: true });
    doc.font('Helvetica').text(String(value), { align: 'right' });
  }

  row('Loan Reference:', ref);
  row('Principal:', formatCurrency(principal));
  row('Interest Rate:', `${rate}%`);
  row('Total Repayable:', formatCurrency(totalRepayable));
  row('Monthly Instalment:', formatCurrency(monthly));
  if (loan.start_date) row('First Instalment Date:', new Date(loan.start_date).toLocaleDateString());
  if (loan.due_date) row('Final Instalment Date:', new Date(loan.due_date).toLocaleDateString());
  row('Number of Instalments:', loan.duration_months || 1);

  doc.moveDown(1);
  doc.font('Helvetica-Oblique').fontSize(9).text('Note: Please ensure sufficient funds are available on the due date for debit order processing.');
  doc.moveDown(0.5);
  doc.font('Helvetica-Oblique').fontSize(9).text('Overdue penalties are charged at 5% per month on the outstanding amount, applied for up to three (3) months when overdue.');

  // Company banking details section
  doc.moveDown(1.5);
  doc.font('Helvetica-Bold').fontSize(12).text('Payment Information');
  doc.moveDown(0.5);
  const bankLines = [
    company.bank_name ? `Bank: ${company.bank_name}` : null,
    company.branch_code ? `Branch Code: ${company.branch_code}` : null,
    company.account_number ? `Account Number: ${company.account_number}` : null,
    company.account_type ? `Account Type: ${company.account_type}` : null,
  ].filter(Boolean);
  if (bankLines.length) {
    doc.font('Helvetica').fontSize(10);
    bankLines.forEach(line => doc.text(line));
  } else {
    doc.font('Helvetica').fontSize(10).text('Payment details will be provided upon request.');
  }

  // Footer
  doc.moveDown(4);
  doc.font('Helvetica').fontSize(9).text(`Thank you for choosing ${company.company_name || 'our company'}.`);

  doc.end();

  const buffer = await new Promise((resolve, reject) => {
    doc.on('finish', () => resolve(writableStreamBuffer.getContents()));
    doc.on('error', reject);
  });

  if (!buffer) {
    return { buffer: Buffer.alloc(0), filename };
  }

  let documentRow;
  if (saveToDB) {
    const result = await pool.query(
      `INSERT INTO documents (loan_id, client_id, document_type, file_path, file_data, uploaded_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (loan_id, document_type)
       DO UPDATE SET file_path = EXCLUDED.file_path, file_data = EXCLUDED.file_data, updated_at = NOW()
       RETURNING *`,
      [loan.id, loan.client_id, 'Invoice', filename, buffer]
    );
    documentRow = result.rows[0];
  }

  return { buffer, documentRow, filename };
}

module.exports = { generateInvoice };
