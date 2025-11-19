import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { apiUrl } from '../../config/api';
import InfoCard, { InfoItem } from '../UI/InfoCard';
import { DocCardContainer } from '../UI/DocCard';
import StatusBadge from '../UI/StatusBadge';
import { 
  UserIcon, 
  CashIcon, 
  RepaymentIcon, 
  DocumentIcon, 
  WarningIcon,
  InfoIcon,
  CloseIcon
} from '../UI/IconLibrary';
import SignaturePad from '../SignaturePad';

const LoanDetails = ({
  loan = {},
  onClose = () => {},
  canApprove = false,
  canReject = false,
  canRevertToPending = false,
  approveLoan = () => {},
  handleShowRejectionForm = () => {},
  moreDetailsNotes = {},
  setMoreDetailsNotes = () => {},
  showNoteInput = {},
  setShowNoteInput = () => {},
  userRole = '',
  onSavedNote = () => {},
  onApproved = () => {},
}) => {
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [errorDocs, setErrorDocs] = useState(null);
  const [rejectInputOpen, setRejectInputOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [cancellationNotes, setCancellationNotes] = useState([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  // Approval prerequisites (final signatures) state
  const [signatures, setSignatures] = useState(null);
  const [loadingSigs, setLoadingSigs] = useState(false);
  const [sigErrorMsg, setSigErrorMsg] = useState('');
  const [approveError, setApproveError] = useState('');
  // Local capture buffers for final approval stage
  const [lenderSignature, setLenderSignature] = useState(null);
  const [lenderInitials, setLenderInitials] = useState(null);
  const [witness2Signature, setWitness2Signature] = useState(null);
  const [witness2Initials, setWitness2Initials] = useState(null);
  const [lenderLocation, setLenderLocation] = useState('Windhoek');

  useEffect(() => {
    const fetchDocuments = async () => {
      if (!loan?.id) return;
      setLoadingDocs(true);
      setErrorDocs(null);
      try {
        const token = localStorage.getItem('token');
        // Fetch loan documents and client's identification documents in parallel
        const [loanDocsRes, clientDocsRes] = await Promise.all([
          axios.get(apiUrl(`/api/document/loan/${loan.id}`), {
            headers: { Authorization: `Bearer ${token}` }
          }),
          loan?.client_id
            ? axios.get(apiUrl(`/api/document/client/${loan.client_id}`), {
                headers: { Authorization: `Bearer ${token}` }
              })
            : Promise.resolve({ data: [] })
        ]);

        // Handle the loan documents response format correctly
        const loanDocs = loanDocsRes.data?.documents || (Array.isArray(loanDocsRes.data) ? loanDocsRes.data : []);
        const clientDocs = Array.isArray(clientDocsRes.data) ? clientDocsRes.data : [];
        // Filter client documents to only include identification documents
        const clientIdDocs = clientDocs.filter(d => d.document_type === 'Identification');
        
        console.log('Loan docs:', loanDocs);
        console.log('Client ID docs:', clientIdDocs);
        
        setDocuments([...clientIdDocs, ...loanDocs]);
      } catch (err) {
        setErrorDocs('Failed to fetch documents');
      }
      setLoadingDocs(false);
    };
    fetchDocuments();
  }, [loan?.id, loan?.client_id]);

  // Fetch collected signatures to enforce final approval requirements
  useEffect(() => {
    const fetchSigs = async () => {
      if (!loan?.id) return;
      setLoadingSigs(true);
      setSigErrorMsg('');
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl(`/api/loans/${loan.id}/signatures`), {
          headers: { Authorization: `Bearer ${token}` }
        });
        setSignatures(res.data);
        // Initialize local buffers from existing signatures
        const s = res.data || {};
        if (s.lender_signature) setLenderSignature(s.lender_signature);
        if (s.lender_initials) setLenderInitials(s.lender_initials);
        if (s.witness2_signature) setWitness2Signature(s.witness2_signature);
        if (s.witness2_initials) setWitness2Initials(s.witness2_initials);
        try {
          const locs = s.signature_locations && (typeof s.signature_locations === 'string' ? JSON.parse(s.signature_locations) : s.signature_locations);
          if (locs?.lenderLocation) setLenderLocation(locs.lenderLocation);
        } catch {}
      } catch (e) {
        setSigErrorMsg('Failed to load signatures');
        setSignatures(null);
      }
      setLoadingSigs(false);
    };
    // Always try to load, but it's especially needed for Awaiting Approval
    fetchSigs();
  }, [loan?.id]);

  // Compute missing final signatures/initials for approval gate
  const missingFinalSigs = React.useMemo(() => {
    const missing = [];
    const s = signatures || {};
    const effLenderSig = s.lender_signature || lenderSignature;
    const effLenderInit = s.lender_initials || lenderInitials;
    const effW2Sig = s.witness2_signature || witness2Signature;
    const effW2Init = s.witness2_initials || witness2Initials;
    if (!effLenderSig) missing.push('Lender signature');
    if (!effLenderInit) missing.push('Lender initials');
    if (!effW2Sig) missing.push('Witness 2 signature');
    if (!effW2Init) missing.push('Witness 2 initials');
    return missing;
  }, [signatures, lenderSignature, lenderInitials, witness2Signature, witness2Initials]);

  const requiresFinalSigs = loan?.status === 'Awaiting Approval';
  const canApproveNow = !requiresFinalSigs || (missingFinalSigs.length === 0);

  // Fetch cancellation notes when loan is Cancelled
  useEffect(() => {
    const fetchCancellationNotes = async () => {
      if (!loan?.id || loan?.status !== 'Cancelled') {
        setCancellationNotes([]);
        return;
      }
      setLoadingNotes(true);
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl(`/api/loans/${loan.id}/notes?type=Cancellation`), {
          headers: { Authorization: `Bearer ${token}` }
        });
        setCancellationNotes(Array.isArray(res.data) ? res.data : []);
      } catch (e) {
        setCancellationNotes([]);
      }
      setLoadingNotes(false);
    };
    fetchCancellationNotes();
  }, [loan?.id, loan?.status]);

  const downloadDocument = async (docId, fileName) => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(
        apiUrl(`/api/document/download/${docId}`),
        {
          responseType: 'blob',
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName || 'document.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Failed to download document');
    }
  };

  const viewDocument = async (docId) => {
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(apiUrl(`/api/document/${docId}/view`), { headers: { Authorization: `Bearer ${token}` } });
      if (!resp.ok) return alert('Failed to open document');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch {
      alert('Failed to open document');
    }
  };

  const InlineDocImage = ({ id, alt }) => {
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

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white w-full max-h-screen overflow-auto relative rounded-lg shadow-xl mx-4 my-6 md:mx-auto md:my-16 md:w-11/12 lg:w-10/12 xl:w-4/5 max-w-6xl">
        <div className="p-4 md:p-6 lg:p-8">
          <div className="flex justify-between items-center mb-6 pb-3 border-b">
            <h2 className="text-xl md:text-2xl font-semibold text-blue-800 flex items-center">
              <CashIcon />
              <span>Loan Details</span>
            </h2>
            <button
              onClick={onClose}
              className="p-1 rounded-full hover:bg-gray-100 transition-colors"
              title="Close"
            >
              <CloseIcon />
            </button>
          </div>

          {/* Actions:
             - Pending/Awaiting Approval: Approve/Reject/Request more details (existing)
             - Awaiting Staff: Only show "Request more details" so staff can send back to client
           */}
          {['Pending', 'Awaiting Approval'].includes(loan?.status) && (
            <>
              {(canApprove || canReject) ? (
                <div className="mb-6 bg-yellow-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-yellow-100">
                  <div className="flex items-center mb-4 pb-2 border-b border-yellow-100">
                    <InfoIcon className="w-5 h-5 text-yellow-600 mr-2" />
                    <h3 className="text-base font-medium text-yellow-800">Loan Approval Actions</h3>
                  </div>
                  
                  <div className="flex gap-2 flex-wrap">
                    {canApprove && (
                      <button
                        onClick={() => {
                          setApproveError('');
                          if (requiresFinalSigs && !canApproveNow) {
                            setApproveError('Final approval requires: ' + missingFinalSigs.join(', '));
                            return;
                          }
                          // If we're in Awaiting Approval and have local captures, upsert them before approval
                          const doApprove = async () => {
                            try {
                              if (requiresFinalSigs) {
                                const token = localStorage.getItem('token');
                                await axios.post(
                                  apiUrl(`/api/loans/${loan.id}/staff-finalize`),
                                  {
                                    lenderSignature: lenderSignature || signatures?.lender_signature,
                                    witness2Signature: witness2Signature || signatures?.witness2_signature,
                                    initials: {
                                      lenderInitials: lenderInitials || signatures?.lender_initials,
                                      witness2Initials: witness2Initials || signatures?.witness2_initials,
                                    },
                                    signatureLocations: {
                                      ...(signatures?.signature_locations && (typeof signatures.signature_locations === 'string' ? JSON.parse(signatures.signature_locations) : signatures.signature_locations)),
                                      lenderLocation: lenderLocation || 'Windhoek'
                                    }
                                  },
                                  { headers: { Authorization: `Bearer ${token}` } }
                                );
                              }
                              await approveLoan(loan?.id);
                              onClose();
                              try { onApproved(); } catch {}
                            } catch (err) {
                              const msg = err?.response?.data?.error || err?.message || 'Failed to submit final signatures';
                              setApproveError(msg);
                            }
                          };
                          doApprove();
                        }}
                        disabled={!canApproveNow || loadingSigs}
                        title={requiresFinalSigs && !canApproveNow ? `Missing: ${missingFinalSigs.join(', ')}` : ''}
                        className={`px-4 py-1.5 rounded-md text-white text-sm font-medium transition-colors ${(!canApproveNow || loadingSigs) ? 'bg-green-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'}`}
                      >
                        Approve Loan
                      </button>
                    )}
                    {canReject && (
                      <button
                        onClick={() => setRejectInputOpen(true)}
                        className="px-4 py-1.5 bg-red-600 text-white rounded-md hover:bg-red-700 text-sm font-medium transition-colors"
                      >
                        Reject Loan
                      </button>
                    )}
                    <button
                      onClick={() => setShowNoteInput(prev => ({ ...prev, [loan?.id]: true }))}
                      className="px-4 py-1.5 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 text-sm font-medium transition-colors"
                    >
                      Request more details
                    </button>
                  </div>
                  
                  {/* Final approval requirements + capture */}
                  {requiresFinalSigs && (
                    <div className="mt-3">
                      <div className="text-sm mb-3">
                        {loadingSigs ? (
                          <div className="text-gray-600">Checking final signatures…</div>
                        ) : sigErrorMsg ? (
                          <div className="text-red-600">{sigErrorMsg}</div>
                        ) : missingFinalSigs.length > 0 ? (
                          <div className="text-red-700">
                            Final approval requires the following to be captured: {missingFinalSigs.join(', ')}.
                          </div>
                        ) : (
                          <div className="text-green-700">All final signatures and initials are present. You can approve.</div>
                        )}
                        {approveError && (
                          <div className="mt-1 text-red-700">{approveError}</div>
                        )}
                      </div>

                      {/* Capture UI for Lender & Witness 2 */}
                      <div className="bg-white border border-gray-200 rounded p-3">
                        <div className="mb-3 text-sm text-gray-700">Final Signatures (captured at approval)</div>
                        <div className="flex items-center gap-2 text-xs mb-3">
                          <span>Signed at</span>
                          <input
                            type="text"
                            className="border-b border-black px-2 py-0.5 bg-transparent w-40"
                            value={lenderLocation}
                            onChange={(e) => setLenderLocation(e.target.value)}
                            placeholder="City/Town"
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Lender */}
                          <div className="p-3 border border-gray-200 rounded">
                            <div className="text-sm font-medium mb-2">Lender's Signature</div>
                            {lenderSignature ? (
                              <div className="border-2 border-gray-300 rounded bg-white h-24 w-full mb-2 flex items-center justify-center overflow-hidden">
                                <img src={lenderSignature} alt="Lender Signature" className="h-full object-contain" />
                              </div>
                            ) : (
                              <div className="border-2 border-gray-300 rounded bg-white h-24 w-full mb-2 flex items-center justify-center overflow-hidden" id="approve-lender-signature">
                                <SignaturePad onSignatureChange={setLenderSignature} height={96} width={320} backgroundColor="rgba(255,255,255,1)" hideInterface={true} />
                              </div>
                            )}
                            <div className="flex gap-2 mb-2">
                              <button type="button" className="px-3 py-1 bg-blue-600 text-white rounded text-xs" onClick={() => {
                                const c = document.querySelector('#approve-lender-signature canvas');
                                if (c?.toDataURL) setLenderSignature(c.toDataURL('image/png'));
                              }}>Save</button>
                              <button type="button" className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs" onClick={() => {
                                setLenderSignature(null);
                                const c = document.querySelector('#approve-lender-signature canvas');
                                if (c?.getContext) c.getContext('2d').clearRect(0,0,c.width,c.height);
                              }}>Clear</button>
                            </div>
                            <div className="text-xs font-medium mb-1">Lender's Initials</div>
                            {lenderInitials ? (
                              <div className="border-2 border-gray-300 rounded bg-white h-14 w-32 mb-2 flex items-center justify-center overflow-hidden">
                                <img src={lenderInitials} alt="Lender Initials" className="h-full object-contain" />
                              </div>
                            ) : (
                              <div className="border-2 border-gray-300 rounded bg-white h-14 w-32 mb-2 flex items-center justify-center overflow-hidden" id="approve-lender-initials">
                                <SignaturePad onSignatureChange={setLenderInitials} height={56} width={128} backgroundColor="rgba(255,255,255,1)" hideInterface={true} />
                              </div>
                            )}
                            <div className="flex gap-2">
                              <button type="button" className="px-3 py-1 bg-blue-600 text-white rounded text-xs" onClick={() => {
                                const c = document.querySelector('#approve-lender-initials canvas');
                                if (c?.toDataURL) setLenderInitials(c.toDataURL('image/png'));
                              }}>Save</button>
                              <button type="button" className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs" onClick={() => {
                                setLenderInitials(null);
                                const c = document.querySelector('#approve-lender-initials canvas');
                                if (c?.getContext) c.getContext('2d').clearRect(0,0,c.width,c.height);
                              }}>Clear</button>
                            </div>
                          </div>

                          {/* Witness 2 */}
                          <div className="p-3 border border-gray-200 rounded">
                            <div className="text-sm font-medium mb-2">Witness 2 Signature</div>
                            {witness2Signature ? (
                              <div className="border-2 border-gray-300 rounded bg-white h-24 w-full mb-2 flex items-center justify-center overflow-hidden">
                                <img src={witness2Signature} alt="Witness 2 Signature" className="h-full object-contain" />
                              </div>
                            ) : (
                              <div className="border-2 border-gray-300 rounded bg-white h-24 w-full mb-2 flex items-center justify-center overflow-hidden" id="approve-w2-signature">
                                <SignaturePad onSignatureChange={setWitness2Signature} height={96} width={320} backgroundColor="rgba(255,255,255,1)" hideInterface={true} />
                              </div>
                            )}
                            <div className="flex gap-2 mb-2">
                              <button type="button" className="px-3 py-1 bg-blue-600 text-white rounded text-xs" onClick={() => {
                                const c = document.querySelector('#approve-w2-signature canvas');
                                if (c?.toDataURL) setWitness2Signature(c.toDataURL('image/png'));
                              }}>Save</button>
                              <button type="button" className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs" onClick={() => {
                                setWitness2Signature(null);
                                const c = document.querySelector('#approve-w2-signature canvas');
                                if (c?.getContext) c.getContext('2d').clearRect(0,0,c.width,c.height);
                              }}>Clear</button>
                            </div>
                            <div className="text-xs font-medium mb-1">Witness 2 Initials</div>
                            {witness2Initials ? (
                              <div className="border-2 border-gray-300 rounded bg-white h-14 w-32 mb-2 flex items-center justify-center overflow-hidden">
                                <img src={witness2Initials} alt="Witness 2 Initials" className="h-full object-contain" />
                              </div>
                            ) : (
                              <div className="border-2 border-gray-300 rounded bg-white h-14 w-32 mb-2 flex items-center justify-center overflow-hidden" id="approve-w2-initials">
                                <SignaturePad onSignatureChange={setWitness2Initials} height={56} width={128} backgroundColor="rgba(255,255,255,1)" hideInterface={true} />
                              </div>
                            )}
                            <div className="flex gap-2">
                              <button type="button" className="px-3 py-1 bg-blue-600 text-white rounded text-xs" onClick={() => {
                                const c = document.querySelector('#approve-w2-initials canvas');
                                if (c?.toDataURL) setWitness2Initials(c.toDataURL('image/png'));
                              }}>Save</button>
                              <button type="button" className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs" onClick={() => {
                                setWitness2Initials(null);
                                const c = document.querySelector('#approve-w2-initials canvas');
                                if (c?.getContext) c.getContext('2d').clearRect(0,0,c.width,c.height);
                              }}>Clear</button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Inline Note Input */}
                  {showNoteInput?.[loan?.id] && (
                    <div className="mt-4 p-3 bg-white rounded-md">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Enter note for more details:</label>
                      <textarea
                        className="border border-gray-300 p-2 rounded w-full h-20 resize-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                        value={moreDetailsNotes?.[loan?.id] || ''}
                        onChange={e =>
                          setMoreDetailsNotes(prev => ({
                            ...prev,
                            [loan?.id]: e.target.value,
                          }))
                        }
                        placeholder="Enter your note/request for more details..."
                        autoFocus
                      />
                      <div className="flex gap-2 mt-2">
                        <button
                          className="px-3 py-1.5 bg-yellow-600 text-white rounded hover:bg-yellow-700 text-sm font-medium transition-colors"
              onClick={async () => {
                            const note = moreDetailsNotes?.[loan?.id];
                            if (!note || !note.trim()) return;
                            try {
                              const token = localStorage.getItem('token');
                              await axios.put(
                                apiUrl(`/api/loans/${loan?.id}/staff-review`),
                                {
                                  note_text: note.trim(),
                                  note_type: 'Client Message',
                                  is_internal: false,
                                  metadata: { source: 'Request more details' }
                                },
                                { headers: { Authorization: `Bearer ${token}` } }
                              );
                              // Hide input and clear local state for this loan
                              setShowNoteInput(prev => ({ ...prev, [loan?.id]: false }));
                              setMoreDetailsNotes(prev => {
                                const next = { ...prev }; delete next[loan?.id]; return next;
                              });
                // Notify parent and refresh
                if (typeof onSavedNote === 'function') onSavedNote();
                              // Optionally close modal
                              onClose();
                            } catch (e) {
                              alert('Failed to save note');
                            }
                          }}
                          disabled={!moreDetailsNotes?.[loan?.id] || !moreDetailsNotes?.[loan?.id]?.trim()}
                        >
                          Save Note
                        </button>
                        <button
                          className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm font-medium transition-colors"
                          onClick={() => {
                            setShowNoteInput(prev => ({ ...prev, [loan?.id]: false }));
                            setMoreDetailsNotes(prev => {
                              const updated = { ...prev };
                              delete updated[loan?.id];
                              return updated;
                            });
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Reject Input (mandatory) */}
                  {rejectInputOpen && (
                    <div className="mt-4 p-3 bg-white rounded-md">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Rejection Reason (required)</label>
                      <textarea
                        className="border border-gray-300 p-2 rounded w-full h-20 resize-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                        value={rejectReason}
                        onChange={e => { setRejectReason(e.target.value); setRejectError(''); }}
                        placeholder="Enter reason for rejection..."
                        required
                      />
                      {rejectError && (
                        <div className="mt-1 text-sm text-red-600">{rejectError}</div>
                      )}
                      <div className="flex gap-2 mt-2">
                        <button
                          className="px-3 py-1.5 bg-red-600 text-white rounded hover:bg-red-700 text-sm font-medium transition-colors"
                          onClick={async () => {
                            const reason = (rejectReason || '').trim();
                            if (!reason) { setRejectError('Rejection reason is required'); return; }
                            try {
                              const token = localStorage.getItem('token');
                              await axios.put(
                                apiUrl(`/api/loans/${loan?.id}/reject`),
                                { rejection_reason: reason },
                                { headers: { Authorization: `Bearer ${token}` } }
                              );
                              setRejectInputOpen(false);
                              setRejectReason('');
                              setRejectError('');
                              onSavedNote && onSavedNote();
                              onClose();
                            } catch (e) {
                              const msg = e?.response?.data?.error || 'Failed to reject loan';
                              setRejectError(msg);
                            }
                          }}
                        >
                          Confirm Reject
                        </button>
                        <button
                          className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm font-medium transition-colors"
                          onClick={() => { setRejectInputOpen(false); setRejectReason(''); setRejectError(''); }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                // Staff: Only show the note if it exists
                moreDetailsNotes?.[loan?.id] && (
                  <div className="mb-6 bg-yellow-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-yellow-100">
                    <div className="flex items-center mb-3 pb-2 border-b border-yellow-100">
                      <WarningIcon className="w-5 h-5 text-yellow-600 mr-2" />
                      <h3 className="text-base font-medium text-yellow-800">Requested Details Note</h3>
                    </div>
                    <div className="whitespace-pre-line text-gray-700 text-sm">{moreDetailsNotes?.[loan?.id]}</div>
                  </div>
                )
              )}
            </>
          )}

          {/* Awaiting Staff: allow staff to request more details (send back to client) using the same flow */}
          {loan?.status === 'Awaiting Staff' && (
            <div className="mb-6 bg-yellow-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-yellow-100">
              <div className="flex items-center mb-4 pb-2 border-b border-yellow-100">
                <InfoIcon className="w-5 h-5 text-yellow-600 mr-2" />
                <h3 className="text-base font-medium text-yellow-800">Staff Review Actions</h3>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => setShowNoteInput(prev => ({ ...prev, [loan?.id]: true }))}
                  className="px-4 py-1.5 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 text-sm font-medium transition-colors"
                >
                  Request more details
                </button>
              </div>
              {showNoteInput?.[loan?.id] && (
                <div className="mt-4 p-3 bg-white rounded-md">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Enter note for more details:</label>
                  <textarea
                    className="border border-gray-300 p-2 rounded w-full h-20 resize-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                    value={moreDetailsNotes?.[loan?.id] || ''}
                    onChange={e =>
                      setMoreDetailsNotes(prev => ({
                        ...prev,
                        [loan?.id]: e.target.value,
                      }))
                    }
                    placeholder="Enter your note/request for more details..."
                    autoFocus
                  />
                  <div className="flex gap-2 mt-2">
                    <button
                      className="px-3 py-1.5 bg-yellow-600 text-white rounded hover:bg-yellow-700 text-sm font-medium transition-colors"
                      onClick={async () => {
                        const note = moreDetailsNotes?.[loan?.id];
                        if (!note || !note.trim()) return;
                        try {
                          const token = localStorage.getItem('token');
                          await axios.put(
                            apiUrl(`/api/loans/${loan?.id}/staff-review`),
                            {
                              note_text: note.trim(),
                              note_type: 'Client Message',
                              is_internal: false,
                              metadata: { source: 'Request more details' }
                            },
                            { headers: { Authorization: `Bearer ${token}` } }
                          );
                          // Hide input and clear local state for this loan
                          setShowNoteInput(prev => ({ ...prev, [loan?.id]: false }));
                          setMoreDetailsNotes(prev => {
                            const next = { ...prev }; delete next[loan?.id]; return next;
                          });
                          if (typeof onSavedNote === 'function') onSavedNote();
                          onClose();
                        } catch (e) {
                          alert('Failed to save note');
                        }
                      }}
                      disabled={!moreDetailsNotes?.[loan?.id] || !moreDetailsNotes?.[loan?.id]?.trim()}
                    >
                      Save Note
                    </button>
                    <button
                      className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm font-medium transition-colors"
                      onClick={() => {
                        setShowNoteInput(prev => ({ ...prev, [loan?.id]: false }));
                        setMoreDetailsNotes(prev => {
                          const updated = { ...prev };
                          delete updated[loan?.id];
                          return updated;
                        });
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Client Details Section */}
          <div className="bg-blue-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-blue-100">
            <div className="flex items-center mb-4 pb-2 border-b border-blue-100">
              <UserIcon className="w-5 h-5 text-blue-600 mr-2" />
              <h3 className="text-base font-medium text-blue-800">Client Details</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="text-xs text-gray-500 mb-1">Client Name</div>
                <div className="font-medium">{loan?.clientName || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Client ID</div>
                <div className="font-medium">{loan?.client_id || loan?.clientId || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Status</div>
                <StatusBadge status={loan?.status || 'Unknown'} size="small" />
              </div>
            </div>
          </div>

          {/* Loan Details Section */}
          <div className="mt-6 bg-yellow-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-yellow-100">
            <div className="flex items-center mb-4 pb-2 border-b border-yellow-100">
              <CashIcon className="w-5 h-5 text-yellow-600 mr-2" />
              <h3 className="text-base font-medium text-yellow-800">Loan Details</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="text-xs text-gray-500 mb-1">Loan Reason</div>
                <div className="font-medium">{loan?.loan_reason_name || loan?.loan_reason || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Loan ID</div>
                <div className="font-medium">{loan?.id || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Start Date</div>
                <div>{loan?.start_date ? new Date(loan.start_date).toLocaleDateString() : '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Due Date</div>
                <div>{loan?.due_date ? new Date(loan.due_date).toLocaleDateString() : '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Duration (months)</div>
                <div>{loan?.duration_months || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Principal Amount</div>
                <div>{loan?.principal_amount ? `N$${loan.principal_amount}` : '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Principal + Interest</div>
                <div>{loan?.principal_amount_plus_interest ? `N$${loan.principal_amount_plus_interest}` : '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Interest Rate</div>
                <div>{loan?.interest_rate ? `${loan.interest_rate}%` : '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Monthly Payment</div>
                <div>{loan?.monthly_payment ? `N$${loan.monthly_payment}` : '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-1">Penalty Interest</div>
                <div>{loan?.penalty_interest && loan.penalty_interest > 0 ? `N$${parseFloat(loan.penalty_interest).toFixed(2)}` : 'N$0.00'}</div>
              </div>
              <div className="md:col-span-3">
                <div className="text-xs text-gray-500 mb-1">Total Due (After Penalties)</div>
                <div className={loan?.penalty_interest > 0 ? "text-red-600 font-semibold" : ""}>
                  {loan?.total_due !== undefined && loan.total_due !== null ? `N$${parseFloat(loan.total_due).toFixed(2)}` : '-'}
                </div>
              </div>
            </div>
          </div>

          {/* Rejection Reason Section */}
          {loan?.status === 'Rejected' && (
            <div className="mt-6 bg-red-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-red-100">
              <div className="flex items-center mb-3 pb-2 border-b border-red-100">
                <WarningIcon className="w-5 h-5 text-red-600 mr-2" />
                <h3 className="text-base font-medium text-red-800">Rejection Reason</h3>
              </div>
              <div className="text-red-700">
                {loan?.rejection_reason ? loan.rejection_reason : 'No reason provided.'}
              </div>
            </div>
          )}

          {/* Documents Section */}
          <div className="mt-6 bg-white rounded-lg p-5 shadow-sm border border-gray-100">
            <div className="flex items-center mb-4 pb-2 border-b">
              <DocumentIcon className="w-5 h-5 text-blue-600 mr-2" />
              <h3 className="text-base font-medium text-gray-800">Documents</h3>
            </div>
            
            {loadingDocs ? (
              <div className="flex items-center justify-center py-6">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                <span className="ml-2 text-gray-600 text-sm">Loading documents...</span>
              </div>
            ) : errorDocs ? (
              <div className="text-red-500 text-sm py-3">{errorDocs}</div>
            ) : documents.length === 0 ? (
              <div className="text-gray-500 text-sm py-3">No documents found for this loan.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {documents.map(doc => {
                  // Determine document type and appropriate icon
                  const docType = doc.document_type?.toLowerCase();
                  let iconColor = "text-gray-600";
                  
                  if (docType?.includes('identification') || docType?.includes('id')) {
                    iconColor = "text-blue-600";
                  } else if (docType?.includes('bank') || docType?.includes('statement')) {
                    iconColor = "text-green-600";
                  } else if (docType?.includes('payslip') || docType?.includes('pay slip')) {
                    iconColor = "text-yellow-600";
                  } else if (docType?.includes('contract') || docType?.includes('agreement')) {
                    iconColor = "text-red-600";
                  }
                  
                  return (
                    <div key={doc.id} className="bg-gray-50 rounded-lg overflow-hidden border border-gray-200 hover:shadow-md transition-shadow">
                      <div className="p-3 flex items-center gap-3">
                        {/* Thumbnail or icon */}
                        {(() => {
                          const token = localStorage.getItem('token');
                          const isImage = doc.mime_type ? doc.mime_type.startsWith('image/') : /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(doc.file_path || '');
                          if (isImage && token) {
                            return (
                              <InlineDocImage id={doc.id} alt={doc.document_type} />
                            );
                          }
                          return (
                            <div className={`w-20 h-14 flex items-center justify-center bg-white rounded ${iconColor}`}>
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-current" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            </div>
                          );
                        })()}

                        <div className="flex-1">
                          <div className={`text-sm font-medium ${iconColor} mb-1`}>{doc.document_type}</div>
                          <div className="text-xs text-gray-500 truncate">{doc.file_path || "Document"}</div>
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
                          onClick={() => downloadDocument(doc.id, doc.file_path || `${doc.document_type}.pdf`)}
                        >
                          Download
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cancellation Reason Section */}
          {loan?.status === 'Cancelled' && (
            <div className="mt-6 bg-orange-50 bg-opacity-50 rounded-lg p-5 shadow-sm border border-orange-100">
              <div className="flex items-center mb-3 pb-2 border-b border-orange-100">
                <WarningIcon className="w-5 h-5 text-orange-600 mr-2" />
                <h3 className="text-base font-medium text-orange-800">Cancellation Reason</h3>
              </div>
              {loadingNotes ? (
                <div className="text-sm text-gray-600">Loading cancellation note...</div>
              ) : cancellationNotes && cancellationNotes.length > 0 ? (
                <div className="space-y-3">
                  {cancellationNotes.map(n => (
                    <div key={n.id} className="text-orange-700 whitespace-pre-line">
                      {n.note_text || 'No details provided.'}
                      <div className="text-xs text-gray-500 mt-1">{n.created_at ? new Date(n.created_at).toLocaleString() : ''}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-orange-700">No reason provided.</div>
              )}
            </div>
          )}
          <div className="mt-6 bg-white rounded-lg p-5 shadow-sm border border-gray-100">
            <div className="flex items-center mb-4 pb-2 border-b border-gray-100">
              <RepaymentIcon className="w-5 h-5 text-green-600 mr-2" />
              <h3 className="text-base font-medium text-gray-800">Repayments</h3>
            </div>
            
            {loan?.repayments && loan?.repayments.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-gray-100">
                <table className="min-w-full divide-y divide-gray-100">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Method
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    {loan?.repayments?.map((r, idx) => (
                      <tr key={idx} className="hover:bg-gray-50 transition-colors">
                        <td className="px-3 py-2 text-sm text-gray-700">
                          {r?.date ? new Date(r.date).toLocaleDateString() : 
                           r?.payment_date ? new Date(r.payment_date).toLocaleDateString() : '-'}
                        </td>
                        <td className="px-3 py-2 text-sm text-gray-700">
                          {r?.payment_method || '-'}
                        </td>
                        <td className="px-3 py-2 text-sm text-gray-700 text-right">
                          N${r?.amount || r?.amount_paid || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-4 text-sm text-gray-500">No repayments yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoanDetails;