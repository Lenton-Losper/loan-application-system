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

const chipCls = (active) =>
  `px-3 py-1 rounded-full text-xs font-medium border transition select-none cursor-pointer ` +
  (active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-blue-50');

const LoansFilterChips = ({ value = 'All', onChange, options = DEFAULT_OPTIONS }) => {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          onClick={() => typeof onChange === 'function' && onChange(opt.value)}
          className={chipCls(value === opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
};

export default LoansFilterChips;
