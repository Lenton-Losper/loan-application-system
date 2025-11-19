import React, { useState, useEffect, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { apiUrl } from '../config/api';
import { AuthContext } from '../context/AuthContext';
import LoanEditForm from '../components/Forms/LoanEditForm';
import LoanDetails from '../components/Forms/LoanDetails';
import Button from '../components/UI/Button';
import KpiCard from '../components/Admin/KpiCard';
import { loansMetrics, toCurrency } from '../utils/adminMetrics';
import { exportToCsv } from '../utils/adminExport';
import ResponsiveTable from '../components/ResponsiveTable';
import LoansStatusDropdown from '../components/LoansStatusDropdown';

// Heroicons SVGs for section icons
const UserIcon = () => (
  <svg className="w-6 h-6 text-blue-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <circle cx="12" cy="8" r="4" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 20v-2a6 6 0 0112 0v2" />
  </svg>
);
const CashIcon = () => (
  <svg className="w-6 h-6 text-yellow-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <rect width="20" height="12" x="2" y="6" rx="2" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const RepaymentIcon = () => (
  <svg className="w-6 h-6 text-green-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3" />
    <circle cx="12" cy="12" r="10" />
  </svg>
);

// Repayment Form Popout
const RepaymentForm = ({ loan, clientId, onClose, onSuccess }) => {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async e => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        apiUrl(`/api/loans/${loan.id}/repayments`),
        { 
          client_id: clientId, 
          amount_paid: amount, 
          payment_date: date,
          payment_method: paymentMethod,
          payment_reference: paymentReference || null
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage('Repayment entered successfully!');
      setAmount('');
      setDate('');
      setPaymentMethod('');
      setPaymentReference('');
      if (onSuccess) onSuccess();
    } catch (err) {
      setMessage('Error entering repayment.');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-6 text-gray-600 hover:text-red-600 text-3xl font-bold z-10"
          title="Close"
        >
          &times;
        </button>
        <h3 className="text-xl font-bold mb-4 text-green-700 flex items-center">
          <RepaymentIcon /> Enter Repayment
        </h3>
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block font-semibold mb-1">Amount</label>
            <input
              type="number"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-green-500"
              min="0.01"
              step="0.01"
            />
          </div>
          <div className="mb-6">
            <label className="block font-semibold mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-green-500"
            />
          </div>
          <div className="mb-4">
            <label className="block font-semibold mb-1">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={e => setPaymentMethod(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-green-500"
            >
              <option value="">Select method</option>
              <option value="Cash">Cash</option>
              <option value="EFT/Bank Transfer">EFT/Bank Transfer</option>
              <option value="Debit Order">Debit Order</option>
              <option value="Card (POS/Speedpoint)">Card (POS/Speedpoint)</option>
              <option value="PayToday">PayToday</option>
              <option value="PayPulse">PayPulse</option>
              <option value="PayPulse (Bank Windhoek)">PayPulse (Bank Windhoek)</option>
              <option value="BlueWallet">BlueWallet</option>
              <option value="FNB eWallet/Pay2Cell">FNB eWallet/Pay2Cell</option>
              <option value="ATM Cash Deposit">ATM Cash Deposit</option>
              <option value="Stop Order">Stop Order</option>
              <option value="MTC Pay">MTC Pay</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="mb-6">
            <label className="block font-semibold mb-1">Reference (optional)</label>
            <input
              type="text"
              value={paymentReference}
              onChange={e => setPaymentReference(e.target.value)}
              placeholder="e.g., EFT ref, slip no., Txn ID"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-green-500"
            />
          </div>
          <div className="flex justify-end gap-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition font-medium"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="px-4 py-2 bg-green-50 text-green-700 rounded-lg hover:bg-green-100 transition font-medium"
            >
              Submit Repayment
            </button>
          </div>
          {message && <div className="mt-4 text-green-700 text-center">{message}</div>}
        </form>
      </div>
    </div>
  );
};

// Loan Edit Form Popout


// Add the RejectionForm component after the existing components
const RejectionForm = ({ loan, onClose, onSuccess }) => {
  const [rejectionReason, setRejectionReason] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('token');
      await axios.put(
        apiUrl(`/api/loans/${loan.id}/reject`),
        { rejection_reason: rejectionReason },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage('Loan rejected successfully!');
      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 1500);
    } catch (err) {
      setMessage('Error rejecting loan.');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-6 text-gray-600 hover:text-red-600 text-3xl font-bold z-10"
          title="Close"
        >
          &times;
        </button>
        <h3 className="text-xl font-bold mb-4 text-red-700 flex items-center">
          Reject Loan
        </h3>
        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <label className="block font-semibold mb-1">Rejection Reason (Optional)</label>
            <textarea
              value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-red-500 h-24 resize-none"
              placeholder="Enter reason for rejection..."
            />
          </div>
          <div className="flex justify-end gap-4">
            <button 
              type="button" 
              onClick={onClose}
              className="px-4 py-2 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition font-medium"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="px-4 py-2 bg-red-50 text-red-700 rounded-lg hover:bg-red-100 transition font-medium"
            >
              Reject Loan
            </button>
          </div>
          {message && <div className="mt-4 text-green-700 text-center">{message}</div>}
        </form>
      </div>
    </div>
  );
};

// Cancel Form component
const CancelForm = ({ loan, onClose, onSuccess }) => {
  const [cancelReason, setCancelReason] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/loans/${loan.id}/cancel`), { cancel_reason: cancelReason }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessage('Loan cancelled successfully!');
      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 1000);
    } catch (err) {
      setMessage('Error cancelling loan.');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-6 text-gray-600 hover:text-red-600 text-3xl font-bold z-10"
          title="Close"
        >
          &times;
        </button>
        <h3 className="text-xl font-bold mb-4 text-gray-800">Cancel Loan</h3>
        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <label className="block font-semibold mb-1">Cancellation Reason (required)</label>
            <textarea
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-gray-500 h-28 resize-none"
              placeholder="Enter reason for cancellation..."
              required
            />
          </div>
          <div className="flex justify-end gap-4">
            <button type="button" onClick={onClose} className="px-4 py-2 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100">Cancel</button>
            <button type="submit" className="px-4 py-2 bg-red-50 text-red-700 rounded-lg hover:bg-red-100">Confirm Cancel</button>
          </div>
          {message && <div className="mt-4 text-green-700 text-center">{message}</div>}
        </form>
      </div>
    </div>
  );
};

// Undo Last Repayment - confirmation modal
const UndoRepaymentConfirm = ({ ctx, onClose, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    try {
      setSubmitting(true);
      setError('');
      const token = localStorage.getItem('token');
      await axios.post(
        apiUrl(`/api/loans/${ctx.loanId}/repayments/${ctx.repaymentId}/undo`),
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (onSuccess) onSuccess();
    } catch (e) {
      const msg = e?.response?.data?.error || 'Failed to undo repayment';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-6 text-gray-600 hover:text-red-600 text-3xl font-bold z-10"
          title="Close"
        >
          &times;
        </button>
        <h3 className="text-xl font-bold mb-4 text-amber-700">Undo Last Repayment</h3>
        <p className="mb-6 text-gray-800">
          Are you sure you want to undo the last repayment of <span className="font-semibold">N${ctx.amount.toFixed(2)}</span>
          {ctx.displayDate ? (
            <> dated <span className="font-semibold">{ctx.displayDate}</span>?</>
          ) : (
            <>?</>
          )}
          {" "}This may change the loan status back to <span className="font-semibold">Outstanding</span> if there is any amount due.
        </p>
        {error && (
          <div className="mb-4 p-2 rounded border border-red-200 bg-red-50 text-red-700 text-sm">{error}</div>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="px-4 py-2 bg-amber-50 text-amber-800 rounded-lg hover:bg-amber-100 transition font-medium"
          >
            {submitting ? 'Undoing…' : 'Undo Repayment'}
          </button>
        </div>
      </div>
    </div>
  );
};

const PAGE_SIZE = 10;

const ManageLoans = () => {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const [clients, setClients] = useState([]);
  const [loans, setLoans] = useState([]);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState(() => {
    try { return JSON.parse(localStorage.getItem('manage.filterStatus')) || 'All'; } catch { return 'All'; }
  });
  // Actions dropdown state: { [loanId]: { open: boolean, position: { top, left } } }
  const [showActions, setShowActions] = useState({});
  const [actionMessage, setActionMessage] = useState('');
  const [actionType, setActionType] = useState('info');
  const [showLoanDetails, setShowLoanDetails] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [showRepaymentForm, setShowRepaymentForm] = useState(false);
  const [repaymentLoan, setRepaymentLoan] = useState(null);
  const [repaymentClientId, setRepaymentClientId] = useState(null);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editLoan, setEditLoan] = useState(null);
  const [editLoanDocuments, setEditLoanDocuments] = useState([]);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({});
  const [editSaving, setEditSaving] = useState(false);
  const [editMessage, setEditMessage] = useState('');
  // Rejection form is now inline inside LoanDetails
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelLoanTarget, setCancelLoanTarget] = useState(null);
  const [loanDocuments, setLoanDocuments] = useState(null);
  // removed interest rates state (was only used by removed Add Loan modal)
  const [moreDetailsNotes, setMoreDetailsNotes] = useState({}); // { [loanId]: note }
  const [showNoteInput, setShowNoteInput] = useState({}); // { [loanId]: boolean }
  const [showNoteModal, setShowNoteModal] = useState({}); // { [loanId]: boolean }
  // const [showAddLoan, setShowAddLoan] = useState(false); // removed Add Loan modal integration
  const [showUndoConfirm, setShowUndoConfirm] = useState(false);
  const [undoCtx, setUndoCtx] = useState(null); // { loanId, repaymentId, amount, displayDate }

  const actionsPopupRef = useRef(null);

  // Prevent body/page scrolling while any actions dropdown is open
  useEffect(() => {
    const anyOpen = Object.values(showActions || {}).some(v => v && v.open);
    if (anyOpen) {
      // Preserve previous overflow to restore later
      const prev = document.body.style.overflow;
      document.body.setAttribute('data-prev-overflow', prev);
      document.body.style.overflow = 'hidden';
    } else {
      const prev = document.body.getAttribute('data-prev-overflow');
      if (prev !== null) {
        document.body.style.overflow = prev;
        document.body.removeAttribute('data-prev-overflow');
      } else {
        document.body.style.overflow = '';
      }
    }
    return () => {
      // Cleanup on unmount
      const prev = document.body.getAttribute('data-prev-overflow');
      if (prev !== null) {
        document.body.style.overflow = prev;
        document.body.removeAttribute('data-prev-overflow');
      } else {
        document.body.style.overflow = '';
      }
    };
  }, [showActions]);

  // Outside click and ESC to close (mirror ManageUsers behavior)
  useEffect(() => {
    function handleClickOutside(event) {
      if (actionsPopupRef.current && actionsPopupRef.current.contains(event.target)) return;
      const isActionButton = event.target.closest('button') && event.target.closest('button').innerText?.includes('Actions');
      if (isActionButton) return;
      setShowActions(prev => {
        const allClosed = {};
        Object.keys(prev || {}).forEach(id => { allClosed[id] = { open: false, position: null }; });
        return allClosed;
      });
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setShowActions(prev => {
          const allClosed = {};
          Object.keys(prev || {}).forEach(id => { allClosed[id] = { open: false, position: null }; });
          return allClosed;
        });
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // We're now using a per-action click handler instead of a global effect
  useEffect(() => {
    return () => {
      // Cleanup any remaining listeners when component unmounts
      document.removeEventListener('click', () => setShowActions({}));
    };
  }, []);

  useEffect(() => {
    const fetchLoans = async () => {
      try {
        const token = localStorage.getItem('token');
  const response = await axios.get(apiUrl('/api/loans/'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setLoans(response.data);
      } catch (err) {
        setError('Error fetching loans: ' + err.message);
      }
    };
    fetchLoans();
  }, []);

  // Persist filter selection
  useEffect(() => {
    try { localStorage.setItem('manage.filterStatus', JSON.stringify(filterStatus)); } catch {}
  }, [filterStatus]);

  // Permission helper (permission-based gating)
  const hasPerm = (perm) => Array.isArray(user?.permissions) && user.permissions.includes(perm);

  // In ManageLoans.jsx - update fetchLoanDocuments to match API { documents: [...] } shape
  const fetchLoanDocuments = async (loanId, loan) => {
    try {
      const token = localStorage.getItem('token');

      // Get client_id from the passed loan parameter instead of selectedLoan
      const clientId = loan.client_id;

      // Fetch both loan documents and client ID documents in parallel
      const [loanDocsResponse, clientDocsResponse] = await Promise.all([
        // Loan documents
        axios.get(apiUrl(`/api/document/loan/${loanId}`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        // Client documents
        axios.get(apiUrl(`/api/document/client/${clientId}`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      // Safely extract arrays regardless of whether API returns { documents: [...] } or [...]
      const loanDocs = Array.isArray(loanDocsResponse?.data?.documents)
        ? loanDocsResponse.data.documents
        : Array.isArray(loanDocsResponse?.data)
        ? loanDocsResponse.data
        : [];

      const clientDocs = Array.isArray(clientDocsResponse?.data?.documents)
        ? clientDocsResponse.data.documents
        : Array.isArray(clientDocsResponse?.data)
        ? clientDocsResponse.data
        : [];

      // Combine both types of documents and update state
      setLoanDocuments([...loanDocs, ...clientDocs]);
    } catch (err) {
      console.error('Error fetching documents:', err);
      setLoanDocuments([]);
    }
  };

  const refreshData = async () => {
    try {
      const token = localStorage.getItem('token');
      const loansRes = await axios.get(apiUrl('/api/loans/'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setLoans(loansRes.data);
    } catch (err) {
      // silent
    }
  };

  // Lightweight refresh: only reload the loans list (Manage Loans table)
  const refreshLoansOnly = async () => {
    try {
      const token = localStorage.getItem('token');
      const loansRes = await axios.get(apiUrl('/api/loans/'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setLoans(loansRes.data);
    } catch (err) {
      // silent
    }
  };

  const approveLoan = async (loanId) => {
    try {
      const token = localStorage.getItem('token');
  await axios.put(apiUrl(`/api/loans/${loanId}/approve`), {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setActionMessage('Loan approved');
      setActionType('success');
  // Refresh only the Manage Loans table
  refreshLoansOnly();
    } catch (error) {
  const msg = error?.response?.data?.error || error?.response?.data?.message || 'Error approving loan';
  setActionMessage(msg);
      setActionType('error');
    }
  };

  const rejectLoan = async (loanId, rejectionReason = '') => {
    try {
      const token = localStorage.getItem('token');
  await axios.put(apiUrl(`/api/loans/${loanId}/reject`), {
        rejection_reason: rejectionReason
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setActionMessage('Loan rejected');
      setActionType('error');
      refreshData();
    } catch (error) {
      setActionMessage('Error rejecting loan');
      setActionType('error');
    }
  };

  // Add new function to revert loan to pending
  const revertLoanToPending = async (loanId) => {
    try {
      const token = localStorage.getItem('token');
  await axios.put(apiUrl(`/api/loans/${loanId}/revert-to-pending`), {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setActionMessage('Loan status changed to pending');
      setActionType('success');
      refreshData();
    } catch (error) {
      setActionMessage('Error changing loan status');
      setActionType('error');
    }
  };

  const loansWithClient = loans.map(loan => ({
    ...loan,
    // server already populates clientName via JOIN; keep a sane fallback
    clientName: (typeof loan.clientName === 'string' && loan.clientName.trim())
      ? loan.clientName
      : ((loan.first_name || loan.last_name) ? `${loan.first_name || ''} ${loan.last_name || ''}`.trim() : 'Unknown'),
    repayments: loan.repayments || [],
    clientId: loan.client_id,
  }));

  // Search filter by client name
  const filteredBySearch = loansWithClient.filter(loan => {
    if (!loan.clientName || typeof loan.clientName !== 'string') return false;
    if (!searchTerm) return true;
    return loan.clientName.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Status filter via chips
  const filteredLoans = filteredBySearch.filter(l => {
    if (filterStatus === 'All') return true;
    if (filterStatus === 'Active') return !['Paid Off', 'Rejected', 'Cancelled'].includes(l.status);
    return (l.status || '') === filterStatus;
  });

  // Outstanding-first sorting:
  // 1) Items with positive amount due (total_due or outstanding) first
  // 2) Among them, status 'Outstanding' before others
  // 3) Higher amount due first
  const dueAmount = (l) => {
    const td = l.total_due != null ? Number(l.total_due) : NaN;
    const out = l.outstanding != null ? Number(l.outstanding) : NaN;
    if (!Number.isNaN(td) && Number.isFinite(td)) return td;
    if (!Number.isNaN(out) && Number.isFinite(out)) return out;
    // fallback compute if needed
    if (l.principal_amount_plus_interest && Array.isArray(l.repayments)) {
      const total = Number(l.principal_amount_plus_interest) || 0;
      const paid = l.repayments.reduce((s, r) => s + (Number(r.amount ?? r.amount_paid) || 0), 0);
      return Math.max(0, total - paid);
    }
    return 0;
  };

  const sortedLoans = [...filteredLoans].sort((a, b) => {
    const aDue = dueAmount(a);
    const bDue = dueAmount(b);
    const aHas = aDue > 0 ? 1 : 0;
    const bHas = bDue > 0 ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas; // items with dues first
    const aStatusOut = (a.status || '').toLowerCase() === 'outstanding' ? 1 : 0;
    const bStatusOut = (b.status || '').toLowerCase() === 'outstanding' ? 1 : 0;
    if (aStatusOut !== bStatusOut) return bStatusOut - aStatusOut; // outstanding status first
    // Then by amount due desc
    if (aDue !== bDue) return bDue - aDue;
    return 0;
  });

  const totalPages = Math.ceil(sortedLoans.length / PAGE_SIZE) || 1;
  const paginatedLoans = sortedLoans.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Compute fixed popup position from button rect (mirror ManageUsers)
  const handleShowActions = (loanId, event) => {
    const buttonRect = event?.currentTarget?.getBoundingClientRect();
    setShowActions(prev => {
      const allClosed = Object.fromEntries(Object.keys(prev || {}).map(id => [id, { open: false, position: null }]));
      const isOpen = prev[loanId]?.open || false;
      return {
        ...allClosed,
        [loanId]: {
          open: !isOpen,
          position: !isOpen && buttonRect ? {
            top: buttonRect.bottom + window.scrollY,
            left: buttonRect.left + window.scrollX
          } : null
        }
      };
    });
  };

  const handleCloseActions = () => {
    setShowActions(prev => {
      const allClosed = {};
      Object.keys(prev || {}).forEach(id => { allClosed[id] = { open: false, position: null }; });
      return allClosed;
    });
  };

  const handleShowLoanDetails = async (loan) => {
    setSelectedLoan(loan);
    setShowLoanDetails(true);
    handleCloseActions();
    
    // Set documents to null to indicate loading
    setLoanDocuments(null);
    
  // Always fetch documents for the loan details modal so images show inline
  await fetchLoanDocuments(loan.id, loan);
  };

  const handleCloseLoanDetails = () => {
    setShowLoanDetails(false);
    setSelectedLoan(null);
  };

  const handleShowRepaymentForm = (loan, clientId) => {
    setRepaymentLoan(loan);
    setRepaymentClientId(clientId);
    setShowRepaymentForm(true);
    handleCloseActions();
  };

  const handleCloseRepaymentForm = () => {
    setShowRepaymentForm(false);
    setRepaymentLoan(null);
    setRepaymentClientId(null);
  };

  const handleShowEditForm = async (loan) => {
    setShowEditForm(true);
    setEditLoan(loan);
  };

  const handleCloseEditForm = () => {
    setShowEditForm(false);
    setEditLoan(null);
  };

  const handleShowRejectionForm = () => {};

  const handleShowCancelForm = (loan) => {
    setCancelLoanTarget(loan);
    setShowCancelForm(true);
    setShowLoanDetails(false);
    setShowActions({});
  };

  const handleCloseCancelForm = () => {
    setShowCancelForm(false);
    setCancelLoanTarget(null);
  };

  const cancelLoan = async (loanId, reason = '') => {
    try {
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/loans/${loanId}/cancel`), { cancel_reason: reason }, { headers: { Authorization: `Bearer ${token}` } });
      setActionMessage('Loan cancelled');
      setActionType('warning');
      refreshData();
    } catch (error) {
      const msg = error?.response?.data?.error || 'Error cancelling loan';
      setActionMessage(msg);
      setActionType('error');
    }
  };

  const openUndoRepaymentConfirm = (loan) => {
    if (!Array.isArray(loan.repayments) || loan.repayments.length === 0) {
      setActionMessage('No repayments to undo for this loan');
      setActionType('error');
      return;
    }
    const last = loan.repayments[loan.repayments.length - 1];
    const amt = Number(last.amount_paid ?? last.amount ?? 0);
    const dateStr = last.payment_date || last.date;
    const prettyDate = dateStr ? new Date(dateStr).toLocaleDateString() : '';
    setUndoCtx({ loanId: loan.id, repaymentId: last.id, amount: amt, displayDate: prettyDate });
    setShowUndoConfirm(true);
  };

  const handleCloseRejectionForm = () => {
    setShowRejectionForm(false);
    setRejectionLoan(null);
  };

  const getMessageClass = () => {
    switch (actionType) {
      case 'success':
        return 'bg-green-50 text-green-800 border-green-200';
      case 'error':
        return 'bg-red-50 text-red-800 border-red-200';
      case 'warning':
        return 'bg-yellow-50 text-yellow-800 border-yellow-200';
      default:
        return 'bg-blue-50 text-blue-800 border-blue-200';
    }
  };

  // Permission-based capabilities
  const canApprove = () => hasPerm('ApproveLoans') || hasPerm('ManageLoans');
  const canReject = () => hasPerm('RejectLoans') || hasPerm('ManageLoans');
  const canEdit = () => hasPerm('EditLoan') || hasPerm('ManageLoans');
  const canViewDetails = () => hasPerm('ViewLoans') || hasPerm('ManageLoans') || true; // default allow
  const canRepayment = () => hasPerm('EnterRepayment') || hasPerm('ManageLoans');
  const canUndoRepayment = () => hasPerm('UndoRePayments') || hasPerm('ManageLoans');
  const canRevertToPending = () => hasPerm('RevertLoan') || hasPerm('ManageLoans');

  // removed interest rates fetch (no longer needed)

  // Load notes from localStorage on mount
