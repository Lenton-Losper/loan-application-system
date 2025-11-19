const fs = require('fs');
const PDFDocument = require('pdfkit');
const pool = require('./config/db');

const generateConsolidatedDocument = async (clientId, loanId) => {
  const doc = new PDFDocument();
  const stream = fs.createWriteStream(`uploads/consolidated-${clientId}-${loanId}.pdf`);
  doc.pipe(stream);

  const client = await pool.query('SELECT * FROM clients WHERE id = $1', [clientId]);
  const loan = await pool.query('SELECT * FROM loans WHERE id = $1', [loanId]);
  const signatures = await pool.query('SELECT * FROM signatures WHERE client_id = $1 AND loan_id = $2', [clientId, loanId]);
  const config = await pool.query('SELECT * FROM company_config WHERE id = 1');

  const clientData = client.rows[0];
  const loanData = loan.rows[0];
  const company = config.rows[0];

  // Header
  if (company.logo_path) doc.image(company.logo_path, { width: 100, align: 'center' });
  doc.fontSize(16).text(company.company_name, { align: 'center' });
  doc.fontSize(12).text(company.address, { align: 'center' });
  doc.text(company.phone_number, { align: 'center' });
  doc.text(company.email, { align: 'center' });
  doc.moveDown();

  // Debit Order Consent
  doc.fontSize(14).text('Debit Order Consent Agreement');
  doc.fontSize(12).text(`I, ${clientData.full_name}, hereby grant consent to ${company.company_name}, located at ${company.address}, as follows:`);
  doc.text(`1. I authorise ${company.company_name} to deduct an amount of N$${loanData.monthly_payment} monthly via debit order from my account on the 1st of each month for ${loanData.duration_months} months, starting from ${loanData.start_date}.`);
  doc.text(`2. If the debit order deduction fails, I consent to ${company.company_name} attempting a withdrawal from my account at any time thereafter until the outstanding amount is collected.`);
  doc.moveDown();
  doc.text('Client Banking Details');
  doc.text(`Bank Name: ${clientData.bank_name}`);
  doc.text(`Branch Code: ${clientData.branch_code}`);
  doc.text(`Account Number: ${clientData.account_number}`);
  doc.text(`Account Type: ${clientData.account_type}`);
  doc.moveDown();
  doc.text('Client');
  doc.text(`Full Name: ${clientData.full_name}`);
  const debitSig = signatures.rows.find(s => s.form_type === 'Debit Order Consent');
  if (debitSig?.signature_path) doc.image(debitSig.signature_path, { width: 100 });
  doc.text(`Date: ${new Date().toLocaleDateString()}`);
  doc.moveDown();
  doc.text(`Acknowledged by ${company.company_name}`);
  doc.text(`Name: ${company.company_name}`);
  doc.text('Signature: ___________________________');
  doc.text(`Date: ${new Date().toLocaleDateString()}`);
  doc.addPage();

  // Client Information Consent
  doc.fontSize(14).text('Client Information Consent Agreement');
  doc.fontSize(12).text(`I, ${clientData.full_name}, hereby grant consent to ${company.company_name}, located at ${company.address}, as follows:`);
  doc.text(`1. I authorise ${company.company_name} to collect, process, and store my personal information.`);
  doc.text(`2. I consent to ${company.company_name} sharing my personal information with third parties as necessary.`);
  doc.text(`3. I understand that my personal information will be handled confidentially.`);
  doc.text(`4. This consent remains valid until revoked by me in writing.`);
  doc.moveDown();
  doc.text('Client');
  doc.text(`Full Name: ${clientData.full_name}`);
  const infoSig = signatures.rows.find(s => s.form_type === 'Client Information Consent');
  if (infoSig?.signature_path) doc.image(infoSig.signature_path, { width: 100 });
  doc.text(`Date: ${new Date().toLocaleDateString()}`);
  doc.moveDown();
  doc.text(`Acknowledged by ${company.company_name}`);
  doc.text(`Name: ${company.company_name}`);
  doc.text('Signature: ___________________________');
  doc.text(`Date: ${new Date().toLocaleDateString()}`);
  doc.addPage();

  // Loan Agreement
  doc.fontSize(14).text('Loan Agreement');
  doc.fontSize(12).text(`Entered into between ${company.company_name} ("The Lender") and`);
  doc.text(`Borrower: ${clientData.full_name}`);
  doc.text(`ID/Passport No: ${clientData.id_passport_no}`);
  doc.text(`Amount: N$${loanData.amount}`);
  doc.text(`Interest Rate: ${loanData.interest_rate}%`);
  doc.text(`Duration: ${loanData.duration_months} months`);
  doc.moveDown();
  doc.text('Client');
  doc.text(`Full Name: ${clientData.full_name}`);
  const loanSig = signatures.rows.find(s => s.form_type === 'Loan Agreement');
  if (loanSig?.signature_path) doc.image(loanSig.signature_path, { width: 100 });
  doc.text(`Date: ${new Date().toLocaleDateString()}`);
  doc.moveDown();
  doc.text(`Acknowledged by ${company.company_name}`);
  doc.text(`Name: ${company.company_name}`);
  doc.text('Signature: ___________________________');
  doc.text(`Date: ${new Date().toLocaleDateString()}`);

  doc.end();
  return `uploads/consolidated-${clientId}-${loanId}.pdf`;
};

module.exports = { generateConsolidatedDocument };