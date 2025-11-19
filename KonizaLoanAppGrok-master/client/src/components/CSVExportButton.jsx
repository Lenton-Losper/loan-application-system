import React from 'react';

// Props:
// - data: array of objects (rows already filtered/sorted)
// - columns: array of { key, header, accessor?: (row) => any }
// - fileName: string
// - className: string
const defaultColumns = [
  { key: 'id', header: 'Loan ID' },
  { key: 'principal_amount', header: 'Principal', accessor: r => parseFloat(r.principal_amount || 0).toFixed(2) },
  { key: 'principal_amount_plus_interest', header: 'Total', accessor: r => parseFloat(r.principal_amount_plus_interest || 0).toFixed(2) },
  { key: 'interest_rate', header: 'Rate (%)', accessor: r => parseFloat(r.interest_rate || 0).toFixed(2) },
  { key: 'duration_months', header: 'Duration (months)' },
  { key: 'monthly_payment', header: 'Monthly Payment', accessor: r => parseFloat(r.monthly_payment || 0).toFixed(2) },
  { key: 'due_date', header: 'Due Date' },
  { key: 'outstanding', header: 'Outstanding', accessor: r => {
    const td = r.total_due != null ? parseFloat(r.total_due) : NaN;
    const out = r.outstanding != null ? parseFloat(r.outstanding) : NaN;
    const val = !Number.isNaN(td) ? td : (!Number.isNaN(out) ? out : 0);
    return val.toFixed(2);
  } },
  { key: 'status', header: 'Status' },
  { key: 'application_type', header: 'Type' },
];

function toCsv(rows, cols) {
  const escape = (val) => {
    const s = val == null ? '' : String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };
  const header = cols.map(c => escape(c.header)).join(',');
  const body = rows.map(r => cols.map(c => escape(c.accessor ? c.accessor(r) : r[c.key])).join(',')).join('\n');
  return header + '\n' + body + '\n';
}

const CSVExportButton = ({ data = [], columns = defaultColumns, fileName = 'loans.csv', className = '' }) => {
  const handleExport = () => {
    try {
      const csv = toCsv(data, columns);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('CSV export failed', e);
      alert('Failed to export CSV');
    }
  };

  return (
    <button onClick={handleExport} className={`px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm hover:bg-gray-50 ${className}`}>
      Export CSV
    </button>
  );
};

export default CSVExportButton;