useEffect(() => {
  const storedNotes = localStorage.getItem('moreDetailsNotes');
  if (storedNotes) {
    try {
      setMoreDetailsNotes(JSON.parse(storedNotes));
    } catch {
      setMoreDetailsNotes({});
    }
  }
}, []);

// Save notes to localStorage whenever they change
useEffect(() => {
  localStorage.setItem('moreDetailsNotes', JSON.stringify(moreDetailsNotes));
}, [moreDetailsNotes]);

  // When loan status changes from pending, clear the note for that loan (in state and localStorage)
  useEffect(() => {
    setMoreDetailsNotes(prevNotes => {
      const updated = { ...prevNotes };
      let changed = false;
      loans.forEach(loan => {
        if (loan.status !== 'Pending' && updated[loan.id]) {
          delete updated[loan.id];
          changed = true;
        }
      });
      if (changed) {
        localStorage.setItem('moreDetailsNotes', JSON.stringify(updated));
      }
      return updated;
    });
  }, [loans]);

  // Remove note if loan details are updated (principal, interest, duration, deduction day)
  useEffect(() => {
    setMoreDetailsNotes(prevNotes => {
      // Find loans that have a note and have changed details
      const updated = { ...prevNotes };
      loans.forEach(loan => {
        if (!updated[loan.id]) return;
        // Find the original loan from the server (not the edited one)
        const origLoan = loans.find(l => l.id === loan.id);
        if (!origLoan) return;
        // If any of these fields changed, remove the note
        if (
          String(loan.principal_amount) !== String(origLoan.principal_amount) ||
          String(loan.interest_rate) !== String(origLoan.interest_rate) ||
          String(loan.duration_months) !== String(origLoan.duration_months) ||
          String(loan.deduction_day) !== String(origLoan.deduction_day)
        ) {
          delete updated[loan.id];
        }
      });
      localStorage.setItem('moreDetailsNotes', JSON.stringify(updated));
      return updated;
    });
  // Only run when loans change (after edit/save)
  }, [loans]);

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Manage Loans
      </h1>
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-3">
        {(() => {
          const m = loansMetrics(loans);
          return (
            <>
              <KpiCard label="Total Outstanding" value={toCurrency(m.outstandingAmount)} color="blue" />
              <KpiCard label="Overdue Loans" value={m.overdueCount} color="red" />
              <KpiCard label="Approvals Pending" value={m.approvalsPending} color="amber" />
              <KpiCard label="Today's Repayments" value={toCurrency(m.todaysRepayments)} color="green" />
            </>
          );
        })()}
      </div>
      {/* Status filter dropdown placed above search */}
      <div className="mb-2">
        <LoansStatusDropdown value={filterStatus} onChange={(v) => { setFilterStatus(v); setCurrentPage(1); }} />
      </div>

      <div className="mb-2 flex flex-col sm:flex-row justify-between items-center gap-2">
        <input
          type="text"
          value={searchTerm}
          onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
          placeholder="Search clients..."
          className="p-2 border border-gray-300 rounded-lg w-full sm:max-w-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {/* Removed "+ Add Loan" button per request */}
          {(hasPerm('RunOverdueProcessor') || hasPerm('ManageLoans')) && (
            <Button
              onClick={async () => {
                try {
                  await axios.post(apiUrl('/api/test-overdue-loans'));
                  setActionMessage('Overdue processor ran successfully');
                  setActionType('success');
                  refreshData();
                } catch {
                  setActionMessage('Failed to run overdue processor');
                  setActionType('error');
                }
              }}
              variant="secondary"
              size="md"
            >
              Run Overdue Processor
            </Button>
          )}
          {(hasPerm('ExportLoans') || hasPerm('ManageLoans')) && (
            <Button
              onClick={() => {
                const cols = [
                  { field: 'id', header: 'Loan ID' },
                  { field: 'clientName', header: 'Client' },
                  { field: 'status', header: 'Status' },
                  { field: 'principal_amount', header: 'Principal' },
                  { field: 'principal_amount_plus_interest', header: 'Principal+Interest' },
                  { field: 'interest_rate', header: 'Rate' },
                  { field: 'due_date', header: 'Due Date' },
                  { field: 'total_due', header: 'Total Due' },
                ];
                exportToCsv('loans.csv', loans, cols);
              }}
              variant="secondary"
              size="md"
            >
              Export CSV
            </Button>
          )}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="px-2 py-1 rounded-l-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="First"
            >
              «
            </button>
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Previous"
            >
              ‹
            </button>
            <span className="px-3 py-1 border border-gray-300 bg-blue-50 rounded text-blue-700 font-semibold">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Next"
            >
              ›
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages || totalPages === 0}
              className="px-2 py-1 rounded-r-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Last"
            >
              »
            </button>
          </div>
        </div>
      </div>

  {/* Status filter dropdown moved above */}

      {actionMessage && (
        <div className={`mb-2 p-3 rounded border flex items-center justify-between ${getMessageClass()}`}>
          <span>{actionMessage}</span>
          <button
            onClick={() => setActionMessage('')}
            className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
            aria-label="Close"
            title="Close"
          >
            &times;
          </button>
        </div>
      )}

      {error && <div className="p-2 rounded-lg mb-2 bg-red-100 text-red-700">{error}</div>}

      {/* Desktop View - Table (hidden on mobile) */}
      <div className="p-2 rounded-lg bg-white shadow-md hidden md:block">
        <ResponsiveTable
          data={paginatedLoans.map(loan => {
            // compute outstanding, preferring server-provided total_due (includes penalties)
            let outstanding = '-';
            if (loan.total_due !== undefined && loan.total_due !== null) {
              outstanding = `N$${Number(loan.total_due).toFixed(2)}`;
            } else {
              let paid = 0;
              if (loan.repayments && Array.isArray(loan.repayments)) {
                paid = loan.repayments.reduce((s, r) => {
                  const val = Number(r.amount ?? r.amount_paid);
                  return isNaN(val) ? s : s + val;
                }, 0);
              }
              const total = Number(loan.principal_amount_plus_interest) || 0;
              outstanding = (!total || isNaN(total)) ? '-' : `N$${(total - paid).toFixed(2)}`;
            }

            return {
              id: loan.id,
              loan_id: loan.id,
              client_id: loan.client_id ?? loan.clientId,
              clientName: loan.clientName || 'Unknown',
              principal_amount: loan.principal_amount === '-' ? '-' : `N$${loan.principal_amount}`,
              principal_amount_plus_interest: loan.principal_amount_plus_interest ? `N$${loan.principal_amount_plus_interest}` : '-',
              interest_rate: loan.interest_rate ? `${loan.interest_rate}%` : '-',
              due_date: loan.due_date ? (() => { const d = new Date(loan.due_date); const day = d.getDate().toString().padStart(2,'0'); const month = (d.getMonth()+1).toString().padStart(2,'0'); const year = d.getFullYear(); return `${day}/${month}/${year}`; })() : '-',
              outstanding,
              status: loan.status || '-',
              loanData: loan
            };
          })}
          columns={[
            { field: 'loan_id', header: 'Loan ID' },
            { field: 'client_id', header: 'Client ID' },
            { field: 'clientName', header: 'Client Name' },
            { field: 'principal_amount', header: 'Principal Amount' },
            { field: 'principal_amount_plus_interest', header: 'Principal + Interest' },
            { field: 'interest_rate', header: 'Interest Rate' },
            { field: 'due_date', header: 'Due Date' },
            { field: 'outstanding', header: 'Outstanding Amount' },
            { field: 'status', header: 'Loan Status', formatter: value => (
                <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                  value === 'Approved' ? 'bg-green-100 text-green-800' :
                  value === 'Rejected' ? 'bg-red-100 text-red-800' :
                  value === 'Outstanding' ? 'bg-yellow-100 text-yellow-800' :
                  value === 'Paid Off' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-800'}
                `}>{value}</span>
              ) },
            { field: 'actions', header: 'Actions', formatter: (_, row) => {
                const actionState = showActions[row.id] || { open: false, position: null };
                return (
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <Button 
                      variant="action" 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleShowActions(row.id, e);
                      }}
                    >
                      Actions <span className="ml-1">▼</span>
                    </Button>
                    {actionState.open && actionState.position && (
                      <div
                        id={`loan-actions-menu-${row.id}`}
                        ref={actionsPopupRef}
                        className="fixed z-50 w-44 bg-white border border-gray-200 shadow-lg rounded-lg max-h-64 overflow-y-auto overscroll-contain"
                        onMouseDown={(e) => { e.stopPropagation(); }}
                        style={{ top: `${actionState.position.top}px`, left: `${actionState.position.left}px` }}
                      >
                        <div className="py-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleShowLoanDetails(row.loanData);
                            }}
                            className="block w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                          >
                            View Details
                          </button>
                          
                          {/* Repayment option for admin, manager, or staff */}
                          {(row.loanData.status === 'Outstanding' || row.loanData.status === 'Approved') && 
                           canRepayment() && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShowRepaymentForm(row.loanData, row.loanData.clientId);
                              }}
                              className="block w-full text-left px-3 py-2 text-sm text-green-600 hover:bg-green-50 transition-colors"
                            >
                              Enter Repayment
                            </button>
                          )}
                          
                          {/* Edit option for admin, manager, or staff */}
                          {row.loanData.status === 'Pending' && canEdit() && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShowEditForm(row.loanData);
                              }}
                              className="block w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 transition-colors"
                            >
                              Edit Loan
                            </button>
                          )}
                          
                          {/* Cancel option for Pending loans (replace approve/reject) */}
                          {row.loanData.status === 'Pending' && (hasPerm('CancelLoan') || hasPerm('ManageLoans')) && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShowCancelForm(row.loanData);
                              }}
                              className="block w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                            >
                              Cancel Loan
                            </button>
                          )}
                          
                          {/* Revert to Pending option for admin or manager */}
                          {row.loanData.status === 'Rejected' && canRevertToPending() && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                revertLoanToPending(row.loanData.id);
                                handleCloseActions();
                              }}
                              className="block w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 transition-colors"
                            >
                              Revert to Pending
                            </button>
                          )}

                          {/* Undo last repayment (Paid Off only) */}
                          {row.loanData.status === 'Paid Off' && canUndoRepayment() && Array.isArray(row.loanData.repayments) && row.loanData.repayments.length > 0 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openUndoRepaymentConfirm(row.loanData);
                              }}
                              className="block w-full text-left px-3 py-2 text-sm text-amber-700 hover:bg-amber-50 transition-colors"
                            >
                              Undo Last Repayment
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
             } }
          ]}
          keyField="id"
          isLoading={false}
          emptyMessage="No results found."
          onRowClick={(row) => handleShowLoanDetails(row.loanData)}
          headerClassName="bg-gray-50"
          rowClassName={(row, idx) => idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
        />
      </div>
      
      {/* Mobile View - Cards */}
      <div className="md:hidden space-y-4">
        {paginatedLoans.length === 0 ? (
          <div className="p-4 bg-white rounded-lg shadow text-center text-gray-500">
            No results found.
          </div>
        ) : (
          paginatedLoans.map((loan) => {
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
              <div 
                key={loan.id} 
                className={`bg-white rounded-lg shadow p-4 border-l-4 ${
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
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-semibold text-lg">{loan.clientName}</h3>
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                    loan.status === 'Approved'
                      ? 'bg-green-100 text-green-700'
                      : loan.status === 'Rejected'
                      ? 'bg-red-100 text-red-700'
                      : loan.status === 'Outstanding'
                      ? 'bg-yellow-100 text-yellow-700'
                      : loan.status === 'Paid Off'
                      ? 'bg-gray-100 text-gray-700'
                      : loan.status === 'Pending'
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-gray-50 text-gray-500'
                  }`}>
                    {loan.status}
                  </span>
                </div>
                
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div>
                    <div className="text-xs text-gray-500">Principal</div>
                    <div className="font-medium">{loan.principal_amount === '-' ? '-' : `N$${loan.principal_amount}`}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">Principal + Interest</div>
                    <div className="font-medium">{loan.principal_amount_plus_interest ? `N$${loan.principal_amount_plus_interest}` : '-'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">Interest Rate</div>
                    <div className="font-medium">{loan.interest_rate ? `${loan.interest_rate}%` : '-'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">Due Date</div>
                    <div className="font-medium">{loan.due_date ? (() => {
                      const date = new Date(loan.due_date);
                      const day = date.getDate().toString().padStart(2, '0');
                      const month = (date.getMonth() + 1).toString().padStart(2, '0');
                      const year = date.getFullYear();
                      return `${day}/${month}/${year}`;
                    })() : '-'}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-gray-500">Outstanding</div>
                    <div className="font-semibold text-lg">{outstanding}</div>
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
                          <button 
                            onClick={() => setShowActions({})}
                            className="text-gray-500 hover:text-gray-700 text-xl font-bold"
                          >
                            &times;
                          </button>
                        </div>
                        
                        <div className="p-2">
                          <button
                            onClick={() => {
                              handleShowLoanDetails(loan);
                              setShowActions({});
                            }}
                            className="block w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-gray-100 transition-colors border-b"
                          >
                            View Details
                          </button>
                          
                          {/* Repayment option for admin, manager, or staff */}
                          {(loan.status === 'Outstanding' || loan.status === 'Approved') && canRepayment() && (
                            <button
                              onClick={() => {
                                handleShowRepaymentForm(loan, loan.clientId);
                                setShowActions({});
                              }}
                              className="block w-full text-left px-4 py-3 text-sm text-green-600 hover:bg-green-50 transition-colors border-b"
                            >
                              Enter Repayment
                            </button>
                          )}
                          
                          {/* Edit option for admin, manager, or staff */}
                          {loan.status === 'Pending' && canEdit() && (
                            <button
                              onClick={() => {
                                handleShowEditForm(loan);
                                setShowActions({});
                              }}
                              className="block w-full text-left px-4 py-3 text-sm text-blue-600 hover:bg-blue-50 transition-colors border-b"
                            >
                              Edit Loan
                            </button>
                          )}
                          
                          {/* Cancel option for Pending loans (replace approve/reject) */}
                          {loan.status === 'Pending' && (hasPerm('CancelLoan') || hasPerm('ManageLoans')) && (
                            <button
                              onClick={() => {
                                handleShowCancelForm(loan);
                                setShowActions({});
                              }}
                              className="block w-full text-left px-4 py-3 text-sm text-red-600 hover:bg-red-50 transition-colors border-b"
                            >
                              Cancel Loan
                            </button>
                          )}
                          
                          {/* Revert to Pending option for admin or manager */}
                          {loan.status === 'Rejected' && canRevertToPending() && (
                            <button
                              onClick={() => {
                                revertLoanToPending(loan.id);
                                handleCloseActions();
                              }}
                              className="block w-full text-left px-4 py-3 text-sm text-blue-600 hover:bg-blue-50 transition-colors border-b"
                            >
                              Revert to Pending
                            </button>
                          )}

                          {/* Undo last repayment (Paid Off only) */}
                          {loan.status === 'Paid Off' && canUndoRepayment() && Array.isArray(loan.repayments) && loan.repayments.length > 0 && (
                            <button
                              onClick={() => {
                                openUndoRepaymentConfirm(loan);
                                setShowActions({});
                              }}
                              className="block w-full text-left px-4 py-3 text-sm text-amber-700 hover:bg-amber-50 transition-colors border-b"
                            >
                              Undo Last Repayment
                            </button>
                          )}
                          
                          {hasPerm('ManageLoans') && moreDetailsNotes[loan.id] && (
                            <button
                              onClick={() => {
                                setShowNoteModal(prev => ({ ...prev, [loan.id]: true }));
                                handleCloseActions();
                              }}
                              className="block w-full text-left px-4 py-3 text-sm text-purple-600 hover:bg-purple-50 transition-colors"
                            >
                              View Note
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

  {/* Loan Details Popout - moved to LoanDetails.jsx */}
      {showLoanDetails && selectedLoan && (
        <LoanDetails
          loan={selectedLoan}
          onClose={handleCloseLoanDetails}
          canApprove={canApprove()}
          canReject={canReject()}
          canRevertToPending={canRevertToPending()}
          approveLoan={approveLoan}
          handleShowRejectionForm={handleShowRejectionForm}
          moreDetailsNotes={moreDetailsNotes}
          setMoreDetailsNotes={setMoreDetailsNotes}
          showNoteInput={showNoteInput}
          setShowNoteInput={setShowNoteInput}
          userRole={''}
          onSavedNote={() => {
            setActionMessage('Note saved and sent to client');
            setActionType('success');
            refreshData();
          }}
          onApproved={() => {
            setShowLoanDetails(false);
            setSelectedLoan(null);
            navigate('/admin');
          }}
        />
      )}

      {/* Loan Edit Form Popout */}
      {showEditForm && editLoan && (
        <LoanEditForm
          loan={editLoan}
          onClose={() => setShowEditForm(false)}
          onSaved={() => {
            setShowEditForm(false);
            setEditLoan(null);
            refreshData();
          }}
        />
      )}

      {/* Repayment Form Modal */}
      {showRepaymentForm && repaymentLoan && (
        <RepaymentForm
          loan={repaymentLoan}
          clientId={repaymentClientId}
          onClose={handleCloseRepaymentForm}
          onSuccess={() => {
            handleCloseRepaymentForm();
            setActionMessage('Repayment entered successfully');
            setActionType('success');
            refreshData();
          }}
        />
      )}

      {/* Cancel Form Modal */}
      {showCancelForm && cancelLoanTarget && (
        <CancelForm
          loan={cancelLoanTarget}
          onClose={handleCloseCancelForm}
          onSuccess={() => {
            handleCloseCancelForm();
            setActionMessage('Loan cancelled successfully');
            setActionType('warning');
            refreshData();
          }}
        />
      )}

      {/* Undo Last Repayment Confirmation Modal */}
      {showUndoConfirm && undoCtx && (
        <UndoRepaymentConfirm
          ctx={undoCtx}
          onClose={() => { setShowUndoConfirm(false); setUndoCtx(null); }}
          onSuccess={async () => {
            setShowUndoConfirm(false);
            setUndoCtx(null);
            setActionMessage('Repayment undone');
            setActionType('warning');
            await refreshLoansOnly();
            handleCloseActions();
          }}
        />
      )}

      {/* Removed Add Loan Modal per request */}
    </div>
  );
};

export default ManageLoans;