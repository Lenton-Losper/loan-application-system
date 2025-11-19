import React from 'react';

const getStatusColor = (status) => {
  switch (status) {
    case 'Approved':
      return 'bg-green-100 text-green-700';
    case 'Rejected':
      return 'bg-red-100 text-red-700';
    case 'Outstanding':
      return 'bg-yellow-100 text-yellow-700';
    case 'Paid Off':
      return 'bg-gray-100 text-gray-700';
    case 'Pending':
      return 'bg-blue-100 text-blue-700';
    default:
      return 'bg-gray-50 text-gray-500';
  }
};

const ClientLoanHistory = ({ clientLoans, loadingLoans }) => {
  return (
    <div className="col-span-2">
      {loadingLoans ? (
        <div className="text-center py-8">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <p className="mt-2 text-gray-600">Loading loan history...</p>
        </div>
      ) : clientLoans.length > 0 ? (
        <div className="space-y-4">
          {clientLoans.map((loan) => {
            // Calculate outstanding base and prefer server-provided total_due (includes penalties)
            const principalPlusInterest = parseFloat(loan.principal_amount_plus_interest) || 0;
            const totalRepayments = loan.repayments ? 
              loan.repayments.reduce((sum, repayment) => sum + (parseFloat(repayment.amount_paid) || 0), 0) : 0;
            const baseOutstanding = principalPlusInterest - totalRepayments;
            const displayedOutstanding = (loan.total_due !== undefined && loan.total_due !== null)
              ? parseFloat(loan.total_due)
              : baseOutstanding;

            return (
              <div key={loan.id} className="border rounded-lg p-4 bg-white shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Loan Basic Info */}
                  <div className="space-y-2">
                    <h4 className="font-semibold text-gray-800 text-lg">Loan #{loan.id}</h4>
                    {loan.loan_reason_name && (
                      <div className="flex items-center">
                        <span className="font-medium w-20">Reason:</span>
                        <span className="text-gray-700">{loan.loan_reason_name}</span>
                      </div>
                    )}
                    <div className="flex items-center">
                      <span className="font-medium w-20">Status:</span>
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(loan.status)}`}>
                        {loan.status}
                      </span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-medium w-20">Created:</span>
                      <span className="text-gray-700">
                        {loan.created_at ? (() => {
                          const date = new Date(loan.created_at);
                          const day = date.getDate().toString().padStart(2, '0');
                          const month = (date.getMonth() + 1).toString().padStart(2, '0');
                          const year = date.getFullYear();
                          return `${day}/${month}/${year}`;
                        })() : '-'}
                      </span>
                    </div>
                    {loan.status === 'Rejected' && loan.rejection_reason && (
                      <div className="mt-2 p-2 bg-red-50 rounded border border-red-200">
                        <span className="font-medium text-red-800">Rejection Reason:</span>
                        <p className="text-red-700 text-sm mt-1">{loan.rejection_reason}</p>
                      </div>
                    )}
                  </div>

                  {/* Financial Details */}
                  <div className="space-y-2">
                    <h5 className="font-semibold text-gray-700">Financial Details</h5>
                    <div className="flex items-center">
                      <span className="font-medium w-24">Principal:</span>
                      <span className="text-gray-700">N${parseFloat(loan.principal_amount || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-medium w-24">Interest:</span>
                      <span className="text-gray-700">{loan.interest_rate}%</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-medium w-24">Total Due:</span>
                      <span className="text-gray-700">N${principalPlusInterest.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-medium w-24">Monthly:</span>
                      <span className="text-gray-700">N${parseFloat(loan.monthly_payment || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-medium w-24">Outstanding:</span>
                      <span className={`font-semibold ${displayedOutstanding <= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        N${displayedOutstanding.toFixed(2)}
                      </span>
                    </div>
                    {loan.penalty_interest > 0 && (
                      <div className="flex items-center text-sm text-gray-600">
                        <span className="font-medium w-24">Overdue Interest:</span>
                        <span>N${parseFloat(loan.penalty_interest).toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  {/* Dates and Duration */}
                  <div className="space-y-2">
                    <h5 className="font-semibold text-gray-700">Timeline</h5>
                    <div className="flex items-center">
                      <span className="font-medium w-20">Duration:</span>
                      <span className="text-gray-700">{loan.duration_months} months</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-medium w-20">Start:</span>
                      <span className="text-gray-700">
                        {loan.start_date ? (() => {
                          const date = new Date(loan.start_date);
                          const day = date.getDate().toString().padStart(2, '0');
                          const month = (date.getMonth() + 1).toString().padStart(2, '0');
                          const year = date.getFullYear();
                          return `${day}/${month}/${year}`;
                        })() : '-'}
                      </span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-medium w-20">Due:</span>
                      <span className="text-gray-700">
                        {loan.due_date ? (() => {
                          const date = new Date(loan.due_date);
                          const day = date.getDate().toString().padStart(2, '0');
                          const month = (date.getMonth() + 1).toString().padStart(2, '0');
                          const year = date.getFullYear();
                          return `${day}/${month}/${year}`;
                        })() : '-'}
                      </span>
                    </div>
                    {loan.repayments && loan.repayments.length > 0 && (
                      <div className="mt-2">
                        <span className="font-medium text-gray-700">Repayments: {loan.repayments.length}</span>
                        <div className="text-sm text-gray-600">
                          Total Paid: N${totalRepayments.toFixed(2)}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          Last Payment: {(() => {
                            const date = new Date(loan.repayments[loan.repayments.length - 1].payment_date);
                            const day = date.getDate().toString().padStart(2, '0');
                            const month = (date.getMonth() + 1).toString().padStart(2, '0');
                            const year = date.getFullYear();
                            return `${day}/${month}/${year}`;
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-8">
          <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p className="text-gray-600 text-lg">No loan history</p>
          <p className="text-gray-500 text-sm mt-2">This client has no loan records</p>
        </div>
      )}
    </div>
  );
};

export default ClientLoanHistory;