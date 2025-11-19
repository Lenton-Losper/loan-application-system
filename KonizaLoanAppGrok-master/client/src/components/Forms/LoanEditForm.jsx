import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { apiUrl } from '../../config/api';
import InfoCard, { InfoItem } from '../UI/InfoCard';
import StatusBadge from '../UI/StatusBadge';
import {
  UserIcon,
  CashIcon,
  DocumentIcon,
  DownloadIcon
} from '../UI/IconLibrary';

const LoanEditForm = ({ loan, onClose, onSaved, mode }) => {
  const [editForm, setEditForm] = useState({});
  const [editLoanDocuments, setEditLoanDocuments] = useState([]);
  const [editLoading, setEditLoading] = useState(true);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editMessage, setEditMessage] = useState('');
  const [interestRates, setInterestRates] = useState([]);
  const [loanReasons, setLoanReasons] = useState([]);
  const [hasLoanDetailsChanged, setHasLoanDetailsChanged] = useState(false);
  const [calculatedValues, setCalculatedValues] = useState({
    principal_amount_plus_interest: loan?.principal_amount_plus_interest,
    monthly_payment: loan?.monthly_payment,
    start_date: loan?.start_date ? new Date(loan.start_date) : null,
    due_date: loan?.due_date ? new Date(loan.due_date) : null,
    status: loan?.status,
  });

  // Add state for new uploads
  const [newBankStatement, setNewBankStatement] = useState(null);
  const [newPayslip, setNewPayslip] = useState(null);
  // Staff note fields (optional)
  const [noteText, setNoteText] = useState('');
  const [noteType, setNoteType] = useState('Staff Note');
  const [isInternal, setIsInternal] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setEditLoading(true);
      setEditError('');
      try {
        const token = localStorage.getItem('token');
        // Get loan details
          const loanRes = await axios.get(apiUrl(`/api/loans/${loan.id}`), {
          headers: { Authorization: `Bearer ${token}` }
        });
        setEditForm({
          principal_amount: loanRes.data.principal_amount,
          interest_rate: loanRes.data.interest_rate,
          duration_months: loanRes.data.duration_months,
          deduction_day: loanRes.data.deduction_day,
          due_date: loanRes.data.due_date,
          start_date: loanRes.data.start_date,
        });

        // Get loan documents (optional)
        try {
          // server route is mounted at /api/document
          const loanDocsRes = await axios.get(apiUrl(`/api/document/loan/${loan.id}`), {
            headers: { Authorization: `Bearer ${token}` }
          });

          // Normalize loan documents response: server returns { documents: [...] }
          const loanDocsArray = Array.isArray(loanDocsRes.data)
            ? loanDocsRes.data
            : (Array.isArray(loanDocsRes.data?.documents) ? loanDocsRes.data.documents : []);

          // Get client identification docs (optional)
          try {
            const clientDocsRes = await axios.get(apiUrl(`/api/document/client/${loan.client_id}`), {
              headers: { Authorization: `Bearer ${token}` }
            });
            const clientDocsArray = Array.isArray(clientDocsRes.data)
              ? clientDocsRes.data
              : (Array.isArray(clientDocsRes.data?.documents) ? clientDocsRes.data.documents : []);
            const clientIdDocs = (clientDocsArray || []).filter(doc => doc.document_type === 'Identification');
            setEditLoanDocuments([...(loanDocsArray || []), ...clientIdDocs]);
          } catch (clientDocErr) {
            // If client docs fail, still set whatever loan docs we have
            setEditLoanDocuments(loanDocsArray || []);
            console.warn('Failed to fetch client documents for loan edit:', clientDocErr);
          }
        } catch (loanDocsErr) {
          // No documents is not fatal for editing; just log and continue
          setEditLoanDocuments([]);
          console.warn('Failed to fetch loan documents for edit:', loanDocsErr);
        }
      } catch (err) {
        // Only set failure if loan details couldn't be fetched
        setEditError('Failed to load loan.');
        console.error('Error loading loan details in LoanEditForm:', err);
      }
      setEditLoading(false);
    };
    fetchData();
  }, [loan]);

  useEffect(() => {
    const fetchRates = async () => {
      try {
        const token = localStorage.getItem('token');
  const res = await axios.get(apiUrl('/api/interestRates'), {
          headers: { Authorization: `Bearer ${token}` }
        });
        setInterestRates(res.data || []);
      } catch (err) {
        setInterestRates([]);
      }
    };
    fetchRates();
  }, []);

  useEffect(() => {
    const fetchReasons = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl('/api/loan-reasons'), { headers: { Authorization: `Bearer ${token}` } });
        setLoanReasons(Array.isArray(res.data) ? res.data : []);
      } catch (e) {
        setLoanReasons([]);
      }
    };
    fetchReasons();
  }, []);

  // Calculation logic matching LoanForm (start date, due date, interest)
  function calculateLoanValues(principal, rate, months, deductionDay) {
    const p = parseFloat(principal);
    const r = parseFloat(rate);
    const n = parseInt(months, 10);
    const deduction_day = parseInt(deductionDay, 10);

    // Calculate Start Date (next month, deduction day)
    const today = new Date();
    let nextMonth = today.getMonth() + 1;
    let nextYear = today.getFullYear();
    if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    const startDate = (!isNaN(deduction_day))
      ? new Date(nextYear, nextMonth, deduction_day)
      : null;

    // Calculate Due Date
    let dueDate = null;
    if (startDate && !isNaN(n) && n > 0) {
      dueDate = new Date(startDate);
      if (n === 1) {
        dueDate.setTime(startDate.getTime());
      } else {
        dueDate.setMonth(startDate.getMonth() + (n - 1));
        if (dueDate.getDate() !== deduction_day) {
          dueDate.setDate(deduction_day);
        }
      }
    }

    if (isNaN(p) || isNaN(r) || isNaN(n) || p <= 0 || r <= 0 || n <= 0) {
      return {
        principal_amount_plus_interest: 0,
        monthly_payment: 0,
        start_date: startDate,
        due_date: dueDate,
      };
    }

    // LoanForm logic: interest is a one-time percentage of principal
    const total = p + (p * r / 100);
    const monthly = total / n;

    return {
      principal_amount_plus_interest: total,
      monthly_payment: monthly,
      start_date: startDate,
      due_date: dueDate,
    };
  }

  // Track if any loan detail field has changed from the original database values
  useEffect(() => {
    if (!loan) return setHasLoanDetailsChanged(false);
    const changed =
      String(editForm.principal_amount) !== String(loan.principal_amount) ||
      String(editForm.interest_rate) !== String(loan.interest_rate) ||
      String(editForm.duration_months) !== String(loan.duration_months) ||
      String(editForm.deduction_day) !== String(loan.deduction_day);

    setHasLoanDetailsChanged(changed);

    if (changed) {
      setCalculatedValues(
        calculateLoanValues(
          editForm.principal_amount,
          editForm.interest_rate,
          editForm.duration_months,
          editForm.deduction_day
        )
      );
    } else {
      setCalculatedValues({
        principal_amount_plus_interest: loan.principal_amount_plus_interest,
        monthly_payment: loan.monthly_payment,
        start_date: loan.start_date ? new Date(loan.start_date) : null,
        due_date: loan.due_date ? new Date(loan.due_date) : null,
        status: loan.status,
      });
    }
  }, [
    editForm.principal_amount,
    editForm.interest_rate,
    editForm.duration_months,
    editForm.deduction_day,
    loan
  ]);

  const handleEditFormChange = e => {
    setEditForm({ ...editForm, [e.target.name]: e.target.value });
  };

  // Handle file input changes
  const handleBankStatementChange = e => {
    setNewBankStatement(e.target.files[0]);
  };
  const handlePayslipChange = e => {
    setNewPayslip(e.target.files[0]);
  };

  const handleEditFormSubmit = async e => {
    e.preventDefault();
    setEditSaving(true);
    setEditError('');
    setEditMessage('');
    try {
      const token = localStorage.getItem('token');
      // 1. Update loan details — choose endpoint based on mode/status
      const useStaffReview = mode === 'staff-review' || loan.status === 'Awaiting Staff';
      if (useStaffReview) {
        // Require a staff note
        if (!noteText || !noteText.trim()) {
          setEditSaving(false);
          setEditError('Staff note is required.');
          return;
        }
      }
      if (useStaffReview) {
        // Call staff-review endpoint which also accepts a note
        const payload = {
          ...editForm,
          note_text: noteText || undefined,
          note_type: noteType || undefined,
          is_internal: !!isInternal,
        };
        await axios.put(
          apiUrl(`/api/loans/${loan.id}/staff-review`),
          payload,
          { headers: { Authorization: `Bearer ${token}` } }
        );
      } else {
        await axios.put(
          apiUrl(`/api/loans/${loan.id}`),
          editForm,
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }

      // 2. Upload new documents if provided
      // Bank Statement
      if (newBankStatement) {
        const formData = new FormData();
        formData.append('contract', newBankStatement);
        formData.append('loan_id', loan.id);
        formData.append('client_id', loan.client_id);
        formData.append('document_type', 'Bank Statement');
        await axios.post(
          apiUrl('/api/documents/upload'),
          formData,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'multipart/form-data'
            }
          }
        );
      }
      // Payslip
      if (newPayslip) {
        const formData = new FormData();
        formData.append('contract', newPayslip);
        formData.append('loan_id', loan.id);
        formData.append('client_id', loan.client_id);
        formData.append('document_type', 'Payslip');
        await axios.post(
          apiUrl('/api/documents/upload'),
          formData,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'multipart/form-data'
            }
          }
        );
      }

      setEditSaving(false);
      setEditMessage('Loan updated successfully!');
      setTimeout(() => {
        if (onSaved) onSaved();
      }, 1200);
    } catch (err) {
      const apiMsg = err?.response?.data?.error || err?.message || 'Failed to update loan.';
      setEditError(apiMsg);
      setEditSaving(false);
    }
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const token = localStorage.getItem('token');
  const resp = await fetch(apiUrl(`/api/document/download/${doc.id}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!resp.ok) throw new Error('Failed to download');
      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.file_path || `${doc.document_type || 'document'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      // noop for now
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
        <button
          onClick={onClose}
          className="absolute top-4 right-8 text-gray-600 hover:text-red-600 text-4xl font-bold z-10"
          title="Close"
        >
          &times;
        </button>
        <div className="p-8 max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold mb-8 text-blue-800 flex items-center">
            <CashIcon />
            Edit Loan for {loan.clientName}
          </h2>
          {editLoading ? (
            <div className="p-8 text-center">Loading...</div>
          ) : (
            <form onSubmit={handleEditFormSubmit} className="space-y-8">
              {/* Loan Details Section */}
              <InfoCard
                title="Loan Details"
                icon={<UserIcon />}
                bgColor="bg-blue-50"
                textColor="text-blue-700"
              >
                {/* Loan ID and Client ID display */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500">Loan ID</label>
                    <div className="p-2 bg-white rounded border border-gray-200 text-gray-700">{loan.id}</div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500">Client ID</label>
                    <div className="p-2 bg-white rounded border border-gray-200 text-gray-700">{loan.client_id}</div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-semibold mb-2 text-gray-700">Loan Reason</label>
                    <select
                      name="loan_reason_id"
                      value={editForm.loan_reason_id || loan.loan_reason_id || ''}
                      onChange={handleEditFormChange}
                      className="w-full p-3 border border-gray-300 rounded-lg"
                    >
                      <option value="">Select reason</option>
                      {loanReasons.map(r => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2 text-gray-700">Principal Amount *</label>
                    <input
                      type="number"
                      name="principal_amount"
                      value={editForm.principal_amount || ''}
                      onChange={handleEditFormChange}
                      className="w-full p-3 border border-gray-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2 text-gray-700">Interest Rate *</label>
                    <select
                      name="interest_rate"
                      value={
                        editForm.interest_rate !== undefined && editForm.interest_rate !== null
                          ? String(editForm.interest_rate)
                          : (loan && loan.interest_rate !== undefined && loan.interest_rate !== null
                              ? String(loan.interest_rate)
                              : '')
                      }
                      onChange={handleEditFormChange}
                      className="w-full p-3 border border-gray-300 rounded-lg"
                      required
                    >
                      <option value="">Select interest rate</option>
                      {Array.isArray(interestRates) && interestRates.length > 0 ? (
                        interestRates.map(rateObj => (
                          <option key={rateObj.id} value={String(rateObj.rate)}>
                            {rateObj.rate}%
                          </option>
                        ))
                      ) : (
                        <option value="" disabled>
                          No interest rates found
                        </option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2 text-gray-700">Duration (months, max 5) *</label>
                    <select
                      name="duration_months"
                      value={editForm.duration_months || ''}
                      onChange={handleEditFormChange}
                      className="w-full p-3 border border-gray-300 rounded-lg"
                      required
                    >
                      <option value="">Select duration</option>
                      <option value="1">1 Month</option>
                      <option value="2">2 Months</option>
                      <option value="3">3 Months</option>
                      <option value="4">4 Months</option>
                      <option value="5">5 Months</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2 text-gray-700">First Deduction Day (1-31) *</label>
                    <input
                      type="number"
                      name="deduction_day"
                      value={editForm.deduction_day || ''}
                      onChange={handleEditFormChange}
                      className="w-full p-3 border border-gray-300 rounded-lg"
                      min={1}
                      max={31}
                      required
                    />
                  </div>
                </div>
              </InfoCard>

              {/* Documents Section - show for Walk-in loans even during staff-review; otherwise hide for staff-review edits */}
              {(loan?.application_type === 'Walk-in' || !(mode === 'staff-review' || loan.status === 'Awaiting Staff')) && (
              <InfoCard
                title="Attached Documents"
                icon={<DocumentIcon />}
                bgColor="bg-white"
                textColor="text-gray-800">
                {editLoading ? (
                  <div className="flex items-center justify-center py-6">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                    <span className="ml-2 text-gray-600 text-sm">Loading documents...</span>
                  </div>
                ) : editLoanDocuments.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">No documents found</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {editLoanDocuments.map(doc => {
                      const docType = (doc.document_type || '').toLowerCase();
                      let iconColor = 'text-gray-600';
                      if (docType.includes('identification') || docType.includes('id')) iconColor = 'text-blue-600';
                      else if (docType.includes('bank') || docType.includes('statement')) iconColor = 'text-green-600';
                      else if (docType.includes('payslip') || docType.includes('pay slip')) iconColor = 'text-yellow-600';
                      else if (docType.includes('contract') || docType.includes('agreement')) iconColor = 'text-red-600';

                      const token = localStorage.getItem('token');
                      const isImage = doc.mime_type ? doc.mime_type.startsWith('image/') : /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(doc.file_path || '');

                      return (
                        <div key={doc.id || doc.file_path} className="bg-gray-50 rounded-lg overflow-hidden border border-gray-200 hover:shadow-md transition-shadow">
                          <div className="p-3 flex items-center gap-3">
                            {isImage && token ? (
                              <SecureDocThumb id={doc.id} alt={doc.document_type} />
                            ) : (
                              <div className={`w-20 h-14 flex items-center justify-center bg-white rounded ${iconColor}`}>
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-current" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                              </div>
                            )}

                            <div className="flex-1">
                              <div className={`text-sm font-medium ${iconColor} mb-1`}>{doc.document_type}</div>
                              <div className="text-xs text-gray-500 truncate">{doc.file_path || 'Document'}</div>
                            </div>
                          </div>
                          <div className="flex border-t border-gray-200">
                            <button
                              className="flex-1 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 transition flex items-center justify-center"
                              onClick={async () => {
                                const token = localStorage.getItem('token');
                                try {
                                  const resp = await fetch(apiUrl(`/api/document/${doc.id}/view`), { headers: { Authorization: `Bearer ${token}` } });
                                  if (!resp.ok) return alert('Unable to open document');
                                  const blob = await resp.blob();
                                  const url = URL.createObjectURL(blob);
                                  window.open(url, '_blank');
                                } catch {}
                              }}
                            >
                              View
                            </button>
                            <div className="border-r border-gray-200"></div>
                            <button
                              className="flex-1 py-2 text-xs font-medium text-green-600 hover:bg-green-50 transition flex items-center justify-center"
                              onClick={() => handleDownloadDoc(doc)}
                            >
                              Download
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Re-attach Bank Statement and Payslip */}
                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-semibold mb-2 text-gray-700">Re-attach Bank Statement (PDF, max 10MB)</label>
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handleBankStatementChange}
                      className="w-full p-3 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2 text-gray-700">Re-attach Payslip (PDF, max 10MB)</label>
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handlePayslipChange}
                      className="w-full p-3 border border-gray-300 rounded-lg"
                    />
                  </div>
                </div>
              </InfoCard>
              )}

                {/* Staff Note - only visible during staff-review */}
                {(mode === 'staff-review' || loan.status === 'Awaiting Staff') && (
                  <InfoCard
                    title="Staff Note"
                    icon={<DocumentIcon />}
                    bgColor="bg-white"
                    textColor="text-gray-800">
                    <div className="mb-4">
                      <label className="block text-sm font-semibold mb-2 text-gray-700">Note</label>
                      <textarea
                        name="noteText"
                        value={noteText}
                        onChange={e => setNoteText(e.target.value)}
                        rows={4}
                        className="w-full p-3 border border-gray-300 rounded-lg"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                      <div>
                        <label className="block text-sm font-semibold mb-1 text-gray-700">Note Type</label>
                        <select
                          value={noteType}
                          onChange={e => setNoteType(e.target.value)}
                          className="w-full p-3 border border-gray-300 rounded-lg"
                        >
                          <option>Staff Note</option>
                          <option>Client Message</option>
                          <option>Internal</option>
                        </select>
                      </div>
                      <div className="flex items-center">
                        <input type="checkbox" id="isInternal" checked={isInternal} onChange={e => setIsInternal(e.target.checked)} className="mr-2" />
                        <label htmlFor="isInternal" className="text-sm text-gray-700">Internal (not visible to client)</label>
                      </div>
                    </div>
                  </InfoCard>
                )}

              {/* Calculated Values Section */}
              <InfoCard
                title="Calculated Values"
                icon={<CashIcon />}
                bgColor="bg-yellow-50"
                textColor="text-yellow-700">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <InfoItem 
                    label="Total Amount:" 
                    value={
                      calculatedValues && calculatedValues.principal_amount_plus_interest !== undefined
                        ? `N$${parseFloat(calculatedValues.principal_amount_plus_interest).toFixed(2)}`
                        : 'N$0.00'
                    } 
                  />
                  <InfoItem 
                    label="Monthly Amount:" 
                    value={
                      calculatedValues && calculatedValues.monthly_payment !== undefined
                        ? `N$${parseFloat(calculatedValues.monthly_payment).toFixed(2)}`
                        : 'N$0.00'
                    } 
                  />
                  <InfoItem 
                    label="Loan Start:" 
                    value={
                      calculatedValues && calculatedValues.start_date
                        ? new Date(calculatedValues.start_date).toLocaleDateString()
                        : '-'
                    } 
                  />
                  <InfoItem 
                    label="Final Payment:" 
                    value={
                      calculatedValues && calculatedValues.due_date
                        ? new Date(calculatedValues.due_date).toLocaleDateString()
                        : '-'
                    } 
                  />
                  <InfoItem 
                    label="Current Status:" 
                    value={<StatusBadge status={loan.status || 'Unknown'} size="small" />} 
                  />
                </div>
                {hasLoanDetailsChanged && (
                  <div className="mt-2 text-xs text-yellow-700">
                    * Values above are estimates based on your changes and will be saved if you submit.
                  </div>
                )}
              </InfoCard>

              {/* Save/Cancel */}
              <div className="flex justify-end gap-4 pt-6 border-t mt-6">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-3 bg-gray-300 text-gray-800 rounded-lg hover:bg-gray-400 transition duration-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition duration-200 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={editSaving}
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
              {editError && (
                <div className="mt-4 p-3 rounded border bg-red-50 text-red-800 border-red-200">
                  {editError}
                </div>
              )}
              {editMessage && (
                <div className="mt-4 p-3 rounded border bg-blue-50 text-blue-800 border-blue-200">
                  {editMessage}
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoanEditForm;

// Secure document thumbnail image using Authorization header
const SecureDocThumb = ({ id, alt }) => {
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