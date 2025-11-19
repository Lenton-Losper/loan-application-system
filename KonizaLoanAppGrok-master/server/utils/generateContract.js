const PDFDocument = require('pdfkit');
const streamBuffers = require('stream-buffers');
const pool = require('../config/db');
const { getCompanyDetails } = require('./logoHelper');

/**
 * Generates a PDF loan agreement and saves it to the database
 * @param {Object} data - Contract data including loan, client, and signatures
 * @returns {Promise<Object>} - Document row from DB
 */
const generateContract = async (data) => {
  return new Promise(async (resolve, reject) => {
    try {
      const {
        loanData,
        clientData,
        signature, // borrower signature (data URL)
        lenderSignature,
        witness1Signature,
        witness2Signature,
        borrowerLocation,
        lenderLocation,
        initials = {}, // { borrowerInitials, lenderInitials, witness1Initials, witness2Initials }
      } = data;
      const filename = `loan_agreement_${clientData.id_passport_no}_${Date.now()}.pdf`;

      // Create PDF in memory only - no physical file
      const writableStreamBuffer = new streamBuffers.WritableStreamBuffer({ initialSize: 100 * 1024, incrementAmount: 10 * 1024 });
      const doc = new PDFDocument({ margin: 50, size: 'A4', layout: 'landscape' });
      doc.pipe(writableStreamBuffer);

      // Helpers
      const toBuf = (imgData) => {
        try {
          if (!imgData) return null;
          const base64 = (typeof imgData === 'string' && imgData.includes(',')) ? imgData.split(',')[1] : imgData;
          return Buffer.from(base64, 'base64');
        } catch {
          return null;
        }
      };

      const drawImage = (imgData, x, y, opts = {}) => {
        const buf = toBuf(imgData);
        if (!buf) return;
        try { doc.image(buf, x, y, { width: 150, height: 60, ...opts }); } catch {}
      };

      const drawSmallInitial = (imgData, x, y, w = 40, h = 20) => {
        const buf = toBuf(imgData);
        // Boxed initials container
        doc.save();
        doc.roundedRect(x - 2, y - 2, w + 4, h + 4, 4).stroke('#000');
        if (buf) {
          try { doc.image(buf, x, y, { width: w, height: h }); } catch {}
        }
        doc.restore();
      };

    // Stamp initials bottom-right of current page (in boxes; borrower, lender, witness1, witness2)
    const stampInitials = () => {
        const pageW = doc.page.width;
        const pageH = doc.page.height;
        const margin = 20;
        // 2x2 grid of initials in bottom-right
        const cellW = 40, cellH = 20, gap = 8;
        const totalW = cellW * 2 + gap;
        const totalH = cellH * 2 + gap;
        const startX = pageW - margin - totalW;
        const startY = pageH - margin - totalH;
        // Row 1: Borrower, Lender
        if (initials.borrowerInitials) drawSmallInitial(initials.borrowerInitials, startX, startY, cellW, cellH);
        if (initials.lenderInitials) drawSmallInitial(initials.lenderInitials, startX + cellW + gap, startY, cellW, cellH);
        // Row 2: Witness 1, Witness 2
        if (initials.witness1Initials) drawSmallInitial(initials.witness1Initials, startX, startY + cellH + gap, cellW, cellH);
        if (initials.witness2Initials) drawSmallInitial(initials.witness2Initials, startX + cellW + gap, startY + cellH + gap, cellW, cellH);
      };
      // Ensure any new pages (e.g., Terms & Conditions wrapping) get initials stamped automatically
      doc.on('pageAdded', () => {
        try { stampInitials(); } catch {}
      });
  // Load company details for dynamic lender info
  const company = await getCompanyDetails();

  // Header (match walk-in template)
  doc.font('Helvetica-Bold').fontSize(24).text('LOAN AGREEMENT', { align: 'center' });
    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(12).text(`Date: ${new Date().toLocaleDateString()}`, { align: 'center' });
    doc.moveDown(1);

      // Parties
    doc.font('Helvetica').fontSize(12).text('This Loan Agreement ("Agreement") is entered into between:', { align: 'center' });
    doc.moveDown(1);
    doc.font('Helvetica-Bold').text('LENDER:', { align: 'center' });
      doc.text(company.company_name || 'Lender', { align: 'center' });
      if (company.address) doc.text(company.address, { align: 'center' });
      if (company.email) doc.text(`Email: ${company.email}`, { align: 'center' });
      if (company.phone_number) doc.text(`Tel: ${company.phone_number}`, { align: 'center' });
      doc.moveDown(1);
    doc.font('Helvetica').text('AND', { align: 'center' });
    doc.moveDown(1);
    doc.font('Helvetica-Bold').text('BORROWER:', { align: 'center' });
      doc.text(`${clientData.first_name || ''} ${clientData.middle_name || ''} ${clientData.last_name || ''}`.trim(), { align: 'center' });
      doc.text(`ID/Passport No: ${clientData.id_passport_no || ''}`, { align: 'center' });
      doc.text(`Address: ${clientData.residential_address || ''}`, { align: 'center' });
      doc.text(`Phone: ${clientData.phone_number || ''}`, { align: 'center' });
      doc.text(`Email: ${clientData.email || ''}`, { align: 'center' });
      doc.text(`Postal Address: ${clientData.postal_address || ''}`, { align: 'center' });
      doc.moveDown(1);

    // Stamp initials on the first page as well
    stampInitials();

    // Start BORROWER'S PERSONAL INFORMATION on a new page
    doc.addPage();
    stampInitials();

      // Borrower personal info section (matches attachment format)
    doc.font('Helvetica-Bold').fontSize(12).text("BORROWER'S PERSONAL INFORMATION:");
      doc.moveDown(0.5);

      // Helper to draw underlined field with consistent label widths per column
      const drawField = (label, value, x, y, opts = {}) => {
        const { labelWidth = 110, lineWidth = 300, underline = true } = opts;
        doc.font('Helvetica-Bold').fontSize(10).text(label, x, y);
        const valueX = x + labelWidth;
        const lineY = y + 12;
        if (underline) {
          doc.moveTo(valueX, lineY).lineTo(valueX + (lineWidth - (labelWidth - 10)), lineY).stroke();
        }
        if (value) {
          doc.font('Helvetica').fontSize(10).text(String(value), valueX, y, { width: lineWidth - (labelWidth - 10) });
        }
      };

      let infoY = doc.y;
      const infoColGap = 50;
      const infoLeftX = doc.x;
      const infoRightX = infoLeftX + 320;

      // First row
  drawField('Postal Address:', clientData.postal_address, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300 });
  drawField('Tel no:', clientData.phone_number, infoRightX, infoY, { labelWidth: 80, lineWidth: 260 });

      // Second row
      infoY += 25;
  drawField('Physical Address:', clientData.residential_address, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300 });
  drawField('I.D./Passport No:', clientData.id_passport_no, infoRightX, infoY, { labelWidth: 130, lineWidth: 260 });

      // Third row
      infoY += 25;
  drawField('Marital Status:', clientData.marital_status, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300 });

      // Employment section
      infoY += 40;
  drawField('Occupation:', clientData.occupation, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300 });
  drawField('Employer Tel no:', clientData.employer_phone, infoRightX, infoY, { labelWidth: 130, lineWidth: 260 });

      // Next row
      infoY += 25;
  drawField('Employer Name:', clientData.employer_name, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300 });
  drawField('Employer Address:', clientData.employer_address, infoRightX, infoY, { labelWidth: 140, lineWidth: 260 });

      // Next row
      infoY += 25;
  drawField('Payslip No:', clientData.payslip_number, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300 });

  // Bank details section
      infoY += 40;
  drawField('Bank:', clientData.bank_name, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300 });
  drawField('Branch:', clientData.branch_code, infoRightX, infoY, { labelWidth: 80, lineWidth: 260 });

      // Last row
      infoY += 25;
  drawField('Bank Account No:', clientData.account_number, infoLeftX, infoY, { labelWidth: 120, lineWidth: 300, underline: false });
  drawField('Type of Account:', clientData.account_type, infoRightX, infoY, { labelWidth: 130, lineWidth: 260 });

  // No separator line after Bank Account No and Type of Account
  infoY += 10;
  doc.y = infoY + 10;

      // References (placed before Loan Details like walk-in template)
      doc.font('Helvetica-Bold').fontSize(11).text('References: ', doc.page.margins.left, doc.y);
      doc.moveDown(0.5);
      const refLine = (idx, name, tel) => {
        const n = name || '_______________________';
        const t = tel || '_______________________';
        doc.font('Helvetica').fontSize(10).text(`${idx}. Name: ${n}    Tel No: ${t}`);
      };
      refLine(1, clientData.reference1_name, clientData.reference1_tel);
      refLine(2, clientData.reference2_name, clientData.reference2_tel);
      doc.moveDown(1);

  // Loan details table (styled like walk-in template)
  doc.font('Helvetica-Bold').fontSize(12).text('LOAN DETAILS', doc.page.margins.left, doc.y, { align: 'left' }).moveDown(0.5);
      const principal = Number(loanData.principal_amount || 0);
      const rate = Number(loanData.interest_rate || 0);
      const interestAmount = principal * rate / 100;
      const total = principal + interestAmount;

      // LOAN DETAILS table (matches attachment format)
      const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const colW = contentWidth / 4;
      let tableX = doc.page.margins.left;
      let tableY = doc.y;
  const rowH1 = 130; // first row height
      const rowH2 = 42; // second row height (for penalty text)

      // Draw table borders
      doc.rect(tableX, tableY, colW, rowH1).stroke(); // LOAN AMOUNT
      doc.rect(tableX + colW, tableY, colW, rowH1).stroke(); // FINANCE CHARGES AT
      doc.rect(tableX + colW * 2, tableY, colW, rowH1).stroke(); // TOTAL REPAYABLE
      doc.rect(tableX + colW * 3, tableY, colW, rowH1).stroke(); // INSTALMENT AMOUNT
      
      // Cell padding
      const padding = 8;
      
      // Cell 1: LOAN AMOUNT
      let x = tableX + padding;
      let y = tableY + padding;
      doc.font('Helvetica-Bold').fontSize(10).text('LOAN AMOUNT', x, y);
      y += 20;
      doc.font('Helvetica').fontSize(9).text('Paid to Borrower', x, y);
      y += 15;
      doc.font('Helvetica').fontSize(10).text(`N$${principal.toFixed(2)}`, x, y);

      // Cell 2: FINANCE CHARGES AT
      x = tableX + colW + padding;
      y = tableY + padding;
      doc.font('Helvetica-Bold').fontSize(10).text('FINANCE CHARGES AT', x, y);
      y += 20;
      doc.font('Helvetica').fontSize(10).text(`${rate}% FIXED INTEREST RATE`, x, y);
      y += 15;
      doc.font('Helvetica').fontSize(10).text(`Interest Amount N$${interestAmount.toFixed(2)}`, x, y);

      // Cell 3: TOTAL REPAYABLE
      x = tableX + colW * 2 + padding;
      y = tableY + padding;
      doc.font('Helvetica-Bold').fontSize(10).text('TOTAL REPAYABLE', x, y);
      y += 20;
      doc.font('Helvetica').fontSize(10).text(`N$${total.toFixed(2)}`, x, y);

      // Cell 4: INSTALMENT AMOUNT
      x = tableX + colW * 3 + padding;
      y = tableY + padding;
      doc.font('Helvetica-Bold').fontSize(10).text('INSTALMENT AMOUNT', x, y);
      y += 20;
      doc.font('Helvetica').fontSize(10).text(`N$${Number(loanData.monthly_payment || 0).toFixed(2)}`, x, y);
      y += 15;
      doc.fontSize(9);
      doc.text('First instalment due date:', x, y);
      y += 12;
      doc.text(`${loanData.start_date ? new Date(loanData.start_date).toLocaleDateString() : ''}`, x, y);
      y += 12;
      doc.text('Last instalment due date:', x, y);
      y += 12;
      doc.text(`${loanData.due_date ? new Date(loanData.due_date).toLocaleDateString() : ''}`, x, y);
      y += 12;
      doc.text('Number of instalments:', x, y);
      y += 12;
      doc.text(`${loanData.duration_months || ''}`, x, y);
  y += 12;
  doc.text('Frequency (monthly):', x, y);
  y += 12;
  doc.text('Monthly', x, y, { width: colW - 16, align: 'left' });
      // Draw a border around every page
      const drawPageBorder = () => {
        const borderMargin = 5;
        doc.save();
        doc.rect(borderMargin, borderMargin, doc.page.width - borderMargin * 2, doc.page.height - borderMargin * 2).stroke('#000');
        doc.restore();
      };
      drawPageBorder();
      doc.on('pageAdded', drawPageBorder);

      // Penalty row (spans all columns)
      const penaltyY = tableY + rowH1;
      doc.rect(tableX, penaltyY, contentWidth, rowH2).stroke();
      doc.font('Helvetica').fontSize(10)
        .text('Penalty interest will be charged at ', tableX + padding, penaltyY + padding, { continued: true })
        .fillColor('blue').text('5%', { underline: true, continued: true })
        .fillColor('black').text(' per month on the outstanding amount.', { continued: false });
      doc.font('Helvetica-Oblique').fontSize(9)
        .text('(The penalty interest may not exceed 5% per month and may not be charged for a period of more than three (3) months).',
              tableX + padding, penaltyY + padding + 14, { width: contentWidth - padding * 2 });

      // Move cursor below table
      doc.x = doc.page.margins.left;
      doc.y = penaltyY + rowH2 + 12;

  // Stamp initials for this page
  stampInitials();

      // Period of loan and signed-at fields
      doc.addPage();
  // Stamp initials for new page (after content added later too)
      doc.fontSize(12).font('Helvetica-Bold').text('PERIOD OF LOAN', { underline: true });
      doc.moveDown(0.5);
      doc.font('Helvetica').fontSize(11).text('The Borrower shall repay the capital amount including interest (as stated above) on or before:');
      doc.text(`${loanData.due_date ? new Date(loanData.due_date).toLocaleDateString() : ''}`);
      doc.moveDown(1);
      doc.text('I acknowledge that this agreement has been completed in full prior to my signature.');
      doc.moveDown(1);
      doc.text(`Signed at ${borrowerLocation || 'Windhoek'} on this ${new Date().getDate()} day of ${new Date().toLocaleString('default', { month: 'long' })} 20${new Date().getFullYear().toString().slice(-2)}.`);
      // Insert signatures immediately below the signed-at line
      doc.moveDown(1);
      try {
        const pageContentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
        const colWidth = pageContentWidth / 2;
        const sigBoxW = Math.min(200, colWidth - 20);
        const sigBoxH = 70;
        const gapY = 30;
        const leftX = doc.page.margins.left + (colWidth - sigBoxW) / 2;
        const rightX = doc.page.margins.left + colWidth + (colWidth - sigBoxW) / 2;
        const topY = doc.y + 10;

        const drawNiceSignature = (imgData, x, y, label) => {
          // signature box with subtle shadow/stroke
          doc.save();
          doc.roundedRect(x, y, sigBoxW, sigBoxH, 6).lineWidth(0.8).stroke('#444');
          const buf = toBuf(imgData);
          if (buf) {
            try { doc.image(buf, x + 10, y + 8, { width: sigBoxW - 20, height: sigBoxH - 16, align: 'center', valign: 'center' }); } catch {}
          } else {
            // draw an empty signature line centered
            const lx = x + 15;
            const rx = x + sigBoxW - 15;
            const sy = y + sigBoxH / 2;
            doc.moveTo(lx, sy).lineTo(rx, sy).stroke('#888');
          }
          doc.restore();

          // label and date line
          const lblY = y + sigBoxH + 8;
          doc.font('Helvetica').fontSize(10).text(label, x, lblY, { width: sigBoxW, align: 'center' });
        };

        // Top row: Borrower & Lender
        drawNiceSignature(signature, leftX, topY, 'Borrower');
        drawNiceSignature(lenderSignature, rightX, topY, 'Lender');

        // Bottom row: Witness 1 & Witness 2
        const bottomY = topY + sigBoxH + gapY + 20;
        drawNiceSignature(witness1Signature, leftX, bottomY, 'Witness 1');
        drawNiceSignature(witness2Signature, rightX, bottomY, 'Witness 2');

        // Move cursor below signatures
        doc.y = bottomY + sigBoxH + 40;
        // Stamp initials on this page after signatures
        stampInitials();
      } catch (e) {
        // fail gracefully if signature drawing errors
        console.error('Signature rendering error:', e);
      }

      // Now start Terms & Conditions on its own page
      doc.addPage();
      doc.font('Helvetica-Bold').fontSize(12).text('TERMS & CONDITIONS');
      doc.moveDown(0.5);
      doc.font('Helvetica').fontSize(9);
      const bullet = (num, text) => {
        doc.text(`${num}. ${text}`);
        doc.moveDown(0.2);
      };
      bullet(1, 'Confidentiality\nThe microlender may not, without the express consent of the loan applicant / borrower and apart from disclosing relevant information to a registered credit bureau, disclose any confidential information obtained in the course of a microlending transaction other than if it is required by a court order from a court with competent jurisdiction; and\nThe microlender may not, without the express written consent of the loan applicant / borrower, obtain from or to disclose to a third party, other than a registered credit bureau, the loan applicant / borrower’s credit record and payment history;');
      bullet(2, 'Legal Costs\nThe microlender may not collect or attempt to collect legal costs in excess of costs allowed on a party and party scale in terms of the Magistrates’ Courts Act, 1944 (Act No. 32 of 1944) or the High Court Act, 1990 (Act No.16 of 1990);');
      bullet(3, 'Consent to Judgment and Emolument Attachment Orders\nAny consent to judgment forms or emolument attachment orders obtained prior to the borrower defaulting, is considered void and not enforceable;');
      bullet(4, 'Dispute Resolution\nComplaints, which cannot be resolved between the microlender and the borrower, should be referred to NAMFISA. Attached is the complaints procedure, marked “Annexure A”, which forms part of the agreement;');
      bullet(5, 'Cooling Off\nThe borrower may cancel the microlending transaction within three (3) business days after signing of the loan agreement, provided that the loan amount and pro rata finance charges in terms of section 26(2) of the Act at the rate applicable to that microlending transaction, be repaid simultaneously;');
      bullet(6, 'Prepayment of Instalments and Principal Debt\nThe borrower may make additional payments or settle the outstanding balance early in one or more payments without any penalties being levied for early settlement and that the microlender may, in such event, only stipulate for demand or receive from the borrower pro rata finance charges at the rate applicable to that microlending transaction;');
      bullet(7, 'The Whole Contract\nNo addition to or variation of the agreement shall be of any force and effect unless the change reduces the borrower’s liabilities under the agreement or the change is recorded in writing and signed by both parties; and');
      bullet(8, 'Governing Law\nThe agreement shall be governed in all respects by the laws of the Republic of Namibia.');
      doc.text('9. Disclosure');
      doc.text('   9.1. The microlender must, at every licensed premises where the microlender conducts the microlending business –');
      doc.text('        9.1.1. keep available a copy of the Microlending Act, 2018 (Act No. 7 of 2018) (“the Act”), the regulations and the standards issued under the Act which must, on request, be made available to the loan applicant or borrower for perusal. The microlender must further draw the attention of the loan applicant or borrower to section 23 of the Act, which provides for prohibited conduct of a microlender;');
      doc.text('        9.1.2. keep available a copy of the complaint procedures as required by the standards, which must be made available to the borrower on request;');
      doc.text('        9.1.3. keep available copies of the complaint intake forms as required by the standards, which must be made available to the borrower on request;');
      doc.text('        9.1.4. display prominently, in the form of an A3 poster, the complaint Procedures as required by the standards;');
      doc.text('        9.1.5. display in a form required by the standards the maximum finance charges determined by the Registrar in terms of the Usury Act; and');
      doc.text('        9.1.6. display prominently the registration certificate of the microlender issued by NAMFISA.');
      doc.text('   9.2. The microlender must, before the conclusion of the microlending transaction –');
      doc.text('        9.2.1. Provide the loan applicant with a schedule in writing setting out –');
      doc.text('           9.2.1.1. the principal debt in Namibia Dollars and cents;');
      doc.text('           9.2.1.2. the amount of finance charges in Namibia Dollars and cents at the applicable rate over the repayment period and the elements comprising the finance charges;');
      doc.text('           9.2.1.3. the total amount repayable in Namibia Dollars and cents at the then current interest rate, over the repayment period;');
      doc.text('           9.2.1.4. the finance charge rate, whether this is fixed or variable and, if variable, how it may vary;');
      doc.text('           9.2.1.5. the nature and amount of any insurance, if required, including the name of the insurer and the amount of the premiums payable;');
      doc.text('           9.2.1.6. the penalty interest and any additional costs that would become payable in the case of default by the loan applicant and how that would be calculated;');
      doc.text('           9.2.1.7. the instalment amount in Namibia Dollars and cents, at the then current interest rate, and the number of instalments;');
      doc.text('           9.2.1.8. the period of the microlending transaction; and');
      doc.text('           9.2.1.9. any other costs and expenses;');
      doc.text('        9.2.2. explain to the loan applicant the terms and conditions of the agreement in a language which the loan applicant understands, if necessary with the assistance of an interpreter provided by the loan applicant, so as to ensure that the meaning and consequences of the agreement are understood; and');
      doc.text('        9.2.3. allow the loan applicant an opportunity to read the agreement, or have it read to the loan applicant if he or she is illiterate.');
      doc.text('        9.2.4. The microlender must, after the conclusion of the microlending transaction –');
      doc.text('           9.2.4.1. provide the borrower, at no cost, with a copy of the signed loan agreement before or at the time of advancing and, if applicable, a copy of the insurance contract pertaining to the microlending transaction; and');
      doc.text('           9.2.4.2. provide the borrower with a written or electronic statement, the frequency and the costs of which is to be as required by the standards, of his or her loan position setting out all the charges levied, all the payments made and the balance outstanding.');
      doc.text('        9.2.5. The microlender must, at the request of the borrower, provide the borrower with a statement setting out all the charges levied, all the payments made and the balance outstanding, and may impose a charge for the provision of a duplicate copy of the statement but in no case may the charge exceed the amount per page of the statement as required by the standards.');
      doc.text('        9.2.6. If the microlender refuses to approve a loan application based on the reason of an adverse credit record, then the name and details of the credit bureau must be provided to the loan applicant so as to enable the loan applicant to check the accuracy of the credit information held by the credit bureau.');
      doc.text('        9.2.7. The microlender must, at least 28 days before the microlender forwards any adverse information on the borrower to a credit bureau, which information will be capable of being accessed by subscribers to the credit bureau, inform the borrower by way of a notice addressed to the chosen address of the borrower of the intention of the microlender to do so.');

      // Add Client Information Consent Agreement page

      doc.addPage();
      doc.font('Helvetica-Bold').fontSize(12).text('Client Information Consent Agreement', { align: 'center' });
      doc.moveDown(1);
      doc.font('Helvetica').fontSize(10).text(
        `I, ${clientData.first_name || ''} ${clientData.middle_name || ''} ${clientData.last_name || ''}, hereby grant consent to ${company.company_name || 'the Lender'}, located at ${company.address || 'our business address'}, as follows:`
      );
      doc.moveDown(0.5);
      doc.text(
        `I authorise ${company.company_name || 'the Lender'} to collect, process, and store my personal information, including but not limited to my name, contact details, identification number, and banking details, to carry out its business functions, such as providing financial services, processing payments, and complying with legal obligations.`
      );
      doc.moveDown(0.5);
      doc.text(
        `I consent to ${company.company_name || 'the Lender'} sharing my personal information with third parties (e.g., banks, credit bureaus, or regulatory authorities) as necessary to perform its business functions, provided such sharing complies with applicable Namibian data protection laws.`
      );
      doc.moveDown(0.5);
      doc.text(
        `I understand that my personal information will be handled confidentially and securely under ${company.company_name || 'the Lender'}’s data protection policies and applicable regulations.`
      );
      doc.moveDown(0.5);
      doc.text(
        `This consent remains valid until revoked by me in writing, subject to any legal or contractual obligations that require continued processing.`
      );
      doc.moveDown(1);
  doc.font('Helvetica-Bold').text('Client');
  doc.font('Helvetica').text(`Full Name: ${clientData.first_name || ''} ${clientData.middle_name || ''} ${clientData.last_name || ''}`.trim());
  // Align signature image closer to label
  const consentSigY = doc.y;
  doc.text('Signature:', doc.x, consentSigY);
  drawImage(signature, doc.x + 50, consentSigY - 5, { width: 80, height: 30 });
  doc.moveDown(1);

      // Add Debit Order Consent Agreement page
      doc.addPage();
      doc.font('Helvetica-Bold').fontSize(12).text('Debit Order Consent Agreement', { align: 'center' });
      doc.moveDown(1);
      doc.font('Helvetica').fontSize(10).text(
        `I, ${clientData.first_name || ''} ${clientData.middle_name || ''} ${clientData.last_name || ''}, hereby grant consent to ${company.company_name || 'the Lender'}, located at ${company.address || 'our business address'}, as follows:`
      );
      doc.moveDown(0.5);
      // Get instalment amount and first instalment date
      const instalmentAmount = Number(loanData.monthly_payment || 0);
      let firstInstDate = loanData.start_date ? new Date(loanData.start_date) : null;
      let firstInstDay = firstInstDate ? firstInstDate.getDate() : '____';
      let firstInstDateStr = firstInstDate ? firstInstDate.toLocaleDateString() : '______________________________';
      function getDaySuffix(day) {
        if (day >= 11 && day <= 13) return 'th';
        switch (day % 10) {
          case 1: return 'st';
          case 2: return 'nd';
          case 3: return 'rd';
          default: return 'th';
        }
      }
  const debitOrderText = `I authorise ${company.company_name || 'the Lender'} to deduct an amount of N$${instalmentAmount.toFixed(2)} monthly via debit order from my account on the ${firstInstDay}${typeof firstInstDay === 'number' ? getDaySuffix(firstInstDay) : ''} of each month for ${loanData.duration_months || '____'} months, starting from ${firstInstDateStr}.`;
      doc.text(debitOrderText);
      doc.moveDown(0.5);
      doc.text(
        `If the debit order deduction fails on the agreed date due to insufficient funds or any other reason, I consent to ${company.company_name || 'the Lender'} attempting a withdrawal from my account at any time thereafter, as they deem necessary, until the outstanding amount is collected.`
      );
      doc.moveDown(1);
      doc.font('Helvetica-Bold').text('Client Banking Details');
      doc.font('Helvetica').fontSize(10);
      doc.text(`Bank Name: ${clientData.bank_name || '________________________________________'}`);
      doc.text(`Branch Code: ${clientData.branch_code || '_____________________________________'} `);
      doc.text(`Account Number: ${clientData.account_number || '__________________________________'}`);
      doc.text(`Account Type: ${clientData.account_type || 'Cheque           Savings          Transmission'}`);
      doc.moveDown(1);
  doc.font('Helvetica-Bold').text('Client');
  doc.font('Helvetica').text(`Full Name: ${clientData.first_name || ''} ${clientData.middle_name || ''} ${clientData.last_name || ''}`.trim());
  // Align signature image closer to label
  const debitSigY = doc.y;
  doc.text('Signature:', doc.x, debitSigY);
  drawImage(signature, doc.x + 50, debitSigY - 5, { width: 80, height: 30 });
  doc.moveDown(1);

  // Signatures were rendered earlier (directly under the signed-at line). Skip duplicate rendering here.

        // Add Annexure A: Complaints Procedures as a new page
        doc.addPage();
        doc.font('Helvetica-Bold').fontSize(14).text('Annexure A', { align: 'center' });
        doc.moveDown(0.5);
        doc.font('Helvetica-Bold').fontSize(12).text('COMPLAINTS PROCEDURES', { align: 'center' });
        doc.moveDown(1);
        doc.font('Helvetica').fontSize(10).text(
          'The Namibia Financial Institutions Supervisory Authority (NAMFISA) regulates and supervises financial institutions, including microlenders.'
        );
        doc.moveDown(0.5);
        doc.text('Microlenders are regulated under the provisions of the Microlending Act.');
        doc.moveDown(0.5);
        doc.text('The inspection of microlenders is coordinated in accordance with the Inspection of Financial Institutions Act, 1984 (Act No. 38 of 1984).');
        doc.moveDown(0.5);
        doc.text('If a microlender has treated you unfairly, you may complain to NAMFISA by filling out a Complaint Intake Form. You can get a Complaint Intake Form from your microlender. Please ask for a form.');
        doc.moveDown(1);
        doc.font('Helvetica-Bold').text('PLEASE FOLLOW THESE STEPS BEFORE MAKING A COMPLAINT WITH NAMFISA');
        doc.moveDown(1);
        doc.font('Helvetica-Bold').text('Step I');
        doc.font('Helvetica').text('First, take up the matter with the frontline staff of the Microlender. State the problem and ask for a solution. Specifically ask if the staff is able to resolve the complaint.');
        doc.moveDown(1);
        doc.font('Helvetica-Bold').text('Step II');
        doc.font('Helvetica').text('If the staff is unable to resolve the complaint, make an appointment with the Principal Officer/Owner of the Microlending business. Put the problem in writing, ask for a solution within a certain period and hand the complaint to the Principal Officer/Owner at the day of the meeting. If the Principal Officer/Owner does not want to meet you or cannot give you a date within a reasonable time for a meeting, go to Step III');
        doc.moveDown(1);
        doc.font('Helvetica-Bold').text('Step III');
        doc.font('Helvetica').text('If the microlender fails to reply or the complainant is not satisfied with the reply, or could not meet with the Principal Officer/Owner-,');
        doc.text('• Complete a Complaint Intake Form.');
        doc.text('• Give the Complaint Intake Form plus any relevant supporting documents to the Consumer Complaints and Education Department of NAMFISA.');
        doc.text('• Should you want to make the complaint by e-mail, send it to complaintsdept@namfisa.com.na and mail the relevant supporting documentation to NAMFISA at the following postal address:');
        doc.text('  The Registrar');
        doc.text('  NAMFISA');
        doc.text('  P O Box 21250');
        doc.text('  Windhoek');
        doc.text('  NAMIBIA');
        doc.text('Alternatively, submit the supporting documentation personally to:');
        doc.text('  The Registrar');
        doc.text('  NAMFISA');
        doc.text('  Gutenberg Plaza, Upper Ground Floor');
        doc.text('  51-55 Werner List Street');
        doc.text('  WINDHOEK');
        doc.text('Refer to the e-mail complaint, particularly the date when it was sent.');
        doc.text('• NAMFISA shall study the complaint and inform the complainant of the appropriate action.');
        // Stamp initials on the annexure page
        stampInitials();

      doc.end();

      doc.on('end', async () => {
        const pdfBuffer = writableStreamBuffer.getContents();
        if (!pdfBuffer) return reject('PDF buffer is empty');

        // Save PDF buffer to database (upsert on unique_loan_contract)
        const result = await pool.query(
          `INSERT INTO documents (loan_id, client_id, document_type, file_path, file_data, uploaded_at)
           VALUES ($1, $2, $3, $4, $5, NOW())
           ON CONFLICT (loan_id, document_type)
           DO UPDATE SET file_path = EXCLUDED.file_path, file_data = EXCLUDED.file_data, uploaded_at = NOW(), updated_at = NOW()
           RETURNING *`,
          [loanData.id, loanData.client_id, 'Signed Contract', filename, pdfBuffer]
        );
        resolve(result.rows[0]);
      });
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = generateContract;