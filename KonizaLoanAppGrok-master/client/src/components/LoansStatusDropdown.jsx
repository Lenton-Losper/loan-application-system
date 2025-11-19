import React from 'react';

// Props:
// - value: current filter string
// - onChange: fn(newValue)
// - options: optional array of {label, value}
const DEFAULT_OPTIONS = [
  { label: 'All', value: 'All' },
  { label: 'Active', value: 'Active' },
  { label: 'Pending', value: 'Pending' },
  { label: 'Awaiting Client', value: 'Awaiting Client' },
  { label: 'Awaiting Staff', value: 'Awaiting Staff' },
  { label: 'Outstanding', value: 'Outstanding' },
  { label: 'Paid Off', value: 'Paid Off' },
  { label: 'Rejected', value: 'Rejected' },
  { label: 'Cancelled', value: 'Cancelled' },
];

const LoansStatusDropdown = ({ value = 'All', onChange, options = DEFAULT_OPTIONS, className = '' }) => {
  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <label className="text-sm text-gray-600 hidden sm:block" htmlFor="statusFilter">Status</label>
      <select
        id="statusFilter"
        value={value}
        onChange={(e) => typeof onChange === 'function' && onChange(e.target.value)}
        className="min-w-[180px] sm:min-w-[220px] p-2 border border-gray-300 rounded-lg bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {options.map(opt => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
};

export default LoansStatusDropdown;
