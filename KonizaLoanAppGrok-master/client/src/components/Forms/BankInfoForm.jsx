import React from 'react';

const ACCOUNT_TYPES = ['Cheque', 'Savings', 'Transmission'];
const NAMIBIAN_BANKS = [
  'Bank Windhoek',
  'First National Bank (FNB) Namibia',
  'Standard Bank Namibia',
  'Nedbank Namibia',
  'Letshego Bank Namibia',
];
const BankInfoForm = ({
  formData,
  setFormData,
  formErrors,
  readOnly = false
}) => {
  return (
    
    <div className="bg-green-50 rounded-lg shadow p-6">
      <div className="flex items-center mb-6">
        <svg className="w-6 h-6 text-green-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <rect width="20" height="12" x="2" y="6" rx="2" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <h3 className="text-lg font-semibold text-green-700">Bank Information</h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Bank Name *</label>
          {readOnly ? (
            <input
              type="text"
              value={formData.bank_name || ''}
              readOnly
              placeholder="Bank Name"
              className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none ${readOnly ? 'bg-gray-100' : ''}`}
              required
            />
          ) : (
            <select
              value={formData.bank_name || ''}
              onChange={e => setFormData({ ...formData, bank_name: e.target.value })}
              className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500`}
              required
            >
              <option value="">Select Bank</option>
              {NAMIBIAN_BANKS.map(bank => (
                <option key={bank} value={bank}>{bank}</option>
              ))}
            </select>
          )}
          {!readOnly && formErrors.bank_name && <p className="text-red-500 text-xs mt-1">{formErrors.bank_name}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Branch Code *</label>
          <input
            type="text"
            value={formData.branch_code || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, branch_code: e.target.value })}
            placeholder="Branch Code"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.branch_code && <p className="text-red-500 text-xs mt-1">{formErrors.branch_code}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Account Number *</label>
          <input
            type="text"
            value={formData.account_number || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, account_number: e.target.value })}
            placeholder="Account Number"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.account_number && <p className="text-red-500 text-xs mt-1">{formErrors.account_number}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Account Type *</label>
          <select
            value={formData.account_type || ''}
            disabled={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, account_type: e.target.value })}
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          >
            <option value="">Select Account Type</option>
            {ACCOUNT_TYPES.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          {!readOnly && formErrors.account_type && <p className="text-red-500 text-xs mt-1">{formErrors.account_type}</p>}
        </div>
      </div>
    </div>
  );
};

export default BankInfoForm;