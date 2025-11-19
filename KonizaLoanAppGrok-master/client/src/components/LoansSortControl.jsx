import React from 'react';

// Props: value { key, dir }, onChange({ key, dir })
// keys: 'id' | 'principal' | 'outstanding' | 'due_date'
const LoansSortControl = ({ value = { key: 'id', dir: 'desc' }, onChange }) => {
  const setKey = (key) => typeof onChange === 'function' && onChange({ key, dir: value.dir });
  const toggleDir = () => typeof onChange === 'function' && onChange({ key: value.key, dir: value.dir === 'asc' ? 'desc' : 'asc' });

  return (
    <div className="flex items-center gap-2">
      <label className="text-sm text-gray-600">Sort:</label>
      <select
        className="p-2 border border-gray-300 rounded-lg text-sm"
        value={value.key}
        onChange={(e) => setKey(e.target.value)}
      >
        <option value="id">Loan ID</option>
        <option value="principal">Principal</option>
        <option value="outstanding">Outstanding</option>
        <option value="due_date">Due Date</option>
      </select>
      <button type="button" onClick={toggleDir} className="px-2 py-1 border border-gray-300 rounded text-sm">
        {value.dir === 'asc' ? 'Asc' : 'Desc'}
      </button>
    </div>
  );
};

export default LoansSortControl;
