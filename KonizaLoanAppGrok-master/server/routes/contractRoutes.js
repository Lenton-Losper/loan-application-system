const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { authenticate } = require('../middleware/auth');
const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const pool = require('../config/db');
const { Buffer } = require('buffer');
const { getCompanyDetails } = require('../utils/logoHelper');

/**
 * Generate a contract PDF
 * @route POST /api/generate-contract
 * @access Private
 */
router.post('/generate-contract', authenticate, async (req, res) => {
  return res.status(410).json({
    error: 'Deprecated endpoint. Contracts are generated upon loan approval and stored in the database.'
  });
});

// Helper function to add content to the PDF (matches ContractPreview)
async function addContractContent(
  doc,
  loanData,
  clientData,
  signature,
  lenderSignature,
  witness1Signature,
  witness2Signature,
  signatureLocations,
  contractsDir,
  initials = {}
) {
  const company = await getCompanyDetails();
  const margin = 50;

  // --- Helper to draw initials on every page ---
  function drawInitialsOnAllPages(doc, initials, contractsDir) {
    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);
      let x = doc.page.width - 180; // right margin
      let y = doc.page.height - 50; // bottom margin
      let offset = 0;
      // Draw each initials image if present, spaced horizontally
      [
        { img: initials.borrowerInitials, label: 'Borrower' },
        { img: initials.lenderInitials, label: 'Lender' },
        { img: initials.witness1Initials, label: 'Witness1' },
        { img: initials.witness2Initials, label: 'Witness2' }
      ].forEach(({ img }, idx) => {
        if (img) {
          try {
            const base64 = img.split(',')[1];
            const buf = Buffer.from(base64, 'base64');
            const tempPath = path.join(contractsDir, `temp_initials_${idx}_${Date.now()}.png`);
            fs.writeFileSync(tempPath, buf);
            doc.image(tempPath, x + offset, y, { width: 35, height: 20 });
            fs.unlinkSync(tempPath);
            offset += 40;
          } catch (e) {}
        }
      });
    }
  }

  // Header
  doc.fontSize(24)
    .font('Helvetica-Bold')
    .text('LOAN AGREEMENT', { align: 'center' })
    .fontSize(12)
    .moveDown(1);

  // Date
  const currentDate = new Date();
  doc.text(`Date: ${currentDate.toLocaleDateString()}`, { align: 'center' })
    .moveDown(2);

  // Parties
  doc.font('Helvetica')
    .text('This Loan Agreement ("Agreement") is entered into between:', { align: 'center' })
    .moveDown(1);

  // Lender
  doc.font('Helvetica-Bold')
    .text('LENDER:', { align: 'center' })
    .font('Helvetica');
  doc.text(company.company_name || 'Lender', { align: 'center' });
  if (company.address) doc.text(company.address, { align: 'center' });
  if (company.email) doc.text(`Email: ${company.email}`, { align: 'center' });
  if (company.phone_number) doc.text(`Tel: ${company.phone_number}`, { align: 'center' });
  doc.moveDown(1);
 doc.font('Helvetica')
    .text('AND', { align: 'center' })
    .moveDown(1);
  // Borrower
  doc.font('Helvetica-Bold')
    .text('BORROWER:', { align: 'center' })
    .font('Helvetica')
    .text(`${clientData.first_name} ${clientData.middle_name || ''} ${clientData.last_name}`, { align: 'center' })
    .text(`ID/Passport No: ${clientData.id_passport_no}`, { align: 'center' })
    .text(`Address: ${clientData.residential_address}`, { align: 'center' })
    .text(`Phone: ${clientData.phone_number}`, { align: 'center' })
    .text(`Email: ${clientData.email}`, { align: 'center' })
    .text(`Postal Address: ${clientData.postal_address}`, { align: 'center' })
    .moveDown(2);

  // Start BORROWER'S PERSONAL INFORMATION on a new page
  doc.addPage();

  doc.font('Helvetica-Bold')
    .text("BORROWER'S PERSONAL INFORMATION:")
    .moveDown(0.5);

  const leftColX = 70;
  const rightColX = 350;
  const lineGap = 25;
  let yPosition = doc.y;

  const drawField = (label, value, x, width, y) => {
    doc.font('Helvetica-Bold')
      .text(label, x, y)
      .font('Helvetica');
    const valueX = x + doc.widthOfString(label) + 5;
    const fieldWidth = width - doc.widthOfString(label) - 5;
    doc.text(value || '_______________________', valueX, y);
    doc.moveTo(valueX, y + 15).lineTo(valueX + fieldWidth, y + 15).stroke();
  };

  // Personal Info
  drawField('Postal Address: ', clientData.postal_address, leftColX, 250, yPosition);
  drawField('Tel no: ', clientData.phone_number, rightColX, 220, yPosition);
  yPosition += lineGap;
  drawField('Physical Address: ', clientData.residential_address, leftColX, 500, yPosition);
  yPosition += lineGap;
  drawField('Marital Status: ', clientData.marital_status, leftColX, 250, yPosition);
  drawField('I.D./Passport No: ', clientData.id_passport_no, rightColX, 220, yPosition);
  yPosition += lineGap + 10;
  doc.moveTo(leftColX, yPosition - 5).lineTo(550, yPosition - 5).stroke();
  yPosition += 5;

  // Employment Info
  drawField('Occupation: ', clientData.occupation, leftColX, 250, yPosition);
  drawField('Employer Tel no: ', clientData.employer_phone, rightColX, 220, yPosition);
  yPosition += lineGap;
  drawField('Employer Name: ', clientData.employer_name, leftColX, 250, yPosition);
  drawField('Employer Address: ', clientData.employer_address, rightColX, 220, yPosition);
  yPosition += lineGap;
  drawField('Payslip No: ', clientData.payslip_number, leftColX, 250, yPosition);
  yPosition += lineGap + 10;
  doc.moveTo(leftColX, yPosition - 5).lineTo(550, yPosition - 5).stroke();
  yPosition += 5;

  // Bank Info
  drawField('Bank: ', clientData.bank_name, leftColX, 250, yPosition);
  drawField('Branch: ', clientData.branch_code, rightColX, 220, yPosition);
  yPosition += lineGap;
  drawField('Bank Account No: ', clientData.account_number, leftColX, 250, yPosition);
  drawField('Type of Account: ', clientData.account_type, rightColX, 220, yPosition);
  yPosition += lineGap + 10;
  doc.moveTo(leftColX, yPosition - 5).lineTo(550, yPosition - 5).stroke();
  yPosition += 10;

  // References
  doc.font('Helvetica-Bold').text('References: ', leftColX, yPosition);
  yPosition += lineGap;
  doc.text('1.', leftColX, yPosition);
  drawField('Name: ', clientData.reference1_name || '', leftColX + 20, 230, yPosition);
  drawField('Tel No: ', clientData.reference1_tel || '', rightColX, 220, yPosition);
  yPosition += lineGap;
  doc.text('2.', leftColX, yPosition);
  drawField('Name: ', clientData.reference2_name || '', leftColX + 20, 230, yPosition);
  drawField('Tel No: ', clientData.reference2_tel || '', rightColX, 220, yPosition);
  yPosition += lineGap * 1.5;

  // LOAN DETAILS Table (4 columns, left-aligned heading, fits A4 page, improved cell layout)
  doc.moveDown(1);
  // Ensure heading is at left margin
  doc.font('Helvetica-Bold').fontSize(18).text('LOAN DETAILS', margin, doc.y, { align: 'left' }).moveDown(0.5);

  const pageWidth = doc.page.width;
  const tableWidth = pageWidth - margin * 2;
  const colCount = 4;
  const colWidth = tableWidth / colCount;
  const tableTop = doc.y;
  const rowHeight = 200;
  const borderColor = '#222';

  // Column X positions
  const col1 = margin;
  const col2 = margin + colWidth;
  const col3 = margin + colWidth * 2;
  const col4 = margin + colWidth * 3;

  // Draw table borders
  doc.save()
    .lineWidth(1)
    .rect(col1, tableTop, tableWidth, rowHeight)
    .stroke(borderColor)
    .moveTo(col2, tableTop).lineTo(col2, tableTop + rowHeight).stroke(borderColor)
    .moveTo(col3, tableTop).lineTo(col3, tableTop + rowHeight).stroke(borderColor)
    .moveTo(col4, tableTop).lineTo(col4, tableTop + rowHeight).stroke(borderColor)
    .moveTo(col1, tableTop).lineTo(col4, tableTop).stroke(borderColor)
    .moveTo(col1, tableTop + rowHeight).lineTo(col4, tableTop + rowHeight).stroke(borderColor)
    .restore();

  // Column headers
  doc.font('Helvetica-Bold').fontSize(11)
    .text('LOAN AMOUNT', col1 + 8, tableTop + 8, { width: colWidth - 16 })
    .text('FINANCE CHARGES AT', col2 + 8, tableTop + 8, { width: colWidth - 16 })
    .text('TOTAL REPAYABLE', col3 + 8, tableTop + 8, { width: colWidth - 16 })
    .text('INSTALMENT AMOUNT', col4 + 8, tableTop + 8, { width: colWidth - 16 });

  // Add more space between headers and content
  const contentY = tableTop + 40;

  doc.font('Helvetica').fontSize(10)
    // Loan Amount
    .text('Paid to Borrower', col1 + 8, contentY, { width: colWidth - 16 })
    .text(`N$${Number(loanData.principal_amount).toFixed(2)}`, col1 + 8, contentY + 20, { width: colWidth - 16 })

    // Finance Charges
    .text(`${Number(loanData.interest_rate).toFixed(2)}% FIXED INTEREST RATE`, col2 + 8, contentY, { width: colWidth - 16 })
    .text('', col2 + 8, contentY + 20, { width: colWidth - 16 }) // blank line for spacing
    .text(`Interest Amount N$${(Number(loanData.principal_amount) * Number(loanData.interest_rate) / 100).toFixed(2)}`, col2 + 8, contentY + 35, { width: colWidth - 16 })

    // Total Repayable
    .text(`N$${(Number(loanData.principal_amount) + (Number(loanData.principal_amount) * Number(loanData.interest_rate) / 100)).toFixed(2)}`, col3 + 8, contentY, { width: colWidth - 16 });

  // Instalment Amount cell with extra spacing between lines
  const instalmentCell =
    `N$${Number(loanData.monthly_payment).toFixed(2)}\n\n` +
    `First Installment Date:\n${new Date(loanData.start_date).toLocaleDateString()}\n\n` +
    `Last Installment Date:\n${new Date(loanData.due_date).toLocaleDateString()}\n\n` +
    `Number of Installment: ${loanData.duration_months}\n\n` +
    `Frequency (monthly):\nMonthly`;

  doc.font('Helvetica').fontSize(10)
    .text(instalmentCell, col4 + 8, contentY, { width: colWidth - 16, lineGap: 2 });

  // Penalty row (spanning all columns)
  const penaltyTop = tableTop + rowHeight;
  const penaltyHeight = 38;
  doc.save()
    .rect(col1, penaltyTop, tableWidth, penaltyHeight)
    .stroke(borderColor)
    .restore();

  doc.font('Helvetica').fontSize(10)
    .text('Penalty interest will be charged at ', col1 + 8, penaltyTop + 8, { continued: true })
    .fillColor('blue').text('5%', { underline: true, continued: true })
    .fillColor('black').text(' per month on the outstanding amount.', { continued: false });

  doc.font('Helvetica-Oblique').fontSize(9)
    .text('(The penalty interest may not exceed 5% per month and may not be charged for a period of more than three (3) months).',
      col1 + 8, penaltyTop + 20, { width: tableWidth - 16 });

  doc.moveDown(4);

  // PERIOD OF LOAN
  doc.font('Helvetica-Bold').text('PERIOD OF LOAN').moveDown(0.5);
  doc.font('Helvetica').text(
    `The Borrower shall repay the capital amount including interest (as stated above) on or before ${new Date(loanData.due_date).toLocaleDateString()}.`
  ).moveDown(1);

  // Terms & Conditions (full text as per your requirements)
  doc.font('Helvetica-Bold').text('TERMS & CONDITIONS').moveDown(0.5);
  doc.font('Helvetica').fontSize(10)
    .text('1. Confidentiality')
    .text('The microlender may not, without the express consent of the loan applicant / borrower and apart from disclosing relevant information to a registered credit bureau, disclose any confidential information obtained in the course of a microlending transaction other than if it is required by a court order from a court with competent jurisdiction; and')
    .text('The microlender may not, without the express written consent of the loan applicant / borrower, obtain from or to disclose to a third party, other than a registered credit bureau, the loan applicant / borrower’s credit record and payment history;')
    .moveDown(0.5)
    .text('2. Legal Costs')
    .text('The microlender may not collect or attempt to collect legal costs in excess of costs allowed on a party and party scale in terms of the Magistrates’ Courts Act, 1944 (Act No. 32 of 1944) or the High Court Act, 1990 (Act No.16 of 1990);')
    .moveDown(0.5)
    .text('3. Consent to Judgment and Emolument Attachment Orders')
    .text('Any consent to judgment forms or emolument attachment orders obtained prior to the borrower defaulting, is considered void and not enforceable;')
    .moveDown(0.5)
    .text('4. Dispute Resolution')
    .text('Complaints, which cannot be resolved between the microlender and the borrower, should be referred to NAMFISA. Attached is the complaints procedure, marked “Annexure A”, which forms part of the agreement;')
    .moveDown(0.5)
    .text('5. Cooling Off')
    .text('The borrower may cancel the microlending transaction within three (3) business days after signing of the loan agreement, provided that the loan amount and pro rata finance charges in terms of section 26(2) of the Act at the rate applicable to that microlending transaction, be repaid simultaneously;')
    .moveDown(0.5)
    .text('6. Prepayment of Instalments and Principal Debt')
    .text('The borrower may make additional payments or settle the outstanding balance early in one or more payments without any penalties being levied for early settlement and that the microlender may, in such event, only stipulate for demand or receive from the borrower pro rata finance charges at the rate applicable to that microlending transaction;')
    .moveDown(0.5)
    .text('7. The Whole Contract')
    .text('No addition to or variation of the agreement shall be of any force and effect unless the change reduces the borrower’s liabilities under the agreement or the change is recorded in writing and signed by both parties; and')
    .moveDown(0.5)
    .text('8. Governing Law')
    .text('The agreement shall be governed in all respects by the laws of the Republic of Namibia.')
    .moveDown(0.5)
    .text('9. Disclosure')
    .text('9.1. The microlender must, at every licensed premises where the microlender conducts the microlending business –', { indent: 0 })
    .text('9.1.1. keep available a copy of the Microlending Act, 2018 (Act No. 7 of 2018) (“the Act”), the regulations and the standards issued under the Act which must, on request, be made available to the loan applicant or borrower for perusal. The microlender must further draw the attention of the loan applicant or borrower to section 23 of the Act, which provides for prohibited conduct of a microlender;', { indent: 20 })
    .text('9.1.2. keep available a copy of the complaint procedures as required by the standards, which must be made available to the borrower on request;', { indent: 20 })
    .text('9.1.3. keep available copies of the complaint intake forms as required by the standards, which must be made available to the borrower on request;', { indent: 20 })
    .text('9.1.4. display prominently, in the form of an A3 poster, the complaint Procedures as required by the standards;', { indent: 20 })
    .text('9.1.5. display in a form required by the standards the maximum finance charges determined by the Registrar in terms of the Usury Act; and', { indent: 20 })
    .text('9.1.6. display prominently the registration certificate of the microlender issued by NAMFISA.', { indent: 20 })
    .text('9.2. The microlender must, before the conclusion of the microlending transaction –', { indent: 0 })
    .text('9.2.1. Provide the loan applicant with a schedule in writing setting out –', { indent: 20 })
    .text('9.2.1.1. the principal debt in Namibia Dollars and cents;', { indent: 40 })
    .text('9.2.1.2. the amount of finance charges in Namibia Dollars and cents at the applicable rate over the repayment period and the elements comprising the finance charges;', { indent: 40 })
    .text('9.2.1.3. the total amount repayable in Namibia Dollars and cents at the then current interest rate, over the repayment period;', { indent: 40 })
    .text('9.2.1.4. the finance charge rate, whether this is fixed or variable and, if variable, how it may vary;', { indent: 40 })
    .text('9.2.1.5. the nature and amount of any insurance, if required, including the name of the insurer and the amount of the premiums payable;', { indent: 40 })
    .text('9.2.1.6. the penalty interest and any additional costs that would become payable in the case of default by the loan applicant and how that would be calculated;', { indent: 40 })
    .text('9.2.1.7. the instalment amount in Namibia Dollars and cents, at the then current interest rate, and the number of instalments;', { indent: 40 })
    .text('9.2.1.8. the period of the microlending transaction; and', { indent: 40 })
    .text('9.2.1.9. any other costs and expenses;', { indent: 40 })
    .text('9.2.2. explain to the loan applicant the terms and conditions of the agreement in a language which the loan applicant understands, if necessary with the assistance of an interpreter provided by the loan applicant, so as to ensure that the meaning and consequences of the agreement are understood; and', { indent: 20 })
    .text('9.2.3. allow the loan applicant an opportunity to read the agreement, or have it read to the loan applicant if he or she is illiterate.', { indent: 20 })
    .text('9.2.4. The microlender must, after the conclusion of the microlending transaction –', { indent: 20 })
    .text('9.2.4.1. provide the borrower, at no cost, with a copy of the signed loan agreement before or at the time of advancing and, if applicable, a copy of the insurance contract pertaining to the microlending transaction; and', { indent: 40 })
    .text('9.2.4.2. provide the borrower with a written or electronic statement, the frequency and the costs of which is to be as required by the standards, of his or her loan position setting out all the charges levied, all the payments made and the balance outstanding.', { indent: 40 })
    .text('9.2.5. The microlender must, at the request of the borrower, provide the borrower with a statement setting out all the charges levied, all the payments made and the balance outstanding, and may impose a charge for the provision of a duplicate copy of the statement but in no case may the charge exceed the amount per page of the statement as required by the standards.', { indent: 20 })
    .text('9.2.6. If the microlender refuses to approve a loan application based on the reason of an adverse credit record, then the name and details of the credit bureau must be provided to the loan applicant so as to enable the loan applicant to check the accuracy of the credit information held by the credit bureau.', { indent: 20 })
    .text('9.2.7. The microlender must, at least 28 days before the microlender forwards any adverse information on the borrower to a credit bureau, which information will be capable of being accessed by subscribers to the credit bureau, inform the borrower by way of a notice addressed to the chosen address of the borrower of the intention of the microlender to do so.', { indent: 20 });
  doc.fontSize(12)
    .moveDown(1);

  // Acknowledgement
  doc.font('Helvetica').text('I acknowledge that this agreement has been completed in full prior to my signature.').moveDown(1);

  // Signature location and date
  doc.text(
    `Signed at ${signatureLocations.borrowerLocation || '________________'} on this ${currentDate.getDate()} day of ${currentDate.toLocaleString('default', { month: 'long' })} 20${currentDate.getFullYear().toString().substr(-2)}.`
  ).moveDown(2);

  // Signature lines and images
  const sigStartY = doc.y;
  const sigBoxHeight = 60;
  const sigBoxWidth = 180;
  const leftX = 70;
  const rightX = 320;
  const labelYOffset = sigBoxHeight + 8;
  const containerHeight = sigBoxHeight + 30;
  const borderRadius = 8;

  // Helper to draw signature image in a container with label
  const drawSignatureContainer = (imgData, x, y, label) => {
    // Draw container
    doc.save()
      .roundedRect(x, y, sigBoxWidth, sigBoxHeight, borderRadius)
      .stroke('#888');
    // Draw signature image if present
    if (imgData) {
      try {
        const base64 = imgData.split(',')[1];
        const buf = Buffer.from(base64, 'base64');
        const tempPath = path.join(contractsDir, `temp_${label}_${Date.now()}.png`);
        fs.writeFileSync(tempPath, buf);
        doc.image(tempPath, x + 5, y + 5, { width: sigBoxWidth - 10, height: sigBoxHeight - 10 });
        fs.unlinkSync(tempPath);
      } catch (e) {}
    }
    doc.restore();
    // Draw label
    doc.font('Helvetica').fontSize(12)
      .text(`(Signature of ${label})`, x, y + labelYOffset, { width: sigBoxWidth, align: 'center' });
  };

  // Top row: Borrower & Witness 1
  drawSignatureContainer(signature, leftX, sigStartY, 'Borrower');
  drawSignatureContainer(witness1Signature, rightX, sigStartY, 'Witness 1');

  // Bottom row: Lender & Witness 2
  const sigY2 = sigStartY + containerHeight + 30;
  drawSignatureContainer(lenderSignature, leftX, sigY2, 'Lender');
  drawSignatureContainer(witness2Signature, rightX, sigY2, 'Witness 2');

  doc.moveDown(10);

  // --- Draw initials on all pages ---
  doc.flushPages && doc.flushPages(); // Ensure all pages are buffered (for pdfkit >=0.10)
  drawInitialsOnAllPages(doc, initials, contractsDir);
}

