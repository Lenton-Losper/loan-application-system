import React, { useMemo } from 'react';
import Button from './UI/Button';

// Props:
// - loans: array of loan objects
// - onViewInvoice: fn(loan)
// - onDownloadPdf: fn(loan)
// - onDownloadHtml: fn(loan)
const NextPaymentCard = ({ loans = [], onViewInvoice, onDownloadPdf, onDownloadHtml }) => {
  const nextPayment = useMemo(() => {
    const excludedStatuses = ['Paid Off', 'Cancelled', 'Rejected', 'Awaiting Approval', 'Awaiting Client', 'Awaiting Staff'];
    const active = (loans || []).filter(l => !excludedStatuses.includes(l.status));
    const withDue = active.filter(l => !!l.due_date);
    if (withDue.length === 0) return null;
    const today = new Date(); today.setHours(0,0,0,0);
    const upcoming = withDue
      .map(l => ({ loan: l, due: new Date(l.due_date) }))
      .filter(x => !isNaN(x.due.getTime()))
      .sort((a, b) => a.due - b.due);
    if (upcoming.length === 0) return null;

    let best = upcoming[0];
    let minAbs = Infinity;
    for (const item of upcoming) {
      const diffDays = Math.round((item.due.getTime() - today.getTime()) / 86400000);
      const abs = Math.abs(diffDays);
      if (abs < minAbs) { minAbs = abs; best = item; }
    }
    const diffDays = Math.round((best.due.getTime() - today.getTime()) / 86400000);
    return { loan: best.loan, dueDate: best.due, diffDays, isOverdue: diffDays < 0 };
  }, [loans]);

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '-';
    const day = d.getDate().toString().padStart(2, '0');
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  return (
    <div className="bg-white rounded-lg shadow p-4 border border-gray-200">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-gray-800">Next Payment</h2>
        {nextPayment && (
          <span className={`px-2 py-1 text-xs font-semibold rounded-full ${nextPayment.isOverdue ? 'bg-red-100 text-red-700' : nextPayment.diffDays <= 7 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>
            {nextPayment.isOverdue ? `Overdue by ${Math.abs(nextPayment.diffDays)} day${Math.abs(nextPayment.diffDays) === 1 ? '' : 's'}` :
              nextPayment.diffDays === 0 ? 'Due today' : `Due in ${nextPayment.diffDays} day${nextPayment.diffDays === 1 ? '' : 's'}`}
          </span>
        )}
      </div>
      {nextPayment ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm text-gray-700">
            <div className="flex flex-wrap gap-3">
              <div><span className="text-gray-500">Loan:</span> <span className="font-medium">#{nextPayment.loan.id}</span></div>
              <div><span className="text-gray-500">Monthly Payment:</span> <span className="font-medium">N${parseFloat(nextPayment.loan.monthly_payment || 0).toFixed(2)}</span></div>
              <div><span className="text-gray-500">Due Date:</span> <span className="font-medium">{formatDate(nextPayment.loan.due_date)}</span></div>
              <div><span className="text-gray-500">Outstanding:</span> <span className="font-medium">{
                (() => {
                  const td = nextPayment.loan.total_due != null ? parseFloat(nextPayment.loan.total_due) : NaN;
                  const out = nextPayment.loan.outstanding != null ? parseFloat(nextPayment.loan.outstanding) : NaN;
                  if (!isNaN(td) && isFinite(td)) return `N$${td.toFixed(2)}`;
                  if (!isNaN(out) && isFinite(out)) return `N$${out.toFixed(2)}`;
                  return '-';
                })()
              }</span></div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {typeof onViewInvoice === 'function' && nextPayment.loan.status !== 'Awaiting Approval' && (
              <Button variant="primary" onClick={() => onViewInvoice(nextPayment.loan)}>View Invoice</Button>
            )}
            {typeof onDownloadPdf === 'function' && nextPayment.loan.status !== 'Awaiting Approval' && (
              <Button onClick={() => onDownloadPdf(nextPayment.loan)}>PDF</Button>
            )}
            {typeof onDownloadHtml === 'function' && nextPayment.loan.status !== 'Awaiting Approval' && (
              <Button onClick={() => onDownloadHtml(nextPayment.loan)}>HTML</Button>
            )}
          </div>
        </div>
      ) : (
        <div className="text-sm text-gray-600">No upcoming payments found.</div>
      )}
    </div>
  );
};

export default NextPaymentCard;
