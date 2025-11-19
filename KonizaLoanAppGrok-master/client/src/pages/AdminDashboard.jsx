import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { apiUrl } from '../config/api';
import { Line } from 'react-chartjs-2';
import { Chart, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler } from 'chart.js';
import ContractPreview from '../components/ContractPreview';
import LoanDetails from '../components/Forms/LoanDetails';
import SharedLoanEditForm from '../components/Forms/LoanEditForm';
import ClientInformationConsentAgreement from '../components/ClientInformationConsentAgreement';
import DebitOrderConsentAgreement from '../components/DebitOrderConsentAgreement';
import AnnexureA from '../components/AnnexureA';
import Button from '../components/UI/Button';
import { formatDateDMY } from '../utils/dateUtils';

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

// Staff review modal showing full ContractPreview with client-filled values
const StaffReviewModal = ({ item, onClose, clients, onGenerate, isLoading, onEdit, onSavedNote }) => {
  // Use the onGenerate prop passed from parent component
  const [modalLoading, setModalLoading] = useState(false);
  // Local state for "Request more details" flow
  const [showNoteBox, setShowNoteBox] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState('');
  
  // Simple close handler
  const handleClose = () => {
    onClose();
  };
  
  const handleGenerate = (updatedClientData) => {
    onGenerate(updatedClientData, item);
    // Don't auto-close here - let the parent component handle closing after API success
  };
  const parsedRefs = (() => {
    try {
      if (!item?.references_json) return { reference1_name: '', reference1_tel: '', reference2_name: '', reference2_tel: '' };
      return typeof item.references_json === 'string' ? JSON.parse(item.references_json) : item.references_json;
    } catch {
      return { reference1_name: '', reference1_tel: '', reference2_name: '', reference2_tel: '' };
    }
  })();

  const parsedLocs = (() => {
    try {
      if (!item?.signature_locations) return { borrowerLocation: 'Windhoek', lenderLocation: 'Windhoek' };
      return typeof item.signature_locations === 'string' ? JSON.parse(item.signature_locations) : item.signature_locations;
    } catch {
      return { borrowerLocation: 'Windhoek', lenderLocation: 'Windhoek' };
    }
  })();

  // Pull full client details from loaded clients by linking loans.client_id to client.personal_info.id
  const clientRecord = Array.isArray(clients)
    ? clients.find(c => c?.personal_info?.id === item?.client_id)
    : null;
  const pi = clientRecord?.personal_info || {};
  const oi = clientRecord?.occupation_info || {};
  const bi = clientRecord?.bank_info || {};
  const clientData = {
    first_name: pi.first_name || '',
    middle_name: pi.middle_name || '',
    last_name: pi.last_name || '',
    id_passport_no: pi.id_passport_no || '',
    residential_address: pi.residential_address || '',
    phone_number: pi.phone_number || '',
    email: pi.email || '',
    postal_address: pi.postal_address || '',
    occupation: oi.occupation || '',
    employer_phone: oi.employer_phone || '',
    employer_name: oi.employer_name || '',
    employer_address: oi.employer_address || '',
    payslip_number: oi.payslip_number || '',
    bank_name: bi.bank_name || '',
    branch_code: bi.branch_code || '',
    account_number: bi.account_number || '',
    account_type: bi.account_type || '',
    ...parsedRefs,
  };

  const initialValues = {
    signature: item.borrower_signature || null,
    lenderSignature: item.lender_signature || null,
    witness1Signature: item.witness1_signature || null,
    witness2Signature: item.witness2_signature || null,
    initials: {
      borrowerInitials: item.borrower_initials || null,
      lenderInitials: item.lender_initials || null,
      witness1Initials: item.witness1_initials || null,
      witness2Initials: item.witness2_initials || null,
    },
    signatureLocations: parsedLocs,
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white w-full max-h-screen overflow-auto relative rounded-lg shadow-xl mx-4 my-6 md:mx-auto md:my-16 md:w-11/12 lg:w-10/12 xl:w-4/5 max-w-6xl">
        <div className="p-4 md:p-6 lg:p-8">
          <div className="flex justify-between items-center mb-6 pb-3 border-b">
            <h2 className="text-xl md:text-2xl font-semibold text-blue-800 flex items-center">
              <CashIcon />
              <span>Loan Details</span>
            </h2>
            <Button
              onClick={onClose}
              variant="text"
              size="sm"
              className="!p-1 rounded-full"
              title="Close"
              icon={
                <svg className="w-6 h-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
              }
            />
          </div>

          {/* Staff Review actions: Request more details (only for Awaiting Staff) */}
          {item?.status === 'Awaiting Staff' && (
            <div className="mb-5 bg-yellow-50 bg-opacity-50 rounded-lg p-4 shadow-sm border border-yellow-100">
              <div className="flex items-center justify-between">
                <div className="text-yellow-800 font-medium">Staff Review Actions</div>
                {!showNoteBox && (
                  <Button
                    variant="warning"
                    size="sm"
                    onClick={() => { setShowNoteBox(true); setNoteError(''); }}
                  >
                    Request more details
                  </Button>
                )}
              </div>
              {showNoteBox && (
                <div className="mt-3">
                  <label className="block text-sm text-gray-700 mb-1">Enter note for the client</label>
                  <textarea
                    className="w-full border rounded p-2 h-24 resize-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Describe what needs to be corrected or provided…"
                  />
                  {noteError && <div className="text-red-600 text-sm mt-1">{noteError}</div>}
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="warning"
                      size="sm"
                      disabled={savingNote || !noteText.trim()}
                      onClick={async () => {
                        const note = noteText.trim();
                        if (!note) { setNoteError('Note is required'); return; }
                        try {
                          setSavingNote(true);
                          setNoteError('');
                          const token = localStorage.getItem('token');
                          await axios.put(
                            apiUrl(`/api/loans/${item.id}/staff-review`),
                            {
                              note_text: note,
                              note_type: 'Client Message',
                              is_internal: false,
                              metadata: { source: 'Request more details' }
                            },
                            { headers: { Authorization: `Bearer ${token}` } }
                          );
                          setShowNoteBox(false);
                          setNoteText('');
                          try { if (typeof onSavedNote === 'function') await onSavedNote(); } catch {}
                          onClose();
                        } catch (e) {
                          setNoteError(e?.response?.data?.error || 'Failed to save note');
                        } finally {
                          setSavingNote(false);
                        }
                      }}
                    >
                      {savingNote ? 'Saving…' : 'Save Note'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => { setShowNoteBox(false); setNoteText(''); setNoteError(''); }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-blue-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-blue-100">
              <div className="flex items-center mb-4 pb-2 border-b border-blue-100">
                <UserIcon className="w-5 h-5 text-blue-600 mr-2" />
                <h3 className="text-base font-medium text-blue-800">Client & Loan Info</h3>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="text-xs text-gray-500 mb-1">Client Name</div>
                  <div className="font-medium">{item.clientName || 'Not Available'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Client ID</div>
                  <div className="font-medium">{item.client_id || item.clientId || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Loan ID</div>
                  <div className="font-medium">{item.id}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Status</div>
                  <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                    item.status === 'Approved'
                      ? 'bg-green-100 text-green-800'
                      : item.status === 'Rejected'
                      ? 'bg-red-100 text-red-800'
                      : item.status === 'Outstanding'
                      ? 'bg-yellow-100 text-yellow-800'
                      : item.status === 'Paid Off'
                      ? 'bg-gray-100 text-gray-800'
                      : item.status === 'Pending'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {item.status}
                  </span>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Start Date</div>
                  <div>{formatDateDMY(item.start_date)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Due Date</div>
                  <div>{formatDateDMY(item.due_date)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Duration (months)</div>
                  <div>{item.duration_months || '-'}</div>
                </div>
              </div>
            </div>

            <div className="bg-yellow-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-yellow-100">
              <div className="flex items-center mb-4 pb-2 border-b border-yellow-100">
                <CashIcon className="w-5 h-5 text-yellow-600 mr-2" />
                <h3 className="text-base font-medium text-yellow-800">Financials</h3>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="text-xs text-gray-500 mb-1">Principal Amount</div>
                  <div className="font-medium">{item.principal_amount ? `N$${parseFloat(item.principal_amount).toFixed(2)}` : '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Principal + Interest</div>
                  <div className="font-medium">{item.principal_amount_plus_interest ? `N$${parseFloat(item.principal_amount_plus_interest).toFixed(2)}` : '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Interest Rate</div>
                  <div className="font-medium">{item.interest_rate ? `${parseFloat(item.interest_rate).toFixed(2)}%` : '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Monthly Payment</div>
                  <div className="font-medium">{item.monthly_payment ? `N$${parseFloat(item.monthly_payment).toFixed(2)}` : '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Outstanding Amount</div>
                  <div className="font-medium">
                    {(() => {
                      const val = item.total_due ?? item.outstanding;
                      return val !== null && val !== undefined
                        ? `N$${parseFloat(val).toFixed(2)}`
                        : '-';
                    })()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Penalty Interest</div>
                  <div className="font-medium">{item.penalty_interest && item.penalty_interest > 0 ? `N$${parseFloat(item.penalty_interest).toFixed(2)}` : 'N$0.00'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Total Due (After Penalties)</div>
                  <div className={item.penalty_interest > 0 ? "text-red-600 font-semibold" : "font-medium"}>
                    {item.total_due !== undefined && item.total_due !== null ? `N$${parseFloat(item.total_due).toFixed(2)}` : '-'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="max-w-full overflow-x-auto">          
              <ContractPreview
                loanData={item}
                clientData={clientData}
                onEdit={() => {
                  if (typeof onEdit === 'function') onEdit();
                }}
                onGenerate={handleGenerate}
                loading={isLoading}
                initialValues={initialValues}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Loan Edit Form Popout
const LoanEditForm = ({ loan, onClose, onSuccess }) => {
  const [principal, setPrincipal] = useState(loan.principal_amount || '');
  const [interest, setInterest] = useState(loan.interest_rate || '');
  const [duration, setDuration] = useState(loan.duration_months || '');
  const [dueDate, setDueDate] = useState(loan.due_date ? loan.due_date.slice(0, 10) : '');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [interestRates, setInterestRates] = useState([]);

  useEffect(() => {
    // Fetch interest rates from API
    const fetchRates = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl('/api/interestrates'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setInterestRates(res.data.filter(r => r.is_active));
      } catch (err) {
        setInterestRates([]);
      }
    };
    fetchRates();
  }, [loan.interest_rate]);

  // Ensure current interest is always in the dropdown
  const allRates = interestRates.some(r => String(r.rate) === String(loan.interest_rate))
    ? interestRates
    : loan.interest_rate
    ? [
        ...interestRates,
        {
          id: 'current',
          rate: loan.interest_rate,
          description: 'Current Rate (inactive)',
          is_active: false,
        }
      ]
    : interestRates;

  const handleSubmit = async e => {
    e.preventDefault();
    setMessage('');
    setMessageType('info');
    try {
      const token = localStorage.getItem('token');
      await axios.put(
        apiUrl(`/api/loans/${loan.id}`),
        {
          principal_amount: principal,
          interest_rate: interest,
          duration_months: duration,
          due_date: dueDate,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage('Loan updated successfully!');
      setMessageType('success');
      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 1200); // Show message for 1.2 seconds before closing
    } catch (err) {
      if (err.response && err.response.data && err.response.data.message) {
        setMessage(`Update failed: ${err.response.data.message}`);
      } else if (err.response && err.response.status === 400) {
        setMessage('Update failed: Invalid loan details.');
      } else if (err.response && err.response.status === 403) {
        setMessage('Update failed: You do not have permission.');
      } else {
        setMessage('Error updating loan.');
      }
      setMessageType('error');
    }
  };

  const getEditMessageClass = () => {
    switch (messageType) {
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

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
        <Button
          onClick={onClose}
          variant="text"
          size="sm"
          className="absolute top-4 right-8 !p-1 rounded-full z-10"
          title="Close"
          icon={
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          }
        />
        <div className="p-8 max-w-lg mx-auto">
          <h2 className="text-2xl font-bold mb-6 text-blue-800 flex items-center">
            <CashIcon />
            Edit Loan Details
          </h2>
          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label className="block font-semibold mb-1">Principal Amount</label>
              <input
                type="number"
                value={principal}
                onChange={e => setPrincipal(e.target.value)}
                required
                className="border p-2 rounded w-full"
                min="1"
              />
            </div>
            <div className="mb-4">
              <label className="block font-semibold mb-1">Interest Rate (%)</label>
              <select
                value={interest}
                onChange={e => setInterest(e.target.value)}
                required
                className="border p-2 rounded w-full"
              >
                <option value="">Select interest rate</option>
                {allRates.map(rate => (
                  <option key={rate.id} value={rate.rate}>
                    {rate.rate}%
                  </option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="block font-semibold mb-1">Duration (months)</label>
              <input
                type="number"
                value={duration}
                onChange={e => setDuration(e.target.value)}
                required
                className="border p-2 rounded w-full"
                min="1"
                max="5"
              />
            </div>
            <div className="mb-4">
              <label className="block font-semibold mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                required
                className="border p-2 rounded w-full"
              />
            </div>
            <Button 
              type="submit"
              variant="primary"
              size="md"
              className="mt-2"
            >
              Save Changes
            </Button>
            {message && (
              <div className={`mt-4 p-3 rounded border ${getEditMessageClass()}`}>
                {message}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

const PAGE_SIZE = 10;

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [loans, setLoans] = useState([]);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showActions, setShowActions] = useState({});
  const [actionMessage, setActionMessage] = useState('');
  const [actionType, setActionType] = useState('info');
  const [showLoanDetails, setShowLoanDetails] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [loanDocuments, setLoanDocuments] = useState([]);
  const [showRepaymentForm, setShowRepaymentForm] = useState(false);
  const [repaymentLoan, setRepaymentLoan] = useState(null);
  const [repaymentClientId, setRepaymentClientId] = useState(null);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editLoan, setEditLoan] = useState(null);
  const [editMode, setEditMode] = useState('');
  const [awaitingQueue, setAwaitingQueue] = useState([]);
  const [queueError, setQueueError] = useState('');
  const [showQueue, setShowQueue] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [alert, setAlert] = useState({ type: '', message: '' });
  const [totalItems, setTotalItems] = useState(0);
  // For LoanDetails "Request more details" flow
  const [moreDetailsNotes, setMoreDetailsNotes] = useState({});
  const [showNoteInput, setShowNoteInput] = useState({});
  // Admin-only enhancements
  const [reports, setReports] = useState({ totalLoans: 0, overdueInvoices: 0 });
  const [apiHealthy, setApiHealthy] = useState(false);
  const [overdueTriggering, setOverdueTriggering] = useState(false);
  // Bulk repayments upload
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);

  const downloadSampleCsv = () => {
    const headers = ['loan_id','client_id','amount_paid','payment_date','payment_method','payment_reference'];
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2,'0');
    const dd = String(today.getDate()).padStart(2,'0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const rows = [
      ['101','12','500.00',dateStr,'EFT/Bank Transfer','INV-1001'],
      ['102','15','750.00',dateStr,'Card (POS/Speedpoint)','SLIP-5678'],
      ['103','18','1000.00',dateStr,'PayToday','PT-REF-ABCD']
    ];
    const escape = (v) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? '"' + s.replace(/"/g,'""') + '"' : s;
    };
    const csv = [headers.join(','), ...rows.map(r => r.map(escape).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bulk-payments-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  const [rejectDialog, setRejectDialog] = useState({ open: false, loanId: null, reason: '' });
  const [monthsWindow, setMonthsWindow] = useState(12);

  // Clear alert after 5 seconds
  useEffect(() => {
    if (alert.message) {
      const timer = setTimeout(() => {
        setAlert({ type: '', message: '' });
      }, 5000);
      
      return () => clearTimeout(timer);
    }
  }, [alert]);
  
  // No auto-close timer needed

  const actionsPopupRef = useRef(null);
  
  // Handle staff finalization and contract generation
  const handleGenerate = async (updatedClientData, loan) => {
    try {
      setLoading(true);
      
    // First, call staff-finalize to update the signatures and change status accordingly
      const staffFinalizeData = {
        lenderSignature: updatedClientData.lenderSignature,
        witness2Signature: updatedClientData.witness2Signature,
        initials: updatedClientData.initials,
        signatureLocations: updatedClientData.signatureLocations
      };
      
      // Call staff-finalize API endpoint
      const staffFinalizeResponse = await axios.post(
        apiUrl(`/api/loans/${loan.id}/staff-finalize`), 
        staffFinalizeData,
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );
      
      console.log('DEBUG: AdminDashboard - Staff finalize response:', staffFinalizeResponse.data);
      
    const newStatus = staffFinalizeResponse.data.loanStatus;
    if (newStatus === 'Awaiting Approval' || newStatus === 'Pending') {
        setAlert({
          type: 'success',
      message: `Staff signatures saved successfully. Loan status changed to ${newStatus}.`
        });
        
        // Refresh the loan list to show updated status
        try {
          await fetchLoans();
          await fetchAwaitingQueue();
        } catch (err) {
          console.error("Error refreshing loans:", err);
        }
        
        // Close the modal after successful staff finalization
        setShowLoanDetails(false);
        setSelectedLoan(null);
      } else {
        setAlert({
          type: 'error',
      message: 'Failed to update loan status'
        });
      }
    } catch (error) {
      console.error('Error finalizing staff signatures:', error);
      setAlert({
        type: 'error',
        message: error.response?.data?.message || 'An error occurred while submitting staff signatures'
      });
      
      // Don't close the modal on error - let the user fix their entries and try again
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (actionsPopupRef.current && !actionsPopupRef.current.contains(event.target)) {
        setShowActions({});
      }
    };
    if (Object.values(showActions).some(Boolean)) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showActions]);

  // Fetch documents for a specific loan
  const fetchDocumentsForLoan = async (loanId) => {
    try {
      const token = localStorage.getItem('token');
      console.log(`Fetching documents for loan ID: ${loanId}`);
  const response = await axios.get(apiUrl(`/api/documents/loan/${loanId}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      console.log('Documents fetched:', response.data);
      return response.data;
    } catch (err) {
      console.error('Error fetching loan documents:', err);
      return [];
    }
  };
  
  // Fetch loans
  const fetchLoans = async () => {
    try {
      const token = localStorage.getItem('token');
  const response = await axios.get(apiUrl('/api/loans/'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setLoans(response.data);
    } catch (err) {
      setError('Error fetching loans: ' + err.message);
      throw err; // Rethrow so callers can catch it
    }
  };
  
  // Fetch admin reports (overdue invoices, totals)
  const fetchReports = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(apiUrl('/api/reports'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setReports({
        totalLoans: Number(res.data?.totalLoans || 0),
        overdueInvoices: Number(res.data?.overdueInvoices || 0),
      });
      setApiHealthy(true);
    } catch (err) {
      // If no permission to /api/reports, just mark API as reachable based on generic call
      setApiHealthy(false);
    }
  };
  
  // Fetch loans awaiting staff signature
  const fetchAwaitingQueue = async () => {
    try {
      const token = localStorage.getItem('token');
  const res = await axios.get(apiUrl('/api/loans/awaiting-staff-signature'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setAwaitingQueue(res.data || []);
      setTotalItems(res.data?.length || 0);
      setQueueError('');
    } catch (err) {
      setQueueError('Failed to fetch staff signature queue');
      setTotalItems(0);
    }
  };

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const token = localStorage.getItem('token');
  const response = await axios.get(apiUrl('/api/clients/'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setClients(response.data);
      } catch (err) {
        setError('Error fetching clients: ' + err.message);
      }
    };
    fetchClients();
    fetchLoans();
    fetchAwaitingQueue();
  fetchReports();
  }, []);

  const refreshData = async () => {
    try {
      const token = localStorage.getItem('token');
      const [clientsRes, loansRes] = await Promise.all([
  axios.get(apiUrl('/api/clients/'), {
          headers: { Authorization: `Bearer ${token}` },
        }),
  axios.get(apiUrl('/api/loans/'), {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      setClients(clientsRes.data);
      setLoans(loansRes.data);
  fetchReports();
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
      refreshData();
    } catch (error) {
      setActionMessage('Error approving loan');
      setActionType('error');
    }
  };

  const rejectLoan = async (loanId, rejection_reason) => {
    try {
      const token = localStorage.getItem('token');
  await axios.put(apiUrl(`/api/loans/${loanId}/reject`), { rejection_reason }, {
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

  // Only show clients with loans
  const loansWithClient = loans.map(loan => {
    const client = clients.find(c => c.personal_info && c.personal_info.id === loan.client_id);
    let clientName = 'Unknown';
    if (client && client.personal_info) {
      const { first_name, last_name } = client.personal_info;
      clientName = [first_name, last_name].filter(Boolean).join(' ');
      if (!clientName.trim()) clientName = 'Unknown';
    }
    return {
      ...loan,
      clientName,
      repayments: loan.repayments || [],
      clientId: loan.client_id,
    };
  });

  // Filter by search (show all if searchTerm is empty)
  const filteredLoans = loansWithClient.filter(loan => {
    if (!loan.clientName || typeof loan.clientName !== 'string') return false;
    if (!searchTerm) return true;
    return loan.clientName.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const totalPages = Math.ceil(filteredLoans.length / PAGE_SIZE);
  const paginatedLoans = filteredLoans.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Dashboard stats
  const totalClients = clients.length;
  const totalApprovedLoans = loans.filter(l => l.status === 'Approved').length;
  const totalRejectedLoans = loans.filter(l => l.status === 'Rejected').length;
  // FIX: Sum all repayments amounts for totalRepayments
  const totalRepayments = loans.reduce((sum, loan) => {
    if (loan.repayments && Array.isArray(loan.repayments)) {
      return sum + loan.repayments.reduce((s, r) => s + Number(r.amount ?? r.amount_paid ?? 0), 0);
    }
    return sum;
  }, 0);

  // Admin KPIs
  const now = new Date();
  const approvalsPendingCount = loans.filter(l => l.status === 'Awaiting Approval').length;
  const totalOutstandingAmount = (() => {
    const excluded = new Set(['Rejected', 'Awaiting Approval', 'Awaiting Staff', 'Pending', 'Cancelled']);
    return loans.reduce((sum, l) => {
      if (excluded.has(l.status)) return sum;
      const base = l.total_due ?? l.outstanding ?? 0;
      const num = Number(base);
      return sum + (!isNaN(num) && num > 0 ? num : 0);
    }, 0);
  })();
  const todaysRepayments = loans.reduce((sum, loan) => {
    if (!Array.isArray(loan.repayments)) return sum;
    const add = loan.repayments.reduce((s, r) => {
      const d = new Date(r.date || r.payment_date);
      const amt = Number(r.amount ?? r.amount_paid ?? 0);
      if (!isNaN(d.getTime()) && !isNaN(amt)) {
        if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
          return s + amt;
        }
      }
      return s;
    }, 0);
    return sum + add;
  }, 0);
  // Fallback overdue loan count (if /api/reports is not available)
  const overdueLoansApprox = loans.filter(l => {
    if (!l.due_date) return false;
    const due = new Date(l.due_date);
    if (isNaN(due.getTime())) return false;
    const base = Number(l.total_due ?? l.outstanding ?? 0);
    return now > due && base > 0 && !['Paid Off','Rejected','Cancelled'].includes(l.status);
  }).length;
  const overdueCount = reports.overdueInvoices || overdueLoansApprox;

  const toCurrency = (n) => {
    const num = Number(n || 0);
    return `N$${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Overdue priority list (top 5)
  const overduePriority = loans
    .filter(l => l.due_date && !['Paid Off','Rejected','Cancelled'].includes(l.status))
    .map(l => {
      const due = new Date(l.due_date);
      const diffDays = isNaN(due.getTime()) ? 0 : Math.max(0, Math.floor((now - due) / (1000 * 60 * 60 * 24)));
      return {
        id: l.id,
        clientName: l.clientName,
        daysOverdue: diffDays,
        totalDue: Number(l.total_due ?? l.outstanding ?? 0),
        status: l.status,
      };
    })
    .filter(x => x.daysOverdue > 0 && x.totalDue > 0)
    .sort((a, b) => b.daysOverdue - a.daysOverdue)
    .slice(0, 5);

  const awaitingApproval = loans.filter(l => l.status === 'Awaiting Approval');

  // Chart helpers
  const getLastNMonths = (n) => {
    const months = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(d.toLocaleString('default', { month: 'short', year: '2-digit' }));
    }
    return months;
  };

  const monthLabels = getLastNMonths(monthsWindow);

  const getMonthlyCounts = (items, dateField, filterFn) => {
    const counts = Array(monthsWindow).fill(0);
    const now = new Date();
    items.forEach(item => {
      // Defensive check for nested date fields
      let dateVal = item[dateField];
      if (dateField.includes('.')) {
        const [obj, field] = dateField.split('.');
        dateVal = item[obj] ? item[obj][field] : undefined;
      }
      if (!dateVal) return;
      const date = new Date(dateVal);
      if (isNaN(date.getTime())) return;
      const diffMonths = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
      if (diffMonths >= 0 && diffMonths < monthsWindow && (!filterFn || filterFn(item))) {
        counts[(monthsWindow - 1) - diffMonths] += 1;
      }
    });
    return counts;
  };

  const monthlyClients = getMonthlyCounts(clients, 'personal_info.created_at');
  const monthlyApprovedLoans = getMonthlyCounts(
    loans,
    'created_at',
    l => l.status === 'Approved'
  );
  const monthlyRejectedLoans = getMonthlyCounts(
    loans,
    'created_at',
    l => l.status === 'Rejected'
  );
  // FIX: Sum repayments per month for monthlyRepayments
  const monthlyRepayments = (() => {
    const sums = Array(monthsWindow).fill(0);
    const now = new Date();
    loans.forEach(loan => {
      if (loan.repayments && Array.isArray(loan.repayments)) {
        loan.repayments.forEach(r => {
          const date = new Date(r.date || r.payment_date);
          if (isNaN(date.getTime())) return;
          const diffMonths = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
          if (diffMonths >= 0 && diffMonths < monthsWindow) {
            const val = Number(r.amount ?? r.amount_paid);
            if (!isNaN(val)) sums[(monthsWindow - 1) - diffMonths] += val;
          }
        });
      }
    });
    return sums;
  })();

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: { display: false },
      tooltip: { mode: 'index', intersect: false },
    },
    scales: {
      x: { grid: { display: false } },
      y: { beginAtZero: true, grid: { color: '#e5e7eb' } },
    },
  };

  const clientsChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Clients',
        data: monthlyClients,
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37,99,235,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const approvedLoansChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Approved Loans',
        data: monthlyApprovedLoans,
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34,197,94,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const rejectedLoansChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Rejected Loans',
        data: monthlyRejectedLoans,
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239,68,68,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const repaymentsChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Repayments',
        data: monthlyRepayments,
        borderColor: '#eab308',
        backgroundColor: 'rgba(234,179,8,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const handleShowActions = (loanId) => {
    setShowActions(prev => ({
      ...Object.fromEntries(Object.keys(prev).map(id => [id, false])),
      [loanId]: !prev[loanId],
    }));
  };

  const handleCloseActions = () => setShowActions({});

  const handleShowLoanDetails = async (loan) => {
    const documents = await fetchDocumentsForLoan(loan.id);
    setLoanDocuments(documents);
    setSelectedLoan({...loan, documents});
    setShowLoanDetails(true);
    handleCloseActions();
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

  const handleShowEditForm = (loan) => {
    setEditLoan(loan);
    setShowEditForm(true);
    handleCloseActions();
  };

  const handleCloseEditForm = () => {
    setShowEditForm(false);
    setEditLoan(null);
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

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Admin Dashboard
      </h1>

      {/* Quick KPI row */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
          <div className="text-xs text-gray-500">Total Outstanding</div>
          <div className="text-2xl font-bold text-blue-700 mt-1">{toCurrency(totalOutstandingAmount)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
          <div className="text-xs text-gray-500">Overdue Invoices</div>
          <div className="text-2xl font-bold text-red-600 mt-1">{overdueCount}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
          <div className="text-xs text-gray-500">Approvals Pending</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{approvalsPendingCount}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
          <div className="text-xs text-gray-500">Today's Repayments</div>
          <div className="text-2xl font-bold text-green-700 mt-1">{toCurrency(todaysRepayments)}</div>
        </div>
      </div>

      {/* Health + Actions */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${apiHealthy ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
          {apiHealthy ? 'API Online' : 'Reports Unavailable'}
        </span>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-600">Range</label>
          <select
            className="border rounded px-2 py-1 text-sm"
            value={monthsWindow}
            onChange={(e) => setMonthsWindow(Number(e.target.value))}
          >
            <option value={3}>Last 3 months</option>
            <option value={6}>Last 6 months</option>
            <option value={12}>Last 12 months</option>
          </select>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={overdueTriggering}
          onClick={async () => {
            try {
              setOverdueTriggering(true);
              await axios.post(apiUrl('/api/test-overdue-loans'));
              setActionMessage('Overdue processor ran successfully');
              setActionType('success');
              await refreshData();
            } catch (e) {
              setActionMessage('Failed to run overdue processor');
              setActionType('error');
            } finally {
              setOverdueTriggering(false);
            }
          }}
          icon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
            </svg>
          }
        >
          {overdueTriggering ? 'Running…' : 'Run Overdue Processor'}
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setBulkResult(null);
            setShowBulkUpload(true);
          }}
          icon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
          }
        >
          Bulk Payment Upload
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div className="bg-blue-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-blue-700">{totalClients}</span>
          <span className="text-sm text-gray-600 mb-2">Total Clients</span>
          <Line data={clientsChartData} options={chartOptions} height={80} />
        </div>
        <div className="bg-green-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-green-700">{totalApprovedLoans}</span>
          <span className="text-sm text-gray-600 mb-2">Approved Loans</span>
          <Line data={approvedLoansChartData} options={chartOptions} height={80} />
        </div>
        <div className="bg-yellow-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-yellow-700">{totalRepayments}</span>
          <span className="text-sm text-gray-600 mb-2">Repayments Made</span>
          <Line data={repaymentsChartData} options={chartOptions} height={80} />
        </div>
        <div className="bg-red-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-red-700">{totalRejectedLoans}</span>
          <span className="text-sm text-gray-600 mb-2">Rejected Loans</span>
          <Line data={rejectedLoansChartData} options={chartOptions} height={80} />
        </div>
      </div>

      {actionMessage && (
        <div className={`mb-4 p-3 rounded border flex items-center justify-between ${getMessageClass()}`}>
          <span>{actionMessage}</span>
          <Button
            onClick={() => setActionMessage('')}
            variant="text"
            size="sm"
            className="ml-4 !p-1 rounded-full"
            aria-label="Close"
            title="Close"
            icon={
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
              </svg>
            }
          />
          
        </div>
      )}

      {error && <div className="p-3 rounded-lg mb-4 bg-red-100 text-red-700">{error}</div>}
      {alert.message && (
        <div className={`p-3 rounded-lg mb-4 ${alert.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
          {alert.message}
        </div>
      )}

  {/* Overdue Priority List */}
      
      <div className="mb-6">
        <h2 className="text-xl font-bold text-blue-800 mb-2">Overdue Priority</h2>
        {/* Desktop table */}
        <div className="p-2 rounded-lg bg-white shadow-md overflow-x-auto hidden md:block">
          {overduePriority.length === 0 ? (
            <div className="p-3 text-center text-gray-500">No overdue items.</div>
          ) : (
            <table className="w-full text-left divide-y divide-gray-100">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loan ID</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Client</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Days Overdue</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {overduePriority.map((row, idx) => (
                  <tr key={row.id} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-100`}>
                    <td className="px-3 py-2 whitespace-nowrap"><span className="text-sm font-medium text-gray-900">{row.id}</span></td>
                    <td className="px-3 py-2 whitespace-nowrap"><span className="text-sm text-gray-900">{row.clientName || '-'}</span></td>
                    <td className="px-3 py-2 whitespace-nowrap"><span className="text-sm text-red-700 font-semibold">{row.daysOverdue}</span></td>
                    <td className="px-3 py-2 whitespace-nowrap"><span className="text-sm font-medium">{toCurrency(row.totalDue)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {/* Mobile cards */}
        <div className="md:hidden space-y-3">
          {overduePriority.length === 0 ? (
            <div className="p-3 text-center text-gray-500 bg-white rounded-lg shadow">No overdue items.</div>
          ) : (
            overduePriority.map((row, idx) => (
              <div
                key={row.id}
                className={`p-4 rounded-lg shadow bg-white border-l-4 border-red-500`}
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="font-semibold">Loan #{row.id}</span>
                  <span className="px-2 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700">Overdue</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Client</div>
                    <div className="font-medium">{row.clientName || '-'}</div>
                  </div>
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Days Overdue</div>
                    <div className="font-semibold text-red-700">{row.daysOverdue}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-gray-500 text-xs uppercase">Total Due</div>
                    <div className="font-semibold">{toCurrency(row.totalDue)}</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="mb-4">
        <h2 className="text-xl font-bold text-blue-800 mb-2">Awaiting Staff Signature</h2>
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-1">
            <Button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              variant="secondary"
              size="sm"
              className="rounded-l-lg"
              title="First"
            >
              &#171;
            </Button>
            <Button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              variant="secondary"
              size="sm"
              className="rounded-none"
              title="Previous"
            >
              &#8249;
            </Button>
            <span className="px-3 py-1 border border-gray-300 bg-blue-50 rounded text-blue-700 font-semibold">
              Page {currentPage} of {Math.max(1, Math.ceil(totalItems / PAGE_SIZE))}
            </span>
            <Button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, Math.ceil(totalItems / PAGE_SIZE)))}
              disabled={currentPage === Math.ceil(totalItems / PAGE_SIZE) || totalItems === 0}
              variant="secondary"
              size="sm"
              className="rounded-none"
              title="Next"
            >
              &#8250;
            </Button>
            <Button
              onClick={() => setCurrentPage(Math.ceil(totalItems / PAGE_SIZE))}
              disabled={currentPage === Math.ceil(totalItems / PAGE_SIZE) || totalItems === 0}
              variant="secondary"
              size="sm"
              className="rounded-r-lg"
              title="Last"
            >
              &#187;
            </Button>
          </div>
          
          <Button
            onClick={fetchAwaitingQueue}
            variant="primary"
            size="md"
            icon={
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
              </svg>
            }
          >
            Refresh
          </Button>
        </div>
        {queueError && <div className="mb-4 p-3 bg-red-50 text-red-700 rounded">{queueError}</div>}
        <div className="p-2 rounded-lg bg-white shadow-md overflow-x-auto hidden md:block">
          {awaitingQueue.length === 0 ? (
            <div className="p-3 text-center text-gray-500">No items in the queue.</div>
          ) : (
            <table className="w-full text-left divide-y divide-gray-100">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loan ID</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Client</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Submitted</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {awaitingQueue.map((item, index) => (
                  <tr key={item.id} className={`${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-100 transition-colors`}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm font-medium text-gray-900">{item.id}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{item.clientName}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{formatDateDMY(item.client_signed_at)}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                        Awaiting Staff
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Button
                        variant="primary"
                        size="sm"
                        icon={
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                          </svg>
                        }
                        onClick={async () => {
                          try {
                            const documents = await fetchDocumentsForLoan(item.id);
                            setLoanDocuments(documents);
                            setSelectedLoan({...item, documents});
                            // Directly open LoanDetails modal (Review opens details now)
                            setShowLoanDetails(true);
                          } catch (error) {
                            console.error("Error in review flow:", error);
                          }
                        }}
                      >
                        Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        
        {/* Responsive Card View for Mobile */}
        <div className="md:hidden mt-4 space-y-4">
          {awaitingQueue.length === 0 ? (
            <div className="bg-white p-4 rounded-lg shadow text-center text-gray-500">
              No items in the queue
            </div>
          ) : (
            awaitingQueue.map((item) => (
              <div 
                key={item.id}
                className="p-4 rounded-lg shadow bg-white border-l-4 border-yellow-500"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="font-bold">Loan #{item.id}</span>
                  <span className="px-2 py-1 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-800">
                    Awaiting Staff
                  </span>
                </div>
                
                <div className="grid grid-cols-2 gap-3 text-sm mb-4">
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Client</div>
                    <div className="font-medium">{item.clientName}</div>
                  </div>
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Submitted</div>
                    <div className="font-medium">{formatDateDMY(item.client_signed_at)}</div>
                  </div>
                </div>
                
                <div className="flex space-x-2">
                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    icon={
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                      </svg>
                    }
                    onClick={async () => {
                      try {
                        const documents = await fetchDocumentsForLoan(item.id);
                        setLoanDocuments(documents);
                        setSelectedLoan({...item, documents});
                        // Review opens LoanDetails directly
                        setShowLoanDetails(true);
                      } catch (error) {
                        console.error("Error in review flow:", error);
                      }
                    }}
                  >
                    Review
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Awaiting Approval Queue */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-blue-800 mb-2">Awaiting Approval</h2>
        {/* Desktop table */}
        <div className="p-2 rounded-lg bg-white shadow-md overflow-x-auto hidden md:block">
          {awaitingApproval.length === 0 ? (
            <div className="p-3 text-center text-gray-500">No loans awaiting approval.</div>
          ) : (
            <table className="w-full text-left divide-y divide-gray-100">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loan ID</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Client</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Updated</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {awaitingApproval.map((item, index) => (
                  <tr key={item.id} className={`${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-100 transition-colors`}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm font-medium text-gray-900">{item.id}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{item.clientName}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{formatDateDMY(item.updated_at)}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={async () => {
                          try {
                            // Reuse existing loader for consistency
                            const documents = await fetchDocumentsForLoan(item.id);
                            setLoanDocuments(documents);
                            setSelectedLoan({ ...item, documents });
                            setShowLoanDetails(true);
                          } catch (e) {
                            console.error('Error opening details:', e);
                          }
                        }}
                      >
                        View Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {/* Mobile cards */}
        <div className="md:hidden space-y-3 mt-4">
          {awaitingApproval.length === 0 ? (
            <div className="bg-white p-4 rounded-lg shadow text-center text-gray-500">
              No loans awaiting approval.
            </div>
          ) : (
            awaitingApproval.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-lg shadow bg-white border-l-4 border-amber-500"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="font-bold">Loan #{item.id}</span>
                  <span className="px-2 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                    Awaiting Approval
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm mb-3">
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Client</div>
                    <div className="font-medium">{item.clientName || '-'}</div>
                  </div>
                  <div>
                    <div className="text-gray-500 text-xs uppercase">Updated</div>
                    <div className="font-medium">{formatDateDMY(item.updated_at)}</div>
                  </div>
                </div>
                <div className="flex">
                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    onClick={async () => {
                      try {
                        const documents = await fetchDocumentsForLoan(item.id);
                        setLoanDocuments(documents);
                        setSelectedLoan({ ...item, documents });
                        setShowLoanDetails(true);
                      } catch {}
                    }}
                  >
                    View Details
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {showLoanDetails && selectedLoan && (
        // Show LoanDetails only for Awaiting Approval. For Awaiting Staff, use StaffReviewModal so lender can sign.
        (selectedLoan.status === 'Awaiting Approval') ? (
          <LoanDetails
            loan={selectedLoan}
            onClose={() => {
              setShowLoanDetails(false);
              setSelectedLoan(null);
            }}
            canApprove={selectedLoan.status === 'Awaiting Approval'}
            canReject={selectedLoan.status === 'Awaiting Approval'}
            canRevertToPending={false}
            approveLoan={async (loanId) => {
              await approveLoan(loanId);
            }}
            onApproved={() => {
              // Close modal and navigate to dashboard after approval
              setShowLoanDetails(false);
              setSelectedLoan(null);
              navigate('/admin');
            }}
            handleShowRejectionForm={() => {}}
            moreDetailsNotes={moreDetailsNotes}
            setMoreDetailsNotes={setMoreDetailsNotes}
            showNoteInput={showNoteInput}
            setShowNoteInput={setShowNoteInput}
            userRole={'Admin'}
            onSavedNote={async () => {
              setAlert({ type: 'success', message: 'Note saved and sent to client' });
              await refreshData();
            }}
          />
        ) : (
          <>
            <StaffReviewModal
              item={selectedLoan}
              clients={clients}
              onGenerate={handleGenerate}
              isLoading={loading}
              onSavedNote={async () => {
                setAlert({ type: 'success', message: 'Note saved and sent to client' });
                await refreshData();
              }}
              onClose={() => {
                setShowLoanDetails(false);
                setSelectedLoan(null);
              }}
              onEdit={() => {
                // Open the shared LoanEditForm in staff-review mode
                setEditLoan({ ...selectedLoan, clientName: selectedLoan.clientName || '' });
                setEditMode('staff-review');
                setShowEditForm(true);
                // Close the review modal
                setShowLoanDetails(false);
                setSelectedLoan(null);
              }}
            />
          </>
        )
      )}
      {showEditForm && editLoan && (
        <SharedLoanEditForm
          loan={editLoan}
          mode={editMode}
          onClose={() => {
            setShowEditForm(false);
            setEditLoan(null);
            setEditMode('');
            // refresh data after edit
            fetchLoans();
            fetchAwaitingQueue();
          }}
          onSaved={() => {
            setShowEditForm(false);
            setEditLoan(null);
            setEditMode('');
            fetchLoans();
            fetchAwaitingQueue();
          }}
        />
      )}

      {/* Reject dialog */}
      {rejectDialog.open && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white w-full max-w-md rounded-lg shadow-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-red-700">Reject Loan #{rejectDialog.loanId}</h3>
              <Button
                variant="text"
                size="sm"
                className="!p-1 rounded-full"
                onClick={() => setRejectDialog({ open: false, loanId: null, reason: '' })}
                icon={
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                  </svg>
                }
              />
            </div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
            <textarea
              className="w-full border rounded p-2 h-28"
              value={rejectDialog.reason}
              onChange={(e) => setRejectDialog(prev => ({ ...prev, reason: e.target.value }))}
              placeholder="Provide a clear reason for rejection"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setRejectDialog({ open: false, loanId: null, reason: '' })}>Cancel</Button>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  const reason = (rejectDialog.reason || '').trim();
                  if (!reason) {
                    setActionMessage('Rejection reason is required');
                    setActionType('error');
                    return;
                  }
                  await rejectLoan(rejectDialog.loanId, reason);
                  setRejectDialog({ open: false, loanId: null, reason: '' });
                }}
              >
                Confirm Reject
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Payments Upload Modal */}
      {showBulkUpload && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white w-full max-w-xl rounded-lg shadow-xl p-5 relative">
            <Button
              variant="text"
              size="sm"
              className="!p-1 rounded-full absolute top-3 right-3"
              onClick={() => setShowBulkUpload(false)}
              title="Close"
              icon={
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              }
            />
            <h3 className="text-lg font-semibold text-blue-800 mb-3">Bulk Payment Upload</h3>
            <p className="text-sm text-gray-600 mb-3">Upload a CSV file containing repayments. Use the sample format for columns and values.</p>
            <div className="text-xs text-gray-500 mb-3">
              Columns: <code className="bg-gray-50 px-1 py-0.5 rounded">loan_id, client_id, amount_paid, payment_date, payment_method, payment_reference</code><br/>
              payment_date format: YYYY-MM-DD. Methods: Cash, EFT/Bank Transfer, Debit Order, Card (POS/Speedpoint), PayToday, PayPulse, PayPulse (Bank Windhoek), BlueWallet, FNB eWallet/Pay2Cell, ATM Cash Deposit, Stop Order, MTC Pay, Other.
            </div>
            <div className="mb-3">
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="text-blue-600 hover:underline text-sm"
                title="Download sample CSV"
              >
                Download sample CSV
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fileInput = e.currentTarget.querySelector('#bulk-csv-file');
                const file = fileInput?.files?.[0];
                if (!file) {
                  setActionMessage('Please choose a CSV file to upload');
                  setActionType('warning');
                  return;
                }
                try {
                  setBulkUploading(true);
                  const fd = new FormData();
                  fd.append('file', file);
                  const res = await axios.post(
                    apiUrl('/api/loans/bulk-repayments'),
                    fd,
                    { headers: { Authorization: `Bearer ${localStorage.getItem('token')}`, 'Content-Type': 'multipart/form-data' } }
                  );
                  setBulkResult(res.data);
                  setActionMessage('Bulk upload completed');
                  setActionType('success');
                  // Auto-download disabled; users can click buttons to download CSVs
                  await refreshData();
                } catch (err) {
                  const msg = err?.response?.data?.error || 'Bulk upload failed';
                  setActionMessage(msg);
                  setActionType('error');
                } finally {
                  setBulkUploading(false);
                }
              }}
            >
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">CSV File</label>
                <div
                  className="border-2 border-dashed rounded p-4 text-center cursor-pointer hover:bg-gray-50"
                  onClick={() => document.getElementById('bulk-csv-file')?.click()}
                  onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const input = document.getElementById('bulk-csv-file');
                    if (input && e.dataTransfer?.files?.length) {
                      input.files = e.dataTransfer.files;
                      // trigger change event so UI updates
                      const ev = new Event('change', { bubbles: true });
                      input.dispatchEvent(ev);
                    }
                  }}
                >
                  <div className="text-gray-600 text-sm">Drag & drop CSV here, or click to browse</div>
                  <div className="mt-2">
                    <input id="bulk-csv-file" type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => {
                      const name = e.target.files?.[0]?.name || '';
                      const label = document.getElementById('bulk-csv-file-label');
                      if (label) label.textContent = name ? `Selected: ${name}` : 'No file selected';
                    }} />
                    <div id="bulk-csv-file-label" className="text-xs text-gray-500">No file selected</div>
                  </div>
                </div>
                <div className="flex justify-end mt-2">
                  <button
                    type="button"
                    className="text-xs text-gray-600 hover:underline"
                    onClick={() => {
                      const input = document.getElementById('bulk-csv-file');
                      if (input) {
                        input.value = '';
                        const label = document.getElementById('bulk-csv-file-label');
                        if (label) label.textContent = 'No file selected';
                      }
                    }}
                  >
                    Clear selection
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setShowBulkUpload(false)}>Cancel</Button>
                <Button variant="primary" size="sm" type="submit" disabled={bulkUploading}
                  icon={
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
                    </svg>
                  }
                >
                  {bulkUploading ? 'Uploading…' : 'Upload CSV'}
                </Button>
              </div>
            </form>
            {bulkResult && (
              <div className="mt-4 border-t pt-3">
                <div className="text-sm text-gray-700 mb-2">Processed: {bulkResult.processed} • Success: {bulkResult.success} • Failed: {bulkResult.failed}</div>
                {Array.isArray(bulkResult.results) && bulkResult.results.length > 0 && (
                  <div className="max-h-40 overflow-auto border rounded">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-2 py-1 text-left">Row</th>
                          <th className="px-2 py-1 text-left">Loan</th>
                          <th className="px-2 py-1 text-left">Status</th>
                          <th className="px-2 py-1 text-left">Message</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkResult.results.map((r, i) => (
                          <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                            <td className="px-2 py-1">{r.row}</td>
                            <td className="px-2 py-1">{r.loanId ?? '-'}</td>
                            <td className="px-2 py-1">{r.status}</td>
                            <td className="px-2 py-1">{r.message || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="mt-3 flex gap-2">
                  {bulkResult.failedCsv && (
                    <button
                      type="button"
                      className="px-3 py-1 rounded bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 text-sm"
                      onClick={() => {
                        const blob = new Blob([bulkResult.failedCsv], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'bulk-repayments-failed.csv';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Download Failed CSV
                    </button>
                  )}
                  {bulkResult.successCsv && (
                    <button
                      type="button"
                      className="px-3 py-1 rounded bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 text-sm"
                      onClick={() => {
                        const blob = new Blob([bulkResult.successCsv], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'bulk-repayments-success.csv';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Download Success CSV
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;