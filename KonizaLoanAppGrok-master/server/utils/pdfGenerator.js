const PDFDocument = require('pdfkit');
const fs = require('fs');

async function generateConsolidatedDocument(clientId, loanId, contracts = {}) {
  const doc = new PDFDocument();
  const path = `uploads/documents/loan_contract_${clientId}_${loanId || Date.now()}.pdf`;
  doc.pipe(fs.createWriteStream(path));
  doc.text(contracts.loanAgreement || 'Loan Agreement Content');
  doc.text(contracts.clientConsent || 'Client Consent Content');
  doc.text(contracts.debitOrder || 'Debit Order Content');
  doc.end();
  return path;
}

module.exports = { generateConsolidatedDocument };