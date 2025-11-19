import React from "react";

const DebitOrderConsentAgreement = () => (
  <div className="mt-8">
    <h2 className="font-bold text-base mb-4 uppercase">DEBIT ORDER CONSENT AGREEMENT</h2>
    <p className="text-sm mb-2">I, John Doe, hereby grant consent to Koniza Financial Services, located at ERF 6239, Samuel Shikomba Street, Windhoek, Namibia, as follows:</p>
    <p className="text-sm mb-2">I authorise Koniza Financial Services to deduct an amount of N$1100.00 monthly via debit order from my account on the 25th of each month for 5 months, starting from 25/10/2025.</p>
    <p className="text-sm mb-2">If the debit order deduction fails on the agreed date due to insufficient funds or any other reason, I consent to Koniza Financial Services attempting a withdrawal from my account at any time thereafter, as they deem necessary, until the outstanding amount is collected.</p>
    <div className="mt-4">
      <p className="text-sm mb-1">Client Banking Details</p>
      <p className="text-sm mb-1">Bank Name: Bank Windhoek</p>
      <p className="text-sm mb-1">Branch Code: BW001</p>
      <p className="text-sm mb-1">Account Number: 1234567890</p>
      <p className="text-sm mb-1">Account Type: Cheque</p>
    </div>
  </div>
);

export default DebitOrderConsentAgreement;
