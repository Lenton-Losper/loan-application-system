import React from 'react';
import PhoneInput from '../UI/PhoneInput';

const OccupationInfoForm = ({
  formData,
  setFormData,
  formErrors,
  readOnly = false
}) => {
  return (
    <div className="bg-yellow-50 rounded-lg shadow p-6">
      <div className="flex items-center mb-6">
        <svg className="w-6 h-6 text-yellow-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M9 9h6v6H9z" />
        </svg>
        <h3 className="text-lg font-semibold text-yellow-700">Occupation Information</h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Occupation *</label>
          <input
            type="text"
            value={formData.occupation || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, occupation: e.target.value })}
            placeholder="Occupation"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.occupation && <p className="text-red-500 text-xs mt-1">{formErrors.occupation}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Employer Name *</label>
          <input
            type="text"
            value={formData.employer_name || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, employer_name: e.target.value })}
            placeholder="Employer Name"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.employer_name && <p className="text-red-500 text-xs mt-1">{formErrors.employer_name}</p>}
        </div>
        <div>
          <PhoneInput
            label="Employer Phone"
            value={formData.employer_phone || ''}
            onChange={(combined) => !readOnly && setFormData({ ...formData, employer_phone: combined })}
            required={!readOnly}
            readOnly={readOnly}
          />
          {!readOnly && formErrors.employer_phone && <p className="text-red-500 text-xs mt-1">{formErrors.employer_phone}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Employer Address *</label>
          <input
            type="text"
            value={formData.employer_address || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, employer_address: e.target.value })}
            placeholder="Employer Address"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.employer_address && <p className="text-red-500 text-xs mt-1">{formErrors.employer_address}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Payslip Number *</label>
          <input
            type="text"
            value={formData.payslip_number || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, payslip_number: e.target.value })}
            placeholder="Payslip Number"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.payslip_number && <p className="text-red-500 text-xs mt-1">{formErrors.payslip_number}</p>}
        </div>
      </div>
    </div>
  );
};

export default OccupationInfoForm;