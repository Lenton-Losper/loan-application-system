import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import LoanDetails from '../components/Forms/LoanDetails';
import InvoiceModal from '../components/InvoiceModal';
import { AuthContext } from '../context/AuthContext';
import Button from '../components/UI/Button';
import { enrichLoanForInvoice as enrichInvoiceLoan } from '../utils/invoiceUtils';

const PAGE_SIZE = 5;

const MyLoans = () => {
  const { user } = useContext(AuthContext);
  const [loans, setLoans] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [showLoanDetails, setShowLoanDetails] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showActions, setShowActions] = useState({});
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invoiceLoan, setInvoiceLoan] = useState(null);

  // Row background by status for distinctive coloring
  const getRowBg = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'pending':
        return 'bg-blue-50';
      case 'approved':
        return 'bg-green-50';
      case 'awaiting client':
        return 'bg-indigo-50';
      case 'awaiting staff':
        return 'bg-purple-50';
      case 'outstanding':
        return 'bg-yellow-50';
      case 'paid off':
        return 'bg-emerald-50';
      case 'rejected':
      case 'cancelled':
        return 'bg-red-50';
      default:
        return '';
    }
  };

  useEffect(() => {
    const fetchLoans = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get(apiUrl('/api/loans/my-loans'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setLoans(response.data);
      } catch (err) {
        setError('Error fetching loans: ' + err.message);
      }
    };
    fetchLoans();
  }, [user]);

  // Filter and paginate
  const filteredLoans = loans.filter(loan => {
    const searchable = [
      loan.id?.toString() || '',
      loan.status || '',
      loan.principal_amount?.toString() || '',
      loan.principal_amount_plus_interest?.toString() || '',
      loan.interest_rate?.toString() || '',
      loan.due_date || ''
    ].join(' ').toLowerCase();
    return searchable.includes((searchTerm || '').toLowerCase());
  });

  const totalPages = Math.max(1, Math.ceil(filteredLoans.length / PAGE_SIZE));
  const paginatedLoans = filteredLoans.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => { setCurrentPage(1); }, [searchTerm]);

  const handleShowLoanDetails = (loan) => {
    setSelectedLoan(loan);
    setShowLoanDetails(true);
  };

  const handleCloseLoanDetails = () => {
    setShowLoanDetails(false);
    setSelectedLoan(null);
  };

  // Actions dropdown helpers
  const handleShowActions = (loanId) => {
    setShowActions(prev => {
      const open = !!prev[loanId];
      return open ? {} : { [loanId]: true };
    });
    setTimeout(() => {
      const closeDropdown = (event) => {
        if (!event.target.closest('.relative')) {
          setShowActions({});
          document.removeEventListener('mousedown', closeDropdown);
        }
      };
      document.addEventListener('mousedown', closeDropdown);
    }, 10);
  };
  const handleCloseActions = () => setShowActions({});

  // View Invoice - enrich loan like Client Dashboard before opening InvoiceModal
  const openInvoice = async (loan) => {
    try {
      const enriched = await enrichInvoiceLoan(loan);
      setInvoiceLoan(enriched);
      setShowInvoiceModal(true);
    } catch (err) {
      setInvoiceLoan(loan);
      setShowInvoiceModal(true);
    }
  };

  // View signed contract in new tab (fallback: notify if not found)
  const openSignedContract = async (loan) => {
    try {
      const token = localStorage.getItem('token');
      if (!token) { alert('Please log in to view the contract.'); return; }
      const res = await axios.get(apiUrl(`/api/document/loan/${loan.id}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      const documents = Array.isArray(res.data) ? res.data : (res.data?.documents || []);
      const signed = documents.find(d => (d.document_type || '').toLowerCase() === 'signed contract')
        || documents.find(d => /signed|contract|agreement/i.test(d.document_type || d.file_name || ''))
        || null;
      if (signed && signed.id) {
        try {
          const resp = await fetch(apiUrl(`/api/document/${signed.id}/view`), { headers: { Authorization: `Bearer ${token}` } });
          if (!resp.ok) throw new Error('Open failed');
          const blob = await resp.blob();
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank');
        } catch {}
        return;
      }
      alert('Signed contract not found yet.');
    } catch (e) {
      console.warn('Failed to open signed contract', e);
      alert('Could not open signed contract.');
    }
  };

  return (
    <div className="w-full min-h-screen p-4">
      <h1 className="text-3xl font-extrabold text-blue-800 mb-4 border-b-2 border-blue-200 pb-2">My Loans</h1>
      {error && <div className="p-2 rounded-lg mb-2 bg-red-100 text-red-700">{error}</div>}
      {/* Search (left) and Pagination (right) like My Loan Contracts */}
      <div className="mb-4 flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="w-full sm:max-w-xs">
          <input
            type="text"
            placeholder="Search loans..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-1">
          <Button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            variant="primary"
            size="sm"
            className="rounded-l-lg"
            title="First"
          >
            &#171;
          </Button>
          <Button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            variant="primary"
            size="sm"
            className="rounded-none border-l-0"
            title="Previous"
          >
            &#8249;
          </Button>
          <span className="px-3 py-1 border border-gray-300 bg-blue-50 rounded-none text-blue-700 font-semibold">
            Page {currentPage} of {totalPages}
          </span>
          <Button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages}
            variant="primary"
            size="sm"
            className="rounded-none border-l-0"
            title="Next"
          >
            &#8250;
          </Button>
          <Button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages}
            variant="primary"
            size="sm"
            className="rounded-r-lg border-l-0"
            title="Last"
          >
            &#187;
          </Button>
        </div>
      </div>

      {/* Desktop/Tablet table */}
      <div className="hidden md:block overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Principal</th>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Total</th>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Rate</th>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Due Date</th>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Outstanding</th>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedLoans.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-sm text-gray-500">No loans found.</td>
                </tr>
              )}
              {paginatedLoans.map((loan, idx) => {
                // Prefer server-provided total_due (includes penalties) and fall back to computed base outstanding
                let outstanding = '-';
                if (loan.total_due !== undefined && loan.total_due !== null) {
                  outstanding = `N$${Number(loan.total_due).toFixed(2)}`;
                } else if (
                  loan.principal_amount_plus_interest &&
                  loan.repayments &&
                  Array.isArray(loan.repayments)
                ) {
                  const paid = loan.repayments.reduce(
                    (sum, r) => {
                      const val = Number(r.amount ?? r.amount_paid);
                      return isNaN(val) ? sum : sum + val;
                    },
                    0
                  );
                  const total = Number(loan.principal_amount_plus_interest);
                  outstanding =
                    isNaN(total) || isNaN(paid)
                      ? '-'
                      : `N$${(total - paid).toFixed(2)}`;
                }
                return (
                  <tr key={loan.id} className={`transition-colors duration-150 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-50`}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{loan.principal_amount ? `N$${loan.principal_amount}` : '-'}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                      <span className="text-sm text-gray-900">{loan.principal_amount_plus_interest ? `N$${loan.principal_amount_plus_interest}` : '-'}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                      <span className="text-sm text-gray-900">{loan.interest_rate ? `${loan.interest_rate}%` : '-'}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{loan.due_date ? (() => {
                        const date = new Date(loan.due_date);
                        const day = date.getDate().toString().padStart(2, '0');
                        const month = (date.getMonth() + 1).toString().padStart(2, '0');
                        const year = date.getFullYear();
                        return `${day}/${month}/${year}`;
                      })() : '-'}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{outstanding}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        loan.status === 'Approved'
                          ? 'bg-green-100 text-green-800'
                          : loan.status === 'Rejected'
                          ? 'bg-red-100 text-red-800'
                          : loan.status === 'Outstanding'
                          ? 'bg-yellow-100 text-yellow-800'
                          : loan.status === 'Paid Off'
                          ? 'bg-gray-100 text-gray-800'
                          : loan.status === 'Pending'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {loan.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm">
                      <div className="relative" onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          onClick={() => handleShowActions(loan.id)}
                          variant="action"
                        >
                          Actions <span className="ml-1">▼</span>
                        </Button>
                        {showActions[loan.id] && (
                          <div className="absolute right-0 mt-1 bg-white border border-gray-200 shadow-lg rounded-lg z-50 w-44">
                            <div className="py-1">
                              {loan.status === 'Awaiting Approval' && (
                                <button
                                  onClick={() => { handleShowLoanDetails(loan); handleCloseActions(); }}
                                  className="block w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                                >
                                  View Details
                                </button>
                              )}
                              {/* Show View Contract for non-intermediate statuses */}
                              {!['Pending','Awaiting Client','Awaiting Staff','Awaiting Approval','Rejected','Cancelled'].includes(loan.status) && (
                                <button
                                  onClick={() => { openSignedContract(loan); handleCloseActions(); }}
                                  className="block w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50"
                                >
                                  View Contract
                                </button>
                              )}
                              {/* View Invoice when not in intermediate statuses */}
                              {!['Awaiting Client','Awaiting Staff','Awaiting Approval','Pending','Cancelled'].includes(loan.status) && (
                                <button
                                  onClick={() => { openInvoice(loan); handleCloseActions(); }}
                                  className="block w-full text-left px-3 py-2 text-sm text-green-700 hover:bg-green-50"
                                >
                                  View Invoice
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
        </table>
      </div>

      {/* Mobile cards (uniform left-border style) */}
      <div className="md:hidden mt-4 space-y-4">
        {paginatedLoans.length === 0 ? (
          <div className="bg-white p-4 rounded-lg shadow text-center text-gray-500">No loans found.</div>
        ) : (
          paginatedLoans.map((loan, idx) => {
            // Prefer server-provided total_due
            let outstanding = '-';
            if (loan.total_due !== undefined && loan.total_due !== null) {
              outstanding = `N$${Number(loan.total_due).toFixed(2)}`;
            } else if (loan.principal_amount_plus_interest && loan.repayments && Array.isArray(loan.repayments)) {
              const paid = loan.repayments.reduce((sum, r) => {
                const val = Number(r.amount ?? r.amount_paid);
                return isNaN(val) ? sum : sum + val;
              }, 0);
              const total = Number(loan.principal_amount_plus_interest);
              outstanding = isNaN(total) || isNaN(paid) ? '-' : `N$${(total - paid).toFixed(2)}`;
            }
            return (
              <div
                key={loan.id}
                className={`p-4 rounded-lg shadow bg-white border-l-4 ${
                  loan.status === 'Approved'
                    ? 'border-green-500'
                    : loan.status === 'Rejected'
                    ? 'border-red-500'
                    : loan.status === 'Outstanding'
                    ? 'border-yellow-500'
                    : loan.status === 'Pending'
                    ? 'border-blue-500'
                    : 'border-gray-300'
                }`}
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="font-bold">Principal: {loan.principal_amount ? `N$${loan.principal_amount}` : '-'}</span>
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                    loan.status === 'Outstanding'
                      ? 'bg-yellow-100 text-yellow-800'
                      : loan.status === 'Paid Off'
                      ? 'bg-green-100 text-green-800'
                      : loan.status === 'Rejected'
                      ? 'bg-red-100 text-red-800'
                      : loan.status === 'Pending'
                      ? 'bg-blue-100 text-blue-800'
                      : loan.status === 'Approved'
                      ? 'bg-green-50 text-green-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {loan.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm mb-4">
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Total</div>
                    <div className="font-medium">{loan.principal_amount_plus_interest ? `N$${loan.principal_amount_plus_interest}` : '-'}</div>
                  </div>
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Outstanding</div>
                    <div className="font-medium">{outstanding}</div>
                  </div>
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Rate</div>
                    <div className="font-medium">{loan.interest_rate ? `${loan.interest_rate}%` : '-'}</div>
                  </div>
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Due Date</div>
                    <div className="font-medium">{loan.due_date ? (() => { const d = new Date(loan.due_date); const dd = d.getDate().toString().padStart(2,'0'); const mm = (d.getMonth()+1).toString().padStart(2,'0'); const yy = d.getFullYear(); return `${dd}/${mm}/${yy}`; })() : '-'}</div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={() => handleShowActions(loan.id)}
                    variant="action"
                    className="flex-1"
                  >
                    Actions <span className="ml-1">▼</span>
                  </Button>
                  {showActions[loan.id] && (
                    <div className="fixed inset-0 bg-black bg-opacity-30 flex items-center justify-center z-50">
                      <div className="bg-white rounded-lg shadow-xl w-11/12 max-w-sm overflow-hidden">
                        <div className="p-3 bg-gray-50 border-b flex justify-between items-center">
                          <h3 className="text-lg font-semibold">Loan Actions</h3>
                          <button onClick={() => setShowActions({})} className="text-gray-500 hover:text-gray-700 text-xl font-bold">&times;</button>
                        </div>
                        <div className="p-2">
                          {loan.status === 'Awaiting Approval' && (
                            <button
                              onClick={() => { handleShowLoanDetails(loan); setShowActions({}); }}
                              className="block w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-gray-100 border-b"
                            >
                              View Details
                            </button>
                          )}
                          {!['Pending','Awaiting Client','Awaiting Staff','Awaiting Approval','Rejected','Cancelled'].includes(loan.status) && (
                            <button
                              onClick={() => { openSignedContract(loan); setShowActions({}); }}
                              className="block w-full text-left px-4 py-3 text-sm text-blue-600 hover:bg-blue-50 border-b"
                            >
                              View Contract
                            </button>
                          )}
                          {!['Awaiting Client','Awaiting Staff','Awaiting Approval','Pending','Cancelled'].includes(loan.status) && (
                            <button
                              onClick={() => { openInvoice(loan); setShowActions({}); }}
                              className="block w-full text-left px-4 py-3 text-sm text-green-700 hover:bg-green-50"
                            >
                              View Invoice
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Loan Details Modal */}
      {showLoanDetails && selectedLoan && (
        <LoanDetails
          loan={selectedLoan}
          onClose={handleCloseLoanDetails}
          canApprove={false}
          canReject={false}
          canRevertToPending={false}
        />
      )}

      {/* Invoice Modal */}
      {showInvoiceModal && invoiceLoan && (
        <InvoiceModal
          visible={showInvoiceModal}
          loan={invoiceLoan}
          onClose={() => { setShowInvoiceModal(false); setInvoiceLoan(null); }}
        />
      )}
    </div>
  );
};

export default MyLoans;
