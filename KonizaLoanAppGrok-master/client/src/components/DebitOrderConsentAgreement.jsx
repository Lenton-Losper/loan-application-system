import React from "react";

const DebitOrderConsentAgreement = ({ companyName = 'the Lender', companyAddress = 'our business address', clientName = '', amount = '____', dayOfMonth = '____', months = '____', startDate = '______________________________', bankName = '', branchCode = '', accountNumber = '', accountType = '' }) => (
  <div className="mt-8">
    <h2 className="font-bold text-base mb-4 uppercase">DEBIT ORDER CONSENT AGREEMENT</h2>
    <p className="text-sm mb-2">I, {clientName || '______________________________'}, hereby grant consent to {companyName}, located at {companyAddress}, as follows:</p>
    <p className="text-sm mb-2">I authorise {companyName} to deduct an amount of N${amount} monthly via debit order from my account on the {dayOfMonth} of each month for {months} months, starting from {startDate}.</p>
    <p className="text-sm mb-2">If the debit order deduction fails on the agreed date due to insufficient funds or any other reason, I consent to {companyName} attempting a withdrawal from my account at any time thereafter, as they deem necessary, until the outstanding amount is collected.</p>
    <div className="mt-4">
      <p className="text-sm mb-1">Client Banking Details</p>
      <p className="text-sm mb-1">Bank Name: {bankName || '________________________________________'}</p>
      <p className="text-sm mb-1">Branch Code: {branchCode || '_____________________________________'} </p>
      <p className="text-sm mb-1">Account Number: {accountNumber || '__________________________________'}</p>
      <p className="text-sm mb-1">Account Type: {accountType || 'Cheque           Savings          Transmission'}</p>
    </div>
  </div>
);

export default DebitOrderConsentAgreement;