/**
 * Generate a contract PDF for an approved loan and save it
 * @route POST /api/contracts/generate
 * @access Private
 */
router.post('/contracts/generate', authenticate, async (req, res) => {
  try {
    const { loanId, clientId, clientData, loanData } = req.body;
    
    if (!loanId || !clientId || !clientData || !loanData) {
      return res.status(400).json({
        success: false,
        message: 'Missing required data: loanId, clientId, clientData, or loanData'
      });
    }

    // We'll use memory buffer instead of file stream
    const timestamp = Date.now();
    const contractFileName = `loan_agreement_${loanData.id}_${timestamp}.pdf`;
    
    // Create the PDF document in memory
    const doc = new PDFDocument({ autoFirstPage: true, margin: 50 });
    const buffers = [];
    
    // Pipe to memory buffer
    doc.on('data', buffers.push.bind(buffers));
    
    // For backward compatibility, ensure directory exists but we won't write to it
    const contractsDir = path.join(__dirname, '..', 'uploads', 'contracts');
    
    // Add content to the document using our helper function (await to ensure all async content is written before finalizing)
    await addContractContent(
      doc,
      loanData,
      clientData,
      clientData.signature,
      clientData.lenderSignature,
      clientData.witness1Signature,
      clientData.witness2Signature,
      clientData.signatureLocations,
      contractsDir,
      clientData.initials
    );
    
  // Finalize the PDF
    doc.end();
    
    // Wait for the document to be finalized
    doc.on('end', async () => {
      // Concatenate buffers to create the PDF data
      const pdfData = Buffer.concat(buffers);
      try {
        // Start a transaction
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          
          // Don't change loan status here - status changes should only happen in the loan routes
          // Store contract in documents table
          // First try to get existing contract document for this loan
          const existingDoc = await client.query(
            'SELECT id FROM documents WHERE loan_id = $1 AND document_type = $2',
            [loanId, 'Signed Contract']
          );
          
          if (existingDoc.rows.length > 0) {
            // Update existing document
            await client.query(
              'UPDATE documents SET file_path = $1, file_data = $2, updated_at = NOW() WHERE id = $3',
              [contractFileName, pdfData, existingDoc.rows[0].id]
            );
          } else {
            // Insert new document
            await client.query(
              'INSERT INTO documents (client_id, loan_id, document_type, file_path, file_data, uploaded_by, uploaded_at) VALUES ($1, $2, $3, $4, $5, $6, NOW())',
              [clientId, loanId, 'Signed Contract', contractFileName, pdfData, req.user?.id || null]
            );
          }
          
          // Log this action in the audit trail
          if (req.user) {
            const auditDetails = JSON.stringify({
              message: `Generated contract for loan ID ${loanId}`,
              contractPath: `contracts/${contractFileName}`,
              timestamp: new Date().toISOString()
            });
            
            await client.query(
              'INSERT INTO audit_trail (user_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
              [req.user.id, 'CONTRACT_GENERATED', 'Loan', loanId, auditDetails]
            );
          }
          
          await client.query('COMMIT');
        } catch (err) {
          console.error('Transaction error:', err);
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
        
        res.status(200).json({
          success: true,
          message: 'Contract generated successfully',
          contractUrl: `/uploads/contracts/${contractFileName}`
        });
      } catch (dbError) {
        console.error('Database error after contract generation:', dbError);
        return res.status(500).json({
          success: false,
          message: 'Contract was generated but database update failed'
        });
      }
    });
    
    // Handle errors in document generation
    doc.on('error', (err) => {
      console.error('Error generating PDF document:', err);
      return res.status(500).json({
        success: false,
        message: 'Error generating contract file'
      });
    });
    
  } catch (error) {
    console.error('Contract generation error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error generating contract: ' + error.message
    });
  }
});

/**
 * Check if a contract exists for a loan (HEAD request)
 * @route HEAD /api/contracts/:loanId/view
 * @access Private
 */
router.head('/contracts/:loanId/view', authenticate, async (req, res) => {
  try {
    const { loanId } = req.params;
    
    if (!loanId) {
      return res.status(400).end();
    }

    // Check if contract exists
    const result = await pool.query(
      'SELECT id FROM documents WHERE loan_id = $1 AND document_type = $2',
      [loanId, 'Signed Contract']
    );
    
    if (result.rows.length === 0) {
      return res.status(404).end();
    }
    
    return res.status(200).end();
  } catch (error) {
    console.error('Error checking contract existence:', error);
    return res.status(500).end();
  }
});

/**
 * View a contract PDF for a specific loan
 * @route GET /api/contracts/:loanId/view
 * @access Private
 */
router.get('/contracts/:loanId/view', authenticate, async (req, res) => {
  try {
    const { loanId } = req.params;
    
    if (!loanId) {
      return res.status(400).json({
        success: false,
        message: 'Missing loan ID'
      });
    }

    // Fetch contract document for this loan
    const result = await pool.query(
      'SELECT d.*, l.client_id FROM documents d JOIN loans l ON l.id = d.loan_id WHERE d.loan_id = $1 AND d.document_type = $2',
      [loanId, 'Signed Contract']
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No contract found for this loan'
      });
    }
    // Access control: client can access own; staff with ViewLoans/ManageLoans can access
    const row = result.rows[0];
    const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
    const isClient = perms.includes('SignDocuments') || perms.includes('ViewProfile');
    if (isClient) {
      const me = await pool.query('SELECT id FROM client_personal_info WHERE user_id = $1', [req.user.id]);
      const myClientId = me.rows?.[0]?.id;
      if (!myClientId || Number(myClientId) !== Number(row.client_id)) {
        return res.status(403).json({ message: 'Access denied' });
      }
    } else if (!(perms.includes('ViewLoans') || perms.includes('ManageLoans'))) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const document = result.rows[0];
    
    // If the document has file_data stored in the database
    if (document.file_data) {
      // Set the appropriate headers
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="loan_contract_${loanId}.pdf"`);
      
      // Send the PDF data directly from the database
      return res.send(document.file_data);
    }
    
    // Fallback to file system if no data in database (legacy support)
  const filePath = path.join(__dirname, '..', 'uploads', 'contracts', document.file_path);
    
    if (fs.existsSync(filePath)) {
      return res.sendFile(filePath);
    }
    
    // If we get here, we couldn't find the contract data
    return res.status(404).json({
      success: false,
      message: 'Contract file not found'
    });
    
  } catch (error) {
    console.error('Error retrieving contract:', error);
    return res.status(500).json({
      success: false,
      message: 'Error retrieving contract: ' + error.message
    });
  }
});

module.exports = router;