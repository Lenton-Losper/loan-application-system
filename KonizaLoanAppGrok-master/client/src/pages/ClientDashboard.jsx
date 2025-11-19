import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import ContractPreview from '../components/ContractPreview';
import LoanDetails from '../components/Forms/LoanDetails';
import CameraCapture from '../components/CameraCapture';
import InvoiceModal from '../components/InvoiceModal';
import { Line } from 'react-chartjs-2';
import { Chart, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler } from 'chart.js';
import Button from '../components/UI/Button';
import NextPaymentCard from '../components/NextPaymentCard';
import ApplicationStepper from '../components/ApplicationStepper';
import LoansStatusDropdown from '../components/LoansStatusDropdown';
import LoansSortControl from '../components/LoansSortControl';
import DueAlertsStrip from '../components/DueAlertsStrip';
import SearchBox from '../components/SearchBox';
import CSVExportButton from '../components/CSVExportButton';
import ProfileCompletenessCard from '../components/ProfileCompletenessCard';
import DocumentsHubCard from '../components/DocumentsHubCard';
import html2pdf from 'html2pdf.js';
import { enrichLoanForInvoice as enrichInvoiceLoan, renderInvoiceHtml } from '../utils/invoiceUtils';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

const PAGE_SIZE = 5;

// Small helper component to render client notes and attached documents in the contract modal header
const ClientDocumentsAndNotes = ({ loanId, clientId, loanStatus, requiredPhotoFile, requiredPhotoPreview, setRequiredPhotoFile, setRequiredPhotoPreview }) => {
  const [docs, setDocs] = useState([]);
  const [notes, setNotes] = useState([]);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
  const fetchData = async () => {
      const token = localStorage.getItem('token');
      if (!token || !loanId) return;
      try {
  const dRes = await fetch(apiUrl(`/api/document/loan/${loanId}`), { headers: { 'Authorization': `Bearer ${token}` } });
        if (dRes.ok) {
          const j = await dRes.json();
          setDocs(j.documents || []);
        }
      } catch (e) { console.warn('Failed to fetch docs', e); }
      try {
  const nRes = await fetch(apiUrl(`/api/loans/${loanId}/notes`), { headers: { 'Authorization': `Bearer ${token}` } });
        if (nRes.ok) {
          const nj = await nRes.json();
          const notesArray = Array.isArray(nj) ? nj : (Array.isArray(nj.notes) ? nj.notes : []);
          setNotes(notesArray || []);
        }
      } catch (e) { console.warn('Failed to fetch notes', e); }
    };
    fetchData();
  }, [loanId]);

  const refresh = async () => {
    const token = localStorage.getItem('token');
    if (!token || !loanId) return;
    try {
  const dRes = await fetch(apiUrl(`/api/document/loan/${loanId}`), { headers: { 'Authorization': `Bearer ${token}` } });
      if (dRes.ok) {
        const j = await dRes.json();
        setDocs(j.documents || []);
      }
    } catch (e) { console.warn('Failed to refresh docs', e); }
  };

  const uploadFile = async (file, docType) => {
    if (!clientId || !file) return;
    setUploading(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('contract', file);
      
      // For client-level documents (like Identification), don't include loan_id
      const isClientDocument = ['Identification', 'Proof of Residence', 'Proof of Address', 'POR'].includes(docType);
      
      if (!isClientDocument && loanId) {
        formData.append('loan_id', loanId);
      }
      
      formData.append('client_id', clientId);
      formData.append('document_type', docType || 'Document');

  const res = await fetch(apiUrl('/api/document/upload'), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });
      if (!res.ok) throw new Error('Upload failed');
      await refresh();
    } catch (err) {
      console.error('Error uploading document:', err);
      alert('Upload failed');
    } finally {
      setUploading(false);
    }
  };

  // Helper for the mandatory add-photo capture (used in Pending mode)
  const onPhotoCaptured = (file, dataUrl) => {
    if (typeof setRequiredPhotoFile === 'function') setRequiredPhotoFile(file);
    if (typeof setRequiredPhotoPreview === 'function') setRequiredPhotoPreview(dataUrl || null);
  };

  if (!loanId) return null;

  return (
    <div className="mb-6">
      {notes && notes.length > 0 && (
        <div className="mb-4 p-3 bg-yellow-50 border-l-4 border-yellow-300 rounded">
          {notes.map(n => (
            <div key={n.id} className="text-sm text-gray-800 mb-2">
              <strong className="block text-xs text-gray-600">Message from staff:</strong>
              <div dangerouslySetInnerHTML={{ __html: n.note || n.note_text || '' }} />
              <div className="text-xs text-gray-500 mt-1">{n.created_at ? new Date(n.created_at).toLocaleString() : ''}</div>
            </div>
          ))}
        </div>
      )}

  {docs && docs.length > 0 && (
        <div className="mb-6">
          <h3 className="text-lg font-semibold mb-3 border-b pb-1">Attached Documents</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {docs.map(doc => {
              const token = localStorage.getItem('token');
              const isImage = doc.mime_type ? doc.mime_type.startsWith('image/') : /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(doc.file_path || '');
              const docType = (doc.document_type || '').toLowerCase();
              let iconColor = 'text-gray-600';
              if (docType.includes('identification') || docType.includes('id')) iconColor = 'text-blue-600';
              else if (docType.includes('bank') || docType.includes('statement')) iconColor = 'text-green-600';
              else if (docType.includes('payslip') || docType.includes('pay slip')) iconColor = 'text-yellow-600';
              else if (docType.includes('contract') || docType.includes('agreement')) iconColor = 'text-red-600';

              const viewDocument = async (id) => {
                if (!token) { alert('Please log in'); return; }
                try {
                  const resp = await fetch(apiUrl(`/api/document/${id}/view`), { headers: { Authorization: `Bearer ${token}` } });
                  if (!resp.ok) return alert('Failed to open document');
                  const blob = await resp.blob();
                  const url = URL.createObjectURL(blob);
                  window.open(url, '_blank');
                } catch {
                  alert('Failed to open document');
                }
              };

              const downloadDocument = async (id, fileName) => {
                if (!token) { alert('Please log in'); return; }
                try {
                  const resp = await fetch(apiUrl(`/api/document/download/${id}`), { headers: { Authorization: `Bearer ${token}` } });
                  if (!resp.ok) return alert('Failed to download');
                  const blob = await resp.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = fileName || 'document';
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                } catch {
                  alert('Failed to download');
                }
              };

              return (
                <div key={doc.id} className="bg-gray-50 rounded-lg overflow-hidden border border-gray-200 hover:shadow-md transition-shadow">
                  <div className="p-3 flex items-center gap-3">
                    {isImage && token ? (
                      <InlineImage id={doc.id} alt={doc.document_type} />
                    ) : (
                      <div className={`w-20 h-14 flex items-center justify-center bg-white rounded ${iconColor}`}>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-current" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                    )}

                    <div className="flex-1">
                      <div className={`text-sm font-medium ${iconColor} mb-1`}>{doc.document_type || doc.file_name || 'Document'}</div>
                      <div className="text-xs text-gray-500 truncate">{doc.file_name || doc.file_path || 'Document'}</div>
                    </div>
                  </div>

                  <div className="flex border-t border-gray-200">
                    <button
                      className="flex-1 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 transition flex items-center justify-center"
                      onClick={() => viewDocument(doc.id)}
                    >
                      View
                    </button>
                    <div className="border-r border-gray-200"></div>
                    <button
                      className="flex-1 py-2 text-xs font-medium text-green-600 hover:bg-green-50 transition flex items-center justify-center"
                      onClick={() => downloadDocument(doc.id, doc.file_name || `${doc.document_type || 'document'}.pdf`)}
                    >
                      Download
                    </button>
                  </div>

                  {loanStatus === 'Awaiting Client' && (
                    <div className="p-3">
                      {isImage ? (
                        <>
                          <label className="block text-xs font-semibold text-gray-500 mb-1">Re-capture photo</label>
                          <CameraCapture buttonText="Recapture Photo" onPhotoCapture={(file) => { if (file) uploadFile(file, doc.document_type || 'Photo'); }} />
                        </>
                      ) : (
                        <>
                          <label className="block text-xs font-semibold text-gray-500 mb-1">Re-upload document (PDF or image)</label>
                          <input type="file" accept="application/pdf,image/*" onChange={e => { const f = e.target.files[0]; if (f) uploadFile(f, doc.document_type || 'Document'); }} className="text-sm" />
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* If loan is in Pending status, show Add Photo mandatory capture here */}
      {loanStatus === 'Pending' && (
        <div className="mb-6">
          <h3 className="text-lg font-semibold mb-3 border-b pb-1">Add Photo (required)</h3>
          <div className="p-4 bg-white border border-gray-200 rounded-md">
            <p className="text-sm text-gray-600 mb-2">Please capture a clear photo using your camera. This photo is required before signing.</p>
            <CameraCapture buttonText="Capture Photo" onPhotoCapture={onPhotoCaptured} />
            {requiredPhotoPreview && (
              <div className="mt-3">
                <p className="text-xs text-gray-500 mb-1">Preview</p>
                <img src={requiredPhotoPreview} alt="Preview" style={{ maxWidth: 240, borderRadius: 6 }} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Heroicons SVGs for section icons (same as AdminDashboard)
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

// Loan Details Popout - render the styled LoanDetails component (client view)
const LoanDetailsPopout = ({ loan, onClose }) => {
  if (!loan) return null;
  // Use the existing LoanDetails component which provides the formatted UI
  return (
    <LoanDetails
      loan={loan}
      onClose={onClose}
      // Clients don't have approve/reject permissions; pass defaults
      canApprove={false}
      canReject={false}
      canRevertToPending={false}
      userRole={'client'}
    />
  );
};

const ClientDashboard = () => {
  const [loans, setLoans] = useState([]);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [showActions, setShowActions] = useState({});
  const [actionMessage, setActionMessage] = useState('');
  const [actionType, setActionType] = useState('info');
  const [showLoanDetails, setShowLoanDetails] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invoiceLoan, setInvoiceLoan] = useState(null);
  const [showContractModal, setShowContractModal] = useState(false);
  const [selectedLoanForContract, setSelectedLoanForContract] = useState(null);
  const [isGeneratingContract, setIsGeneratingContract] = useState(false);
  const [contractMessage, setContractMessage] = useState('');
  const [clientProfile, setClientProfile] = useState(null);
  const [lastFetchedClient, setLastFetchedClient] = useState(null);
  // Persist dashboard view preferences
  const [searchTerm, setSearchTerm] = useState('');
  const [requiredPhotoFile, setRequiredPhotoFile] = useState(null);
  const [requiredPhotoPreview, setRequiredPhotoPreview] = useState(null);
  const [references, setReferences] = useState({
    reference1_name: '',
    reference1_tel: '',
    reference2_name: '',
    reference2_tel: ''
  });
  const [filterStatus, setFilterStatus] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dash.filterStatus')) || 'All'; } catch { return 'All'; }
  });
  const [sortBy, setSortBy] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dash.sortBy')) || { key: 'id', dir: 'desc' }; } catch { return { key: 'id', dir: 'desc' }; }
  });

  useEffect(() => {
    try { localStorage.setItem('dash.filterStatus', JSON.stringify(filterStatus)); } catch {}
  }, [filterStatus]);
  useEffect(() => {
    try { localStorage.setItem('dash.sortBy', JSON.stringify(sortBy)); } catch {}
  }, [sortBy]);

  // Distinctive row background colors by status (desktop table)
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
        setError('');
      } catch (error) {
        setError('Failed to fetch loans');
        if (error.response?.status === 403) {
          setError(error.response.data.error || 'Access denied: You must be logged in as a client to view your loans.');
        }
      }
    };
    fetchLoans();
  }, []);

  // Stats using new schema
  const totalLoans = loans.length;
  const totalAmount = loans.reduce((sum, loan) => sum + (parseFloat(loan.principal_amount) || 0), 0);
  const totalOutstanding = loans.reduce((sum, loan) => {
    const td = parseFloat(loan.total_due);
    const out = parseFloat(loan.outstanding);
    const val = !isNaN(td) && td > 0 ? td : (!isNaN(out) && out > 0 ? out : 0);
    return sum + val;
  }, 0);

  // Chart helpers
  const getLast12Months = () => {
    const months = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(d.toLocaleString('default', { month: 'short', year: '2-digit' }));
    }
    return months;
  };

  const monthLabels = getLast12Months();

  const getMonthlyCounts = (items, dateField, filterFn) => {
    const counts = Array(12).fill(0);
    const now = new Date();
    items.forEach(item => {
      const date = new Date(item[dateField]);
      const diffMonths = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
      if (diffMonths >= 0 && diffMonths < 12 && (!filterFn || filterFn(item))) {
        counts[11 - diffMonths] += 1;
      }
    });
    return counts;
  };

  // Helper to compute monthly sums based on a date field
  const getMonthlySums = (items, dateField, valueSelector) => {
    const sums = Array(12).fill(0);
    const now = new Date();
    items.forEach(item => {
      const date = new Date(item[dateField]);
      if (isNaN(date.getTime())) return;
      const diffMonths = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
      if (diffMonths >= 0 && diffMonths < 12) {
        const val = Number(valueSelector(item) || 0);
        if (!isNaN(val)) sums[11 - diffMonths] += val;
      }
    });
    return sums;
  };

  const monthlyLoans = getMonthlyCounts(loans, 'created_at');
  // Sum outstanding amounts per month, regardless of status (aligns with Total Outstanding metric)
  const monthlyOutstanding = getMonthlySums(loans, 'created_at', l => {
    const td = parseFloat(l.total_due);
    const out = parseFloat(l.outstanding);
    return (!isNaN(td) && td > 0) ? td : (!isNaN(out) && out > 0 ? out : 0);
  });
  const monthlyPaid = getMonthlyCounts(loans, 'created_at', l => l.status === 'Paid Off');
  const monthlyRejected = getMonthlyCounts(loans, 'created_at', l => l.status === 'Rejected');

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

  const loansChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Loans Taken',
        data: monthlyLoans,
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37,99,235,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const outstandingChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Outstanding Loans',
        data: monthlyOutstanding,
        borderColor: '#eab308',
        backgroundColor: 'rgba(234,179,8,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const paidChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Paid Loans',
        data: monthlyPaid,
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34,197,94,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const rejectedChartData = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Rejected Loans',
        data: monthlyRejected,
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239,68,68,0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  // Helpers for Next Payment widget
  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '-';
    const day = d.getDate().toString().padStart(2, '0');
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const computeNextPaymentLoan = () => {
    const active = (loans || []).filter(l => !['Paid Off', 'Cancelled', 'Rejected'].includes(l.status));
    const withDue = active.filter(l => !!l.due_date);
    if (withDue.length === 0) return null;
    const today = new Date(); today.setHours(0,0,0,0);
    const upcoming = withDue
      .map(l => ({ loan: l, due: new Date(l.due_date) }))
      .filter(x => !isNaN(x.due.getTime()))
      .sort((a, b) => a.due - b.due);
    if (upcoming.length === 0) return null;
    // Pick the nearest due date (whether overdue or upcoming)
    let best = upcoming[0];
    let minAbs = Infinity;
    for (const item of upcoming) {
      const diffDays = Math.round((item.due.getTime() - today.getTime()) / 86400000);
      const abs = Math.abs(diffDays);
      if (abs < minAbs) { minAbs = abs; best = item; }
    }
    const diffDays = Math.round((best.due.getTime() - today.getTime()) / 86400000);
    return {
      loan: best.loan,
      dueDate: best.due,
      diffDays,
      isOverdue: diffDays < 0,
    };
  };
  const nextPayment = computeNextPaymentLoan();

  // Filter loans for table/card display based on search term; keep stats/charts based on all loans
  const filteredLoansBase = loans.filter(l => {
    const values = [
      l.id?.toString() || '',
      l.status || '',
      l.application_type || '',
      l.loan_reason_name || '',
      l.principal_amount?.toString() || '',
      l.principal_amount_plus_interest?.toString() || '',
      l.interest_rate?.toString() || '',
      l.duration_months?.toString() || '',
      l.monthly_payment?.toString() || '',
      l.due_date || '',
      l.outstanding?.toString() || ''
    ].join(' ').toLowerCase();
    return values.includes((searchTerm || '').toLowerCase());
  });

  // Apply quick filter chips
  const filteredLoans = filteredLoansBase.filter(l => {
    if (filterStatus === 'All') return true;
    if (filterStatus === 'Active') return !['Paid Off', 'Rejected', 'Cancelled'].includes(l.status);
    return (l.status || '') === filterStatus;
  });

  // Apply sorting
  const sortedLoans = [...filteredLoans].sort((a, b) => {
    const dir = sortBy.dir === 'asc' ? 1 : -1;
    switch (sortBy.key) {
      case 'principal':
        return ((parseFloat(a.principal_amount)||0) - (parseFloat(b.principal_amount)||0)) * dir;
      case 'outstanding':
        return ((parseFloat(a.outstanding)||0) - (parseFloat(b.outstanding)||0)) * dir;
      case 'due_date':
        return ((new Date(a.due_date||0)).getTime() - (new Date(b.due_date||0)).getTime()) * dir;
      default:
        return ((a.id||0) - (b.id||0)) * dir;
    }
  });

  const totalPages = Math.max(1, Math.ceil(sortedLoans.length / PAGE_SIZE));
  const paginatedLoans = sortedLoans.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Reset to first page when search changes
  useEffect(() => { setCurrentPage(1); }, [searchTerm]);

  const handleShowActions = (loanId) => {
    setShowActions(prev => ({
      ...Object.fromEntries(Object.keys(prev).map(id => [id, false])),
      [loanId]: !prev[loanId],
    }));
  };

  const handleCloseActions = () => setShowActions({});

  const handleShowLoanDetails = (loan) => {
    setSelectedLoan(loan);
    setShowLoanDetails(true);
    handleCloseActions();
  };

  const handleCloseLoanDetails = () => {
    setShowLoanDetails(false);
    setSelectedLoan(null);
  };

  // Open the signed contract document in a new tab (fallback to view-only modal if not found)
  const openSignedContract = async (loan) => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setActionMessage('Please log in to view the contract.');
        setActionType('warning');
        return;
      }
      // Fetch loan documents and find the signed contract
      const docsRes = await axios.get(apiUrl(`/api/document/loan/${loan.id}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      const documents = Array.isArray(docsRes.data)
        ? docsRes.data
        : (docsRes.data && Array.isArray(docsRes.data.documents))
          ? docsRes.data.documents
          : [];

      // Prefer explicit type; otherwise fallback to anything that looks like a signed contract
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
        } catch (e) {
          setActionMessage('Could not open signed contract.');
          setActionType('error');
        }
        return;
      }

      // If no signed contract found, fallback to read-only contract preview
      setActionMessage('Signed contract not found yet. Showing contract preview.');
      setActionType('info');
      openContractModal(loan, true);
    } catch (err) {
      console.warn('Failed to open signed contract, falling back to preview:', err);
      setActionMessage('Could not open signed contract. Showing contract preview.');
      setActionType('warning');
      openContractModal(loan, true);
    }
  };

  const openContractModal = async (loan, viewOnly = false) => {
    try {
      // If not viewOnly, only open contract modal for online pending loans (signing flow)
      // Also allow 'Awaiting Client' for contract review by client
      if (!viewOnly) {
        const allowedStatuses = ['Pending', 'Awaiting Client'];
        if (!allowedStatuses.includes(loan.status) || loan.application_type !== 'Online') {
          setActionMessage('Only pending or awaiting-client online loans can open the contract review.');
          setActionType('info');
          return;
        }
      }

      const token = localStorage.getItem('token');
      
      // Set loading message
      setActionMessage('Loading contract preview...');
      setActionType('info');

      // Check if loan already has signatures
      try {
        // Optional: check if a signed contract already exists
  const docsRes = await axios.get(apiUrl(`/api/document/loan/${loan.id}`), {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        // Check if documents data is in the expected format (array or documents property)
        const documents = Array.isArray(docsRes.data) ? docsRes.data : 
                         (docsRes.data && Array.isArray(docsRes.data.documents)) ? docsRes.data.documents : [];
                         
        const hasContract = documents.some(d => d.document_type === 'Signed Contract');
        if (hasContract) {
          setActionMessage('Contract already submitted for this loan.');
          setActionType('info');
          return;
        }
      } catch (docErr) {
        // Continue even if document check fails
        console.warn('Error checking documents, continuing with contract modal:', docErr);
      }

      // Get client profile data
  const profileRes = await axios.get(apiUrl('/api/clients/my-profile'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      console.log('Client profile loaded:', profileRes.data);
      console.log('Selected loan for contract:', loan);
      
      // Set up the contract modal
      setClientProfile(profileRes.data);
      setSelectedLoanForContract(loan);
      setReferences({ reference1_name: '', reference1_tel: '', reference2_name: '', reference2_tel: '' });
      setContractMessage('');
      setShowContractModal(true);
      setActionMessage(''); // Clear the loading message
    } catch (err) {
      console.error('Error opening contract modal:', err);
      setActionMessage('Failed to start contract review: ' + (err.response?.data?.error || err.message));
      setActionType('error');
    }
  };

  const handleGenerateAndUpload = async (clientDataWithSignature) => {
    if (!selectedLoanForContract || !clientProfile) {
      console.error('Missing required data for contract submission');
      setContractMessage('Missing loan or client data. Please try again.');
      return;
    }
    
    // Validate required fields
    if (!clientDataWithSignature.signature || !clientDataWithSignature.witness1Signature || 
        !clientDataWithSignature.initials?.borrowerInitials || !clientDataWithSignature.initials?.witness1Initials) {
      setContractMessage('Both borrower and witness signatures and initials are required.');
      return;
    }
    
    if (!clientDataWithSignature.reference1_name || !clientDataWithSignature.reference1_tel ||
        !clientDataWithSignature.reference2_name || !clientDataWithSignature.reference2_tel) {
      setContractMessage('Please provide all reference information.');
      return;  
    }
    
    setIsGeneratingContract(true);
    try {
      console.log('Submitting client signatures for online loan ID:', selectedLoanForContract.id);
      console.log('Client data with signatures:', {
        ...clientDataWithSignature,
        signature: clientDataWithSignature.signature ? 'PRESENT' : 'MISSING',
        witness1Signature: clientDataWithSignature.witness1Signature ? 'PRESENT' : 'MISSING',
        initials: clientDataWithSignature.initials ? {
          borrowerInitials: clientDataWithSignature.initials.borrowerInitials ? 'PRESENT' : 'MISSING',
          witness1Initials: clientDataWithSignature.initials.witness1Initials ? 'PRESENT' : 'MISSING'
        } : 'MISSING'
      });
      
      const token = localStorage.getItem('token');
      // Send client signatures and references to queue; no PDF generation here
      const response = await axios.post(
  apiUrl(`/api/loans/${selectedLoanForContract.id}/client-sign`),
        {
          references: {
            reference1_name: clientDataWithSignature.reference1_name,
            reference1_tel: clientDataWithSignature.reference1_tel,
            reference2_name: clientDataWithSignature.reference2_name,
            reference2_tel: clientDataWithSignature.reference2_tel,
          },
          signatureLocations: clientDataWithSignature.signatureLocations,
          signature: clientDataWithSignature.signature, // borrower signature
          initials: clientDataWithSignature.initials, // includes borrowerInitials & witness1Initials
          witness1Signature: clientDataWithSignature.witness1Signature,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      console.log('Server response:', response.data);

      // If loan was Pending, ensure we have captured photo and upload it as 'Online Client Photo'
      if (selectedLoanForContract.status === 'Pending') {
        // Accept either a File or a preview data URL. If only preview exists, convert to Blob/File.
        let photoToUpload = requiredPhotoFile;
        if (!photoToUpload && requiredPhotoPreview) {
          try {
            // convert dataURL to Blob
            const res = await fetch(requiredPhotoPreview);
            const blob = await res.blob();
            // Create a File with a sensible filename
            photoToUpload = new File([blob], `client_photo_${selectedLoanForContract.id}.jpg`, { type: blob.type || 'image/jpeg' });
          } catch (convErr) {
            console.error('Failed to convert preview to file:', convErr);
            setContractMessage('Failed to prepare captured photo for upload. Please recapture and try again');
            setIsGeneratingContract(false);
            return;
          }
        }

        if (!photoToUpload) {
          setContractMessage('Please capture the required client photo before signing');
          setIsGeneratingContract(false);
          return;
        }

        try {
          const formData = new FormData();
          formData.append('contract', photoToUpload);
          formData.append('loan_id', selectedLoanForContract.id);
          formData.append('client_id', clientProfile.personal_info?.id);
          formData.append('document_type', 'Online Client Photo');

          const upRes = await fetch(apiUrl('/api/document/upload'), {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: formData
          });
          if (!upRes.ok) throw new Error('Photo upload failed');
          // Clear required photo after upload
          setRequiredPhotoFile(null);
          setRequiredPhotoPreview(null);
        } catch (upErr) {
          console.error('Failed to upload client photo:', upErr);
          setContractMessage('Failed to upload client photo. Please try again');
          setIsGeneratingContract(false);
          return;
        }
      }
      
      setShowContractModal(false);
      setSelectedLoanForContract(null);
      setContractMessage('');
      setActionMessage('Contract signed successfully! Submitted to staff for review and finalization.');
      setActionType('success');
      
      // Refresh loans to reflect new status "Awaiting Staff Signature"
      try {
  const refreshed = await axios.get(apiUrl('/api/loans/my-loans'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setLoans(refreshed.data);
      } catch (refreshError) {
        console.error('Error refreshing loans after submission:', refreshError);
      }
    } catch (err) {
      console.error('Error submitting signatures:', err);
      setContractMessage(
        err.response?.data?.error || 'Failed to submit signatures for staff review'
      );
    }
    setIsGeneratingContract(false);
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

  // Modal state uses shared InvoiceModal; no need for local extract/HTML here


  // Use shared enrichment util


  // Use shared renderInvoiceHtml

  const openPrintableInvoice = (loan) => {
    try {
      const html = renderInvoiceHtml(loan);
      const w = window.open('', '_blank');
      if (!w) { alert('Popup blocked. Please allow popups for this site to print or download invoices.'); return; }
      w.document.open();
      w.document.write(html);
      w.document.close();
      w.focus();
      // Give the new window some time to load images
      setTimeout(() => { w.print(); }, 500);
    } catch (err) {
      console.error('Failed to open printable invoice:', err);
      alert('Failed to open printable invoice');
    }
  };

  const downloadInvoiceHtml = async (loan) => {
    try {
      const enriched = await enrichInvoiceLoan(loan);
      const html = renderInvoiceHtml(enriched);
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice_loan_${enriched.id}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download invoice HTML:', err);
      alert('Failed to download invoice HTML');
    }
  };
  
  const downloadInvoicePdf = async (loan) => {
    try {
      // Create a temporary container for the invoice
      const container = document.createElement('div');
      const enriched = await enrichInvoiceLoan(loan);
      container.innerHTML = renderInvoiceHtml(enriched);
      container.style.visibility = 'hidden';
      document.body.appendChild(container);
      
      const element = container.querySelector('.invoice-box');
      
      // Configure PDF options
      const pdfOptions = {
        margin: [10, 10, 10, 10],
        filename: `invoice_loan_${enriched.id}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      
      // Set a loading message
      setActionMessage('Generating PDF...');
      setActionType('info');
      
      // Generate PDF
      html2pdf().from(element).set(pdfOptions).save()
        .then(() => {
          // Clean up
          document.body.removeChild(container);
          setActionMessage('PDF generated successfully!');
          setActionType('success');
          
          // Clear message after 3 seconds
          setTimeout(() => {
            if (setActionMessage) setActionMessage('');
          }, 3000);
        })
        .catch(err => {
          document.body.removeChild(container);
          console.error('Failed to generate PDF:', err);
          setActionMessage('Failed to generate PDF. Please try again.');
          setActionType('error');
        });
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      alert('Failed to generate PDF. Please try again.');
    }
  };

  // Open invoice modal but ensure client contact/address are populated by fetching client profile if needed
  const openInvoiceModal = async (loan) => {
    try {
      const enriched = await enrichInvoiceLoan(loan);
      setInvoiceLoan(enriched);
      setShowInvoiceModal(true);
    } catch (err) {
      console.error('Error opening invoice modal', err);
      setInvoiceLoan(loan);
      setShowInvoiceModal(true);
    }
  };

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Client Dashboard
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div className="bg-blue-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-blue-700">{totalLoans}</span>
          <span className="text-sm text-gray-600 mb-2">Total Loans Taken</span>
          <Line data={loansChartData} options={chartOptions} height={80} />
        </div>
        <div className="bg-green-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-green-700">N${totalAmount.toFixed(2)}</span>
          <span className="text-sm text-gray-600 mb-2">Total Amount Taken</span>
          <Line data={paidChartData} options={chartOptions} height={80} />
        </div>
        <div className="bg-yellow-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-yellow-700">N${totalOutstanding.toFixed(2)}</span>
          <span className="text-sm text-gray-600 mb-2">Total Outstanding</span>
          <Line data={outstandingChartData} options={chartOptions} height={80} />
        </div>
        <div className="bg-red-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-red-700">{loans.filter(l => l.status === 'Rejected').length}</span>
          <span className="text-sm text-gray-600 mb-2">Rejected Loans</span>
          <Line data={rejectedChartData} options={chartOptions} height={80} />
        </div>
      </div>

      {/* Alerts strip (overdue/due soon) */}
      <DueAlertsStrip loans={loans} onViewInvoice={openInvoiceModal} />

      {/* Next Payment + Application Stepper row (above search/pagination) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <NextPaymentCard
          loans={loans}
          onViewInvoice={openInvoiceModal}
          onDownloadPdf={downloadInvoicePdf}
          onDownloadHtml={downloadInvoiceHtml}
        />
        <ApplicationStepper loans={loans} onContinue={openContractModal} />
      </div>


      {/* Filter/Sort controls */}
      <div className="mb-3 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
        <LoansStatusDropdown value={filterStatus} onChange={setFilterStatus} />
        <LoansSortControl value={sortBy} onChange={setSortBy} />
      </div>

      {/* Search (left), CSV, and Pagination (right) */}
      <div className="mb-4 flex flex-col sm:flex-row justify-between items-center gap-4">
        <SearchBox
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Search loans..."
          debounceMs={400}
          storageKey="dash.search"
          className="w-full sm:max-w-xs"
        />

        <div className="flex items-center gap-2">
          <CSVExportButton data={sortedLoans} fileName="my_loans.csv" />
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

  <div className="hidden md:block overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loan ID</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Principal</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Total</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Rate</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Duration</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Monthly Payment</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Due Date</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Outstanding</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reason</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell">Type</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {paginatedLoans.length === 0 && (
              <tr>
                <td colSpan={12} className="px-3 py-4 text-center text-gray-500">No results found.</td>
              </tr>
            )}
            {paginatedLoans.map((loan, idx) => (
              <tr
                key={loan.id}
                className={`transition-colors duration-150 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-50`}
              >
                <td className="px-3 py-2 whitespace-nowrap">
                  <div className="flex items-center">
                    {loan.status === 'Pending' && loan.application_type === 'Online' && (
                      <span className="mr-2 h-8 w-1 bg-yellow-500 rounded-full"></span>
                    )}
                    <span className="text-sm font-medium text-gray-900">{loan.id}</span>
                  </div>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span className="text-sm text-gray-900">N${parseFloat(loan.principal_amount).toFixed(2)}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                  <span className="text-sm text-gray-900">N${parseFloat(loan.principal_amount_plus_interest).toFixed(2)}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                  <span className="text-sm text-gray-900">{parseFloat(loan.interest_rate).toFixed(2)}%</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                  <span className="text-sm text-gray-900">{loan.duration_months}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                  <span className="text-sm text-gray-900">N${parseFloat(loan.monthly_payment).toFixed(2)}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                  <span className="text-sm text-gray-900">
                    {loan.due_date ? (() => {
                      const date = new Date(loan.due_date);
                      const day = date.getDate().toString().padStart(2, '0');
                      const month = (date.getMonth() + 1).toString().padStart(2, '0');
                      const year = date.getFullYear();
                      return `${day}/${month}/${year}`;
                    })() : '-'}
                  </span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span className="text-sm text-gray-900">{
                    (() => {
                      const td = loan.total_due != null ? parseFloat(loan.total_due) : NaN;
                      const out = loan.outstanding != null ? parseFloat(loan.outstanding) : NaN;
                      const val = (!isNaN(td) && isFinite(td)) ? td : ((!isNaN(out) && isFinite(out)) ? out : 0);
                      return `N$${val.toFixed(2)}`;
                    })()
                  }</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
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
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span className="text-sm text-gray-900">{loan.loan_reason_name || '-'}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap hidden xl:table-cell">
                  <span className="text-sm text-gray-900">{loan.application_type || '-'}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-right">
                  <div className="relative">
                    <Button
                      onClick={e => {
                        e.stopPropagation();
                        handleShowActions(loan.id);
                      }}
                      variant="action"
                    >
                      Actions <span className="ml-1">▼</span>
                    </Button>
                    {showActions[loan.id] && (
                      <div className="absolute right-0 mt-1 bg-white border border-gray-200 shadow-lg rounded-lg z-50 w-40 flex flex-col">
                        {loan.status === 'Awaiting Approval' && (
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              handleShowLoanDetails(loan);
                            }}
                            className="block w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                          >
                            View Details
                          </button>
                        )}
                                {loan.status === 'Pending' && loan.application_type === 'Online' && (
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              openContractModal(loan);
                              handleCloseActions();
                            }}
                            className="block w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 transition-colors"
                          >
                            Sign Contract
                          </button>
                        )}
                                {loan.status === 'Awaiting Client' && loan.application_type === 'Online' && (
                                  <button
                                    onClick={e => {
                                      e.stopPropagation();
                                      openContractModal(loan);
                                      handleCloseActions();
                                    }}
                                    className="block w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 transition-colors"
                                  >
                                    Contract Review
                                  </button>
                                )}
                        {/* Show View Contract for loans that are not in these intermediate/restricted statuses */}
        {!['Pending', 'Awaiting Client', 'Awaiting Staff', 'Awaiting Approval', 'Rejected', 'Cancelled'].includes(loan.status) && (
                          <button
                            onClick={e => {
                              e.stopPropagation();
          openSignedContract(loan);
                              handleCloseActions();
                            }}
                            className="block w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 transition-colors"
                          >
                            View Contract
                          </button>
                        )}
                        {/* View Invoice - only when loan is not in these intermediate statuses */}
                        {!['Awaiting Client', 'Awaiting Staff', 'Awaiting Approval', 'Pending', 'Cancelled'].includes(loan.status) && (
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              openInvoiceModal(loan);
                              handleCloseActions();
                            }}
                            className="block w-full text-left px-3 py-2 text-sm text-green-700 hover:bg-green-50 transition-colors"
                          >
                            View Invoice
                          </button>
                        )}
                        
                        {loan.status === 'Rejected' && (
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              setActionMessage(loan.rejection_reason ? loan.rejection_reason : 'No reason provided');
                              setActionType('error');
                              handleCloseActions();
                            }}
                            className="block w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                          >
                            Reason
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      
      {/* Responsive Loan Cards for Mobile View */}
      <div className="md:hidden mt-4 space-y-4">
        {paginatedLoans.length === 0 ? (
          <div className="bg-white p-4 rounded-lg shadow text-center text-gray-500">
            No loans found
          </div>
        ) : (
          paginatedLoans.map((loan) => (
            <div 
              key={loan.id}
              className={`p-4 rounded-lg shadow ${
                loan.status === 'Pending' && loan.application_type === 'Online'
                  ? 'bg-yellow-50 border-l-4 border-yellow-500'
                  : 'bg-white'
              }`}
            >
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold">Loan #{loan.id}</span>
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
                  <div className="text-gray-500 text-xs uppercase">Principal</div>
                  <div className="font-medium">N${parseFloat(loan.principal_amount).toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-gray-500 text-xs uppercase">Outstanding</div>
                  <div className="font-medium">{
                    (() => {
                      const td = loan.total_due != null ? parseFloat(loan.total_due) : NaN;
                      const out = loan.outstanding != null ? parseFloat(loan.outstanding) : NaN;
                      const val = (!isNaN(td) && isFinite(td)) ? td : ((!isNaN(out) && isFinite(out)) ? out : 0);
                      return `N$${val.toFixed(2)}`;
                    })()
                  }</div>
                </div>
                <div>
                  <div className="text-gray-500 text-xs uppercase">Monthly Payment</div>
                  <div className="font-medium">N${parseFloat(loan.monthly_payment).toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-gray-500 text-xs uppercase">Due Date</div>
                  <div className="font-medium">
                    {loan.due_date ? (() => {
                      const date = new Date(loan.due_date);
                      const day = date.getDate().toString().padStart(2, '0');
                      const month = (date.getMonth() + 1).toString().padStart(2, '0');
                      const year = date.getFullYear();
                      return `${day}/${month}/${year}`;
                    })() : '-'}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-gray-500 text-xs uppercase">Reason</div>
                  <div className="font-medium break-words">{loan.loan_reason_name || '-'}</div>
                </div>
              </div>
              
              <div className="flex flex-wrap gap-2 mt-2">
                {loan.status === 'Awaiting Approval' && (
                  <button
                    onClick={() => handleShowLoanDetails(loan)}
                    className="flex-1 border border-gray-300 text-gray-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-gray-50 transition"
                  >
                    View Details
                  </button>
                )}
                {loan.status === 'Pending' && loan.application_type === 'Online' && (
                  <button
                    onClick={() => openContractModal(loan)}
                    className="flex-1 border border-blue-300 bg-white text-blue-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-50 transition"
                  >
                    Sign Contract
                  </button>
                )}
                {loan.status === 'Awaiting Client' && loan.application_type === 'Online' && (
                  <button
                    onClick={() => openContractModal(loan)}
                    className="flex-1 border border-blue-300 bg-white text-blue-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-50 transition"
                  >
                    Contract Review
                  </button>
                )}
        {!['Pending', 'Awaiting Client', 'Awaiting Staff', 'Awaiting Approval', 'Rejected', 'Cancelled'].includes(loan.status) && (
                  <button
          onClick={() => openSignedContract(loan)}
                    className="flex-1 border border-blue-300 bg-white text-blue-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-50 transition"
                  >
                    View Contract
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Profile + Documents cards (moved below table/cards as requested) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
        <ProfileCompletenessCard />
        <DocumentsHubCard loans={loans} onContinue={openContractModal} />
      </div>

      {/* Loan Details Popout */}
      {showLoanDetails && selectedLoan && (
        <LoanDetailsPopout loan={selectedLoan} onClose={handleCloseLoanDetails} />
      )}

      {showContractModal && selectedLoanForContract && clientProfile && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
            <button
              onClick={() => setShowContractModal(false)}
              className="absolute top-4 right-8 text-gray-600 hover:text-red-600 text-4xl font-bold z-10"
              title="Close"
            >
              &times;
            </button>
            <div className="p-8 max-w-5xl mx-auto">
              <h2 className="text-3xl font-bold mb-8 text-blue-800 flex items-center">
                Review Loan Agreement
              </h2>
                  {/* Client-visible notes and attached documents (rendered above the contract card) */}
                  {showContractModal && selectedLoanForContract && (
                    <ClientDocumentsAndNotes
                      loanId={selectedLoanForContract.id}
                      clientId={clientProfile.personal_info?.id}
                      loanStatus={selectedLoanForContract.status}
                      requiredPhotoFile={requiredPhotoFile}
                      requiredPhotoPreview={requiredPhotoPreview}
                      setRequiredPhotoFile={setRequiredPhotoFile}
                      setRequiredPhotoPreview={setRequiredPhotoPreview}
                    />
                  )}
              {contractMessage && (
                <div className={`mb-8 p-4 rounded-lg border ${contractMessage.includes('Failed') ? 'bg-red-50 text-red-800 border-red-200' : 'bg-green-50 text-green-800 border-green-200'}`}>
                  {contractMessage}
                </div>
              )}
              <ContractPreview
                loanData={selectedLoanForContract}
                clientData={{
                  id: clientProfile.personal_info?.id,
                  first_name: clientProfile.personal_info?.first_name,
                  middle_name: clientProfile.personal_info?.middle_name,
                  last_name: clientProfile.personal_info?.last_name,
                  id_passport_no: clientProfile.personal_info?.id_passport_no,
                  email: clientProfile.personal_info?.email,
                  phone_number: clientProfile.personal_info?.phone_number,
                  postal_address: clientProfile.personal_info?.postal_address,
                  residential_address: clientProfile.personal_info?.residential_address,
                  marital_status: clientProfile.personal_info?.marital_status,
                  occupation: clientProfile.occupation_info?.occupation,
                  employer_name: clientProfile.occupation_info?.employer_name,
                  payslip_number: clientProfile.occupation_info?.payslip_number,
                  employer_address: clientProfile.occupation_info?.employer_address,
                  employer_phone: clientProfile.occupation_info?.employer_phone,
                  bank_name: clientProfile.bank_info?.bank_name,
                  account_number: clientProfile.bank_info?.account_number,
                  branch_code: clientProfile.bank_info?.branch_code,
                  account_type: clientProfile.bank_info?.account_type
                }}
                onEdit={() => setShowContractModal(false)}
                onGenerate={handleGenerateAndUpload}
                loading={isGeneratingContract}
                references={references}
                setReferences={setReferences}
                requiredPhotoFile={requiredPhotoFile}
                requiredPhotoPreview={requiredPhotoPreview}
                setRequiredPhotoFile={setRequiredPhotoFile}
                setRequiredPhotoPreview={setRequiredPhotoPreview}
                readOnly={selectedLoanForContract && selectedLoanForContract.status !== 'Pending'}
                initialValues={selectedLoanForContract?.signatures || {}}
              />
            </div>
          </div>
        </div>
      )}

      {/* Shared Invoice Modal */}
      {showInvoiceModal && invoiceLoan && (
        <InvoiceModal
          visible={showInvoiceModal}
          loan={invoiceLoan}
          onClose={() => { setShowInvoiceModal(false); setInvoiceLoan(null); }}
        />
      )}

      {/* Page-level invoice debug panel (toggle with localStorage.invoice_debug = '1') */}
      {typeof window !== 'undefined' && window.localStorage && window.localStorage.getItem('invoice_debug') === '1' && (
        <div style={{ position: 'fixed', right: 12, bottom: 12, width: 420, maxHeight: '60vh', overflow: 'auto', background: 'white', border: '1px solid #e5e7eb', padding: 12, zIndex: 9999, borderRadius: 8 }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Invoice Debug Panel</div>
          <div style={{ fontSize: 12, color: '#444', marginBottom: 6 }}>invoiceLoan:</div>
          <pre style={{ fontSize: 11, maxHeight: 180, overflow: 'auto', background: '#f9fafb', padding: 8 }}>{JSON.stringify(invoiceLoan, null, 2)}</pre>
          <div style={{ fontSize: 12, color: '#444', marginTop: 8, marginBottom: 6 }}>lastFetchedClient:</div>
          <pre style={{ fontSize: 11, maxHeight: 180, overflow: 'auto', background: '#f9fafb', padding: 8 }}>{JSON.stringify(lastFetchedClient, null, 2)}</pre>
          <div style={{ marginTop: 8, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => { window.localStorage.removeItem('invoice_debug'); window.location.reload(); }} className="px-2 py-1 text-xs border rounded">Disable</button>
          </div>
        </div>
      )}
    </div>
  );
};

// Inline image component to render a document preview securely
const InlineImage = ({ id, alt }) => {
  const [url, setUrl] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    const token = localStorage.getItem('token');
    (async () => {
      try {
        const resp = await fetch(apiUrl(`/api/document/${id}/view`), { headers: { Authorization: `Bearer ${token}` } });
        if (!resp.ok) return;
        const blob = await resp.blob();
        const obj = URL.createObjectURL(blob);
        if (alive) setUrl(obj);
      } catch {}
    })();
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  if (!url) return (
    <div style={{ width: 84, height: 64 }} className="bg-white rounded flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  return <img src={url} alt={alt} style={{ width: 84, height: 64, objectFit: 'cover', borderRadius: 6 }} />;
};

export default ClientDashboard;