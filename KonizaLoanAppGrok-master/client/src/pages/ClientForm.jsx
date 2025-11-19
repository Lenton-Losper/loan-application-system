// src/pages/ClientForm.jsx
import React, { useState, useRef } from 'react';
import { useForm } from 'react-hook-form';
import axios from 'axios';
import { apiUrl } from '../config/api';
import SignaturePad from 'react-signature-canvas'; // npm install react-signature-canvas
import emailjs from 'emailjs-com'; // npm install emailjs-com
import jsPDF from 'jspdf'; // npm install jspdf
import autoTable from 'jspdf-autotable'; // npm install jspdf-autotable

const ClientForm = () => {
  const { register, handleSubmit, formState: { errors }, watch } = useForm();
  const [step, setStep] = useState(1);
  const [sigPad, setSigPad] = useState(null);
  const [isWalkIn, setIsWalkIn] = useState(false);
  const [contracts, setContracts] = useState(null);
  const [submissionError, setSubmissionError] = useState(null);

  const onSubmit = async (data) => {
    const formData = new FormData();
    Object.keys(data).forEach(key => {
      if (key.includes('File')) formData.append(key, data[key][0]);
      else formData.append(key, data[key]);
    });

    try {
      const res = await axios.post(apiUrl('/api/clients'), formData, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}`, 'Content-Type': 'multipart/form-data' },
      });
      alert('Client onboarded successfully');
      await generateContracts(data);
      setSubmissionError(null); // Clear error on success
    } catch (error) {
      setSubmissionError('Error onboarding client');
      await generateContracts(data); // Generate contracts even on failure
      alert('Submission failed, but contracts are available below');
    }
  };

  const generateContracts = async (data) => {
    const signatureImg = isWalkIn && sigPad && !sigPad.isEmpty() ? sigPad.getTrimmedCanvas().toDataURL('image/png') : null;

    const contractsData = {
      loanAgreement: `
        LOAN AGREEMENT

        Preamble
        This loan agreement only applies to loans not exceeding a period of 5 months.
        Entered into between:
        [The Lender] ("the Lender") and ${data.fullName} ("the Borrower")
      `,
      clientConsent: `
        CLIENT INFORMATION CONSENT AGREEMENT
        I, ${data.fullName}, hereby grant consent to [The Lender], located at [Business Address], as follows:
        1. I authorize [The Lender] to collect, process, and store my personal information...
        [Detailed terms to be inserted here]
      `,
      debitOrder: `
        DEBIT ORDER CONSENT AGREEMENT
        I, ${data.fullName}, hereby grant consent to [The Lender], located at [Business Address], as follows:
        1. I authorize [The Lender] to deduct N$10,000 monthly via debit order from my account on the 1st of each month for 3 months, starting from ${new Date().toLocaleDateString()}.
      `,
    };

    if (isWalkIn) {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4', // A4 size: 210mm x 297mm
      });
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text('LOAN AGREEMENT', 20, 20);
      doc.setFont("helvetica", "normal");

      // Preamble and Parties
      doc.text(contractsData.loanAgreement.split('\n').map(line => line.trim()).join('\n'), 20, 30, { maxWidth: 170 });

      // Borrower’s Personal Information Table
      let lastY = 50;
      autoTable(doc, {
        startY: lastY,
        head: [['Field', 'Details']],
        body: [
          ['Postal address', `${data.postalAddress}   Tel no: ${data.postalTelNo || ''}`],
          ['Residential address', data.residentialAddress],
          ['Marital Status', data.maritalStatus],
          ['I.D./Passport No', data.idPassportNo],
          ['Occupation', data.occupation],
          ['Employer Tel no', data.employerPhone],
          ['Employer Name', data.employerName],
          ['Employer Address', data.employerAddress],
          ['Payslip/Employee No', data.payslipNumber],
          ['Bank', data.bankName],
          ['Branch', data.branchCode],
          ['Bank Account No', data.accountNumber],
          ['Type of Account', data.accountType],
          ['Reference 1', `Name: ${data.ref1Name || ''}   Tel No: ${data.ref1TelNo || ''}`],
          ['Reference 2', `Name: ${data.ref2Name || ''}   Tel No: ${data.ref2TelNo || ''}`],
        ],
        theme: 'grid',
        styles: { cellPadding: 2, fontSize: 10, halign: 'left' },
        columnStyles: { 0: { cellWidth: 50 }, 1: { cellWidth: 120 } },
      });
      lastY = doc.autoTable.previous.finalY || lastY; // Update lastY with the finalY from the table

      // Loan Amount Table
      autoTable(doc, {
        startY: lastY + 10,
        head: [['Item', 'Details']],
        body: [
          ['Loan Amount (Paid to Borrower)', `N$${data.loanAmount || ''}`],
          ['Finance Charges', `__% (Fixed/Variable, max 30%)   N$${data.financeCharges || ''}`],
          ['Total Repayable', `N$${data.totalRepayable || ''}`],
          ['Installment Amount', `N$${data.installmentAmount || ''}`],
          ['First Installment Due Date', data.firstInstallmentDate || ''],
          ['Last Installment Due Date', data.lastInstallmentDate || ''],
          ['Number of Installments', data.numberOfInstallments || ''],
          ['Frequency', data.frequency || ''],
          ['Penalty Interest', `__% per month (max 5%, 3 months)`],
          ['Period of Loan', `End Date: ${data.loanPeriodEndDate || ''}`],
        ],
        theme: 'grid',
        styles: { cellPadding: 2, fontSize: 10, halign: 'left' },
        columnStyles: { 0: { cellWidth: 50 }, 1: { cellWidth: 120 } },
      });
      lastY = doc.autoTable.previous.finalY || lastY; // Update lastY with the finalY from the table

      // Acknowledgment and Signatures
      doc.text('I acknowledge that this agreement has been completed in full prior to my signature.', 20, lastY + 10);
      const signatureY = lastY + 20;
      doc.text('Signed at ' + (data.signedAt || '') + ' on this ____ day of ' + (data.signedDay || '') + ' 20' + (data.signedYear || '') + '.', 20, signatureY);
      doc.text('Witness:', 20, signatureY + 10);
      doc.line(30, signatureY + 10, 60, signatureY + 10); // Witness line
      doc.text('(Signature of Borrower)', 70, signatureY + 10);
      doc.line(130, signatureY + 10, 180, signatureY + 10); // Borrower signature line
      if (signatureImg) {
        doc.addImage(signatureImg, 'PNG', 130, signatureY + 5, 50, 20); // Align borrower signature above line
      }
      doc.text('Signed at ' + (data.signedAtLender || '') + ' on this ____ day of ' + (data.signedDayLender || '') + ' 20' + (data.signedYearLender || '') + '.', 20, signatureY + 20);
      doc.text('Witness:', 20, signatureY + 30);
      doc.line(30, signatureY + 30, 60, signatureY + 30); // Witness line
      doc.text('(Signature of Lender)', 70, signatureY + 30);
      doc.line(130, signatureY + 30, 180, signatureY + 30); // Lender signature line
      if (signatureImg) {
        doc.addImage(signatureImg, 'PNG', 130, signatureY + 25, 50, 20); // Align lender signature above line
      }

      // Terms & Conditions (simplified text due to space; adjust as needed)
      doc.addPage();
      doc.setFont("helvetica", "bold");
      doc.text('TERMS & CONDITIONS', 20, 20);
      doc.setFont("helvetica", "normal");
      const termsText = `
        1. Confidentiality: The microlender may not disclose confidential information without consent, except to a registered credit bureau or by court order...
        2. Legal Costs: Limited to party and party scale per Magistrates’ Courts Act, 1944 or High Court Act, 1990...
        3. Consent to Judgment: Void if obtained before default...
        4. Dispute Resolution: Refer to NAMFISA with Annexure A...
        5. Cooling Off: Cancel within 3 business days with pro rata repayment...
        6. Prepayment: No penalties for early settlement...
        7. The Whole Contract: Changes must be in writing and signed...
        8. Governing Law: Laws of Namibia...
        9. Disclosure: Compliance with Microlending Act, 2018 requirements...
      `.split('\n').map(line => line.trim()).join('\n');
      doc.text(termsText, 20, 30, { maxWidth: 170 });

      const pdfBlob = doc.output('blob');
      const pdfUrl = URL.createObjectURL(pdfBlob);
      setContracts({ ...contractsData, pdfUrl });
    } else {
      emailjs.send('service_your_id', 'template_your_id', {
        to_email: data.email,
        loan_agreement: contractsData.loanAgreement,
        client_consent: contractsData.clientConsent,
        debit_order: contractsData.debitOrder,
      }, 'user_your_id')
        .then(() => console.log('Contracts sent'))
        .catch(err => console.error('Email error:', err));
      setContracts(contractsData);
    }
  };

  const nextStep = () => setStep(step + 1);
  const prevStep = () => setStep(step - 1);

  return (
    <div className="max-w-2xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">Client Onboarding</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {step === 1 && (
          <div>
            <h2 className="text-xl font-semibold">Step 1: Personal Information</h2>
            <input {...register('fullName', { required: 'Full Name is required' })} placeholder="Full Name" className="w-full p-2 border rounded" />
            {errors.fullName && <p className="text-red-500">{errors.fullName.message}</p>}
            <input {...register('idPassportNo', { required: 'ID/Passport No is required' })} placeholder="ID/Passport No" className="w-full p-2 border rounded" />
            {errors.idPassportNo && <p className="text-red-500">{errors.idPassportNo.message}</p>}
            <input {...register('postalAddress', { required: 'Postal Address is required' })} placeholder="Postal Address" className="w-full p-2 border rounded" />
            {errors.postalAddress && <p className="text-red-500">{errors.postalAddress.message}</p>}
            <input {...register('postalTelNo', { required: 'Postal Tel No is required' })} placeholder="Postal Tel No" className="w-full p-2 border rounded" />
            {errors.postalTelNo && <p className="text-red-500">{errors.postalTelNo.message}</p>}
            <input {...register('residentialAddress', { required: 'Residential Address is required' })} placeholder="Residential Address" className="w-full p-2 border rounded" />
            {errors.residentialAddress && <p className="text-red-500">{errors.residentialAddress.message}</p>}
            <input {...register('maritalStatus', { required: 'Marital Status is required' })} placeholder="Marital Status" className="w-full p-2 border rounded" />
            {errors.maritalStatus && <p className="text-red-500">{errors.maritalStatus.message}</p>}
            <input {...register('email', { required: 'Email is required' })} placeholder="Email" className="w-full p-2 border rounded" />
            {errors.email && <p className="text-red-500">{errors.email.message}</p>}
            <button type="button" onClick={nextStep} className="bg-blue-500 text-white p-2 rounded w-full">Next</button>
          </div>
        )}
        {step === 2 && (
          <div>
            <h2 className="text-xl font-semibold">Step 2: Employment Information</h2>
            <input {...register('occupation', { required: 'Occupation is required' })} placeholder="Occupation" className="w-full p-2 border rounded" />
            {errors.occupation && <p className="text-red-500">{errors.occupation.message}</p>}
            <input {...register('employerName', { required: 'Employer Name is required' })} placeholder="Employer Name" className="w-full p-2 border rounded" />
            {errors.employerName && <p className="text-red-500">{errors.employerName.message}</p>}
            <input {...register('employerPhone', { required: 'Employer Phone is required' })} placeholder="Employer Phone" className="w-full p-2 border rounded" />
            {errors.employerPhone && <p className="text-red-500">{errors.employerPhone.message}</p>}
            <input {...register('employerAddress', { required: 'Employer Address is required' })} placeholder="Employer Address" className="w-full p-2 border rounded" />
            {errors.employerAddress && <p className="text-red-500">{errors.employerAddress.message}</p>}
            <input {...register('payslipNumber', { required: 'Payslip Number is required' })} placeholder="Payslip Number" className="w-full p-2 border rounded" />
            {errors.payslipNumber && <p className="text-red-500">{errors.payslipNumber.message}</p>}
            <button type="button" onClick={prevStep} className="bg-gray-500 text-white p-2 rounded w-full mb-2">Previous</button>
            <button type="button" onClick={nextStep} className="bg-blue-500 text-white p-2 rounded w-full">Next</button>
          </div>
        )}
        {step === 3 && (
          <div>
            <h2 className="text-xl font-semibold">Step 3: Banking and Loan Details</h2>
            <input {...register('bankName', { required: 'Bank Name is required' })} placeholder="Bank Name" className="w-full p-2 border rounded" />
            {errors.bankName && <p className="text-red-500">{errors.bankName.message}</p>}
            <input {...register('branchCode', { required: 'Branch Code is required' })} placeholder="Branch Code" className="w-full p-2 border rounded" />
            {errors.branchCode && <p className="text-red-500">{errors.branchCode.message}</p>}
            <input {...register('accountNumber', { required: 'Account Number is required' })} placeholder="Account Number" className="w-full p-2 border rounded" />
            {errors.accountNumber && <p className="text-red-500">{errors.accountNumber.message}</p>}
            <select {...register('accountType', { required: 'Account Type is required' })} className="w-full p-2 border rounded">
              <option value="">Select Account Type</option>
              <option value="Cheque">Cheque</option>
              <option value="Savings">Savings</option>
              <option value="Transmission">Transmission</option>
            </select>
            {errors.accountType && <p className="text-red-500">{errors.accountType.message}</p>}
            <input {...register('loanAmount', { required: 'Loan Amount is required' })} placeholder="Loan Amount (N$)" className="w-full p-2 border rounded" />
            {errors.loanAmount && <p className="text-red-500">{errors.loanAmount.message}</p>}
            <input {...register('financeCharges', { required: 'Finance Charges (N$)' })} placeholder="Finance Charges (N$)" className="w-full p-2 border rounded" />
            {errors.financeCharges && <p className="text-red-500">{errors.financeCharges.message}</p>}
            <input {...register('totalRepayable', { required: 'Total Repayable (N$)' })} placeholder="Total Repayable (N$)" className="w-full p-2 border rounded" />
            {errors.totalRepayable && <p className="text-red-500">{errors.totalRepayable.message}</p>}
            <input {...register('installmentAmount', { required: 'Installment Amount (N$)' })} placeholder="Installment Amount (N$)" className="w-full p-2 border rounded" />
            {errors.installmentAmount && <p className="text-red-500">{errors.installmentAmount.message}</p>}
            <input {...register('firstInstallmentDate', { required: 'First Installment Due Date' })} placeholder="First Installment Due Date (e.g., 2025-08-01)" className="w-full p-2 border rounded" />
            {errors.firstInstallmentDate && <p className="text-red-500">{errors.firstInstallmentDate.message}</p>}
            <input {...register('lastInstallmentDate', { required: 'Last Installment Due Date' })} placeholder="Last Installment Due Date (e.g., 2025-10-01)" className="w-full p-2 border rounded" />
            {errors.lastInstallmentDate && <p className="text-red-500">{errors.lastInstallmentDate.message}</p>}
            <input {...register('numberOfInstallments', { required: 'Number of Installments' })} placeholder="Number of Installments" className="w-full p-2 border rounded" />
            {errors.numberOfInstallments && <p className="text-red-500">{errors.numberOfInstallments.message}</p>}
            <input {...register('frequency', { required: 'Frequency' })} placeholder="Frequency (e.g., monthly)" className="w-full p-2 border rounded" />
            {errors.frequency && <p className="text-red-500">{errors.frequency.message}</p>}
            <input {...register('loanPeriodEndDate', { required: 'Loan Period End Date' })} placeholder="Loan Period End Date (e.g., 2025-10-01)" className="w-full p-2 border rounded" />
            {errors.loanPeriodEndDate && <p className="text-red-500">{errors.loanPeriodEndDate.message}</p>}
            <button type="button" onClick={prevStep} className="bg-gray-500 text-white p-2 rounded w-full mb-2">Previous</button>
            <button type="button" onClick={nextStep} className="bg-blue-500 text-white p-2 rounded w-full">Next</button>
          </div>
        )}
        {step === 4 && (
          <div>
            <h2 className="text-xl font-semibold">Step 4: References and Signatures</h2>
            <input {...register('ref1Name', { required: 'Reference 1 Name is required' })} placeholder="Reference 1 Name" className="w-full p-2 border rounded" />
            {errors.ref1Name && <p className="text-red-500">{errors.ref1Name.message}</p>}
            <input {...register('ref1TelNo', { required: 'Reference 1 Tel No is required' })} placeholder="Reference 1 Tel No" className="w-full p-2 border rounded" />
            {errors.ref1TelNo && <p className="text-red-500">{errors.ref1TelNo.message}</p>}
            <input {...register('ref2Name', { required: 'Reference 2 Name is required' })} placeholder="Reference 2 Name" className="w-full p-2 border rounded" />
            {errors.ref2Name && <p className="text-red-500">{errors.ref2Name.message}</p>}
            <input {...register('ref2TelNo', { required: 'Reference 2 Tel No is required' })} placeholder="Reference 2 Tel No" className="w-full p-2 border rounded" />
            {errors.ref2TelNo && <p className="text-red-500">{errors.ref2TelNo.message}</p>}
            <input {...register('signedAt', { required: 'Signed At is required' })} placeholder="Signed At" className="w-full p-2 border rounded" />
            {errors.signedAt && <p className="text-red-500">{errors.signedAt.message}</p>}
            <input {...register('signedDay', { required: 'Signed Day is required' })} placeholder="Signed Day (e.g., 15)" className="w-full p-2 border rounded" />
            {errors.signedDay && <p className="text-red-500">{errors.signedDay.message}</p>}
            <input {...register('signedYear', { required: 'Signed Year is required' })} placeholder="Signed Year (e.g., 25)" className="w-full p-2 border rounded" />
            {errors.signedYear && <p className="text-red-500">{errors.signedYear.message}</p>}
            <input {...register('signedAtLender', { required: 'Signed At (Lender) is required' })} placeholder="Signed At (Lender)" className="w-full p-2 border rounded" />
            {errors.signedAtLender && <p className="text-red-500">{errors.signedAtLender.message}</p>}
            <input {...register('signedDayLender', { required: 'Signed Day (Lender) is required' })} placeholder="Signed Day (Lender) (e.g., 15)" className="w-full p-2 border rounded" />
            {errors.signedDayLender && <p className="text-red-500">{errors.signedDayLender.message}</p>}
            <input {...register('signedYearLender', { required: 'Signed Year (Lender) is required' })} placeholder="Signed Year (Lender) (e.g., 25)" className="w-full p-2 border rounded" />
            {errors.signedYearLender && <p className="text-red-500">{errors.signedYearLender.message}</p>}
            <label>Identification Document (Mandatory)</label>
            <input type="file" {...register('identificationFile', { required: 'Identification Document is required' })} className="w-full p-2 border rounded" />
            {errors.identificationFile && <p className="text-red-500">{errors.identificationFile.message}</p>}
            <label>Latest Payslip (Mandatory)</label>
            <input type="file" {...register('payslipFile', { required: 'Latest Payslip is required' })} className="w-full p-2 border rounded" />
            {errors.payslipFile && <p className="text-red-500">{errors.payslipFile.message}</p>}
            <label>Three Months Bank Statement (Mandatory)</label>
            <input type="file" {...register('bankStatementFile', { required: 'Three Months Bank Statement is required' })} className="w-full p-2 border rounded" />
            {errors.bankStatementFile && <p className="text-red-500">{errors.bankStatementFile.message}</p>}
            <label>Client Photo (Mandatory)</label>
            <input type="file" {...register('whatsAppPhotoFile', { required: 'Client Photo is required' })} className="w-full p-2 border rounded" />
            {errors.whatsAppPhotoFile && <p className="text-red-500">{errors.whatsAppPhotoFile.message}</p>}
            <label>Proof Of Residence (Municipality Bill or Rental Contract)</label>
            <input type="file" {...register('proofOfResidenceFile')} className="w-full p-2 border rounded" />
            <label>
              <input type="checkbox" checked={isWalkIn} onChange={(e) => setIsWalkIn(e.target.checked)} /> Walk-in Client
            </label>
            {isWalkIn && (
              <div>
                <SignaturePad ref={(ref) => setSigPad(ref)} canvasProps={{ className: 'signature-pad' }} />
                {sigPad && !sigPad.isEmpty() ? (
                  <p className="text-green-500">Signature captured successfully!</p>
                ) : (
                  <p className="text-red-500">Please provide a signature.</p>
                )}
              </div>
            )}
            <button type="button" onClick={prevStep} className="bg-gray-500 text-white p-2 rounded w-full mb-2">Previous</button>
            <button type="submit" className="bg-blue-500 text-white p-2 rounded w-full">Submit</button>
          </div>
        )}
        {submissionError && (
          <div className="mt-4 p-4 bg-red-100 border border-red-400 text-red-500">
            <h3 className="font-bold">Submission Failed</h3>
            <p>{submissionError}</p>
            {contracts && (
              <div className="mt-2">
                <h4 className="font-semibold">Generated Contracts:</h4>
                <pre className="bg-gray-100 p-2 overflow-auto">{Object.entries(contracts).map(([key, value]) => `${key}:\n${value}\n\n`).join('')}</pre>
                {contracts.pdfUrl && (
                  <a href={contracts.pdfUrl} download="signed_contracts.pdf" className="bg-green-500 text-white p-2 rounded mt-2 inline-block">Download PDF</a>
                )}
              </div>
            )}
          </div>
        )}
        {contracts && !submissionError && (
          <div className="mt-4 p-4 bg-green-100 border border-green-400 text-green-700">
            <h3 className="font-bold">Generated Contracts:</h3>
            <pre className="bg-gray-100 p-2 overflow-auto">{Object.entries(contracts).map(([key, value]) => `${key}:\n${value}\n\n`).join('')}</pre>
            {contracts.pdfUrl && (
              <a href={contracts.pdfUrl} download="signed_contracts.pdf" className="bg-green-500 text-white p-2 rounded mt-2 inline-block">Download PDF</a>
            )}
          </div>
        )}
      </form>
    </div>
  );
};

// Add CSS for signature pad
const styles = `
  .signature-pad {
    border: 1px solid #ccc;
    width: 100%;
    height: 200px;
    margin: 10px 0;
  }
`;

const styleSheet = document.createElement('style');
styleSheet.textContent = styles;
document.head.appendChild(styleSheet);

export default ClientForm;