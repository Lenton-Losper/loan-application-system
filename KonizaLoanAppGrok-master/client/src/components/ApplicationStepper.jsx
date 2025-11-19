import React from 'react';
import Button from './UI/Button';

// Props:
// - loans: array of loans (to locate online Pending/Awaiting Client)
// - onContinue: fn(loan)
const ApplicationStepper = ({ loans = [], onContinue }) => {
  // Only consider online loans that are in client-actionable pre-approval states
  const pendingLoan = (loans || []).find(l => ['Pending', 'Awaiting Client'].includes(l.status) && l.application_type === 'Online');

  if (!pendingLoan) {
    return (
      <div className="bg-white rounded-lg shadow p-4 border border-gray-200">
        <h2 className="text-lg font-semibold text-gray-800 mb-2">Application Status</h2>
        <div className="text-sm text-gray-600">No active online application steps to complete.</div>
      </div>
    );
  }

  const steps = [
    { key: 'photo', label: 'Capture Photo', done: pendingLoan.status !== 'Pending' ? true : false },
    { key: 'docs', label: 'Upload Docs', done: pendingLoan.status !== 'Pending' ? true : false },
    { key: 'refs', label: 'Provide References', done: false },
    { key: 'sign', label: 'Sign Contract', done: pendingLoan.status === 'Awaiting Staff' },
    { key: 'await', label: 'Await Staff', done: pendingLoan.status === 'Awaiting Staff' },
  ];
  const nextLabel = pendingLoan.status === 'Awaiting Client' ? 'Review & Submit Contract' : 'Capture Photo & Sign Contract';

  return (
    <div className="bg-white rounded-lg shadow p-4 border border-gray-200">
      <h2 className="text-lg font-semibold text-gray-800 mb-2">Application Status</h2>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {steps.map((s, i) => (
            <div key={s.key} className="flex items-center gap-2 text-sm">
              <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full border ${s.done ? 'bg-green-100 border-green-300 text-green-700' : 'bg-gray-100 border-gray-300 text-gray-500'}`}>{s.done ? '✓' : i + 1}</span>
              <span className={`${s.done ? 'text-gray-700' : 'text-gray-500'}`}>{s.label}</span>
              {i < steps.length - 1 && <span className="mx-1 text-gray-400">→</span>}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm text-gray-600">Next: <span className="font-medium text-gray-800">{nextLabel}</span></div>
          {typeof onContinue === 'function' && (
            <Button variant="primary" onClick={() => onContinue(pendingLoan)}>Continue Application</Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ApplicationStepper;
