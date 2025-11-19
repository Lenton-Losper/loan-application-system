import React, { useMemo } from 'react';
import Button from './UI/Button';

// Props:
// - loans: array
// - onViewInvoice: fn(loan)
const DueAlertsStrip = ({ loans = [], onViewInvoice }) => {
  const { overdue, dueSoon } = useMemo(() => {
    const today = new Date(); today.setHours(0,0,0,0);
  const active = (loans || []).filter(l => !['Paid Off', 'Cancelled', 'Rejected', 'Awaiting Approval'].includes(l.status));
    const parsed = active.map(l => ({ loan: l, due: l.due_date ? new Date(l.due_date) : null }))
      .filter(x => x.due && !isNaN(x.due.getTime()));
    const overdue = parsed.filter(x => x.due < today);
    const dueSoon = parsed.filter(x => x.due >= today && (x.due - today) / 86400000 <= 7);
    return { overdue, dueSoon };
  }, [loans]);

  if (overdue.length === 0 && dueSoon.length === 0) return null;

  return (
    <div className="mb-4 flex flex-col gap-2">
      {overdue.length > 0 && (
        <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">
          <span className="text-sm">{overdue.length} loan(s) overdue</span>
          {typeof onViewInvoice === 'function' && (
            <div className="flex gap-2">
              {overdue.slice(0,3).map(x => (
                <Button key={x.loan.id} size="sm" variant="primary" onClick={() => onViewInvoice(x.loan)}>Loan #{x.loan.id}</Button>
              ))}
            </div>
          )}
        </div>
      )}
      {dueSoon.length > 0 && (
        <div className="flex items-center justify-between bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-lg px-3 py-2">
          <span className="text-sm">{dueSoon.length} loan(s) due within 7 days</span>
          {typeof onViewInvoice === 'function' && (
            <div className="flex gap-2">
              {dueSoon.slice(0,3).map(x => (
                <Button key={x.loan.id} size="sm" onClick={() => onViewInvoice(x.loan)}>Loan #{x.loan.id}</Button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DueAlertsStrip;
