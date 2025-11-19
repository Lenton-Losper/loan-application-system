import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';

// Shows document checklist for the most recent Pending/Awaiting Client online loan.
// Props:
// - loans: array
// - onContinue: fn(loan) to open application modal/flow
const REQUIRED_TYPES = ['Bank Statement', 'Payslip'];

const DocumentsHubCard = ({ loans = [], onContinue, className = '' }) => {
  const [docs, setDocs] = useState([]); // loan documents for latest/active loan
  const [loading, setLoading] = useState(false);
  const [activeLoan, setActiveLoan] = useState(null);
  const [clientDocs, setClientDocs] = useState([]); // client-wide documents (e.g., Identification, Proof Of Residence)
  const [clientLoading, setClientLoading] = useState(false);
  const [clientId, setClientId] = useState(null);

  // Determine latest loan (prefer created_at, fallback to id)
  const latestLoan = useMemo(() => {
    if (!Array.isArray(loans) || loans.length === 0) return null;
    const withDate = loans.filter(l => l.created_at);
    if (withDate.length > 0) {
      return [...withDate].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
    }
    return [...loans].sort((a, b) => (b.id || 0) - (a.id || 0))[0];
  }, [loans]);

  useEffect(() => {
    setActiveLoan(latestLoan || null);
  }, [latestLoan]);

  // Load documents for the latest loan
  useEffect(() => {
    const loadDocs = async () => {
      if (!activeLoan?.id) { setDocs([]); return; }
      setLoading(true);
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl(`/api/document/loan/${activeLoan.id}`), { headers: { Authorization: `Bearer ${token}` } });
        const arr = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.documents) ? res.data.documents : []);
        setDocs(arr);
      } catch (e) {
        setDocs([]);
      } finally {
        setLoading(false);
      }
    };
    loadDocs();
  }, [activeLoan]);

  // Load client profile to get client ID, then fetch client-level documents
  useEffect(() => {
    const loadClientDocs = async () => {
      setClientLoading(true);
      try {
        const token = localStorage.getItem('token');
        if (!token) { setClientDocs([]); return; }
        // Fetch client profile to determine client id
        const profileRes = await axios.get(apiUrl('/api/clients/my-profile'), { headers: { Authorization: `Bearer ${token}` } });
        const id = profileRes?.data?.personal_info?.id || profileRes?.data?.id || null;
        setClientId(id);
        if (!id) { setClientDocs([]); return; }
        // Fetch all client documents
        const cRes = await axios.get(apiUrl(`/api/document/client/${id}`), { headers: { Authorization: `Bearer ${token}` } });
        const list = Array.isArray(cRes.data) ? cRes.data : (Array.isArray(cRes.data?.documents) ? cRes.data.documents : []);
        setClientDocs(list || []);
      } catch (e) {
        setClientDocs([]);
      } finally {
        setClientLoading(false);
      }
    };
    loadClientDocs();
  }, []);

  const refreshClientDocs = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token || !clientId) return;
      const cRes = await axios.get(apiUrl(`/api/document/client/${clientId}`), { headers: { Authorization: `Bearer ${token}` } });
      const list = Array.isArray(cRes.data) ? cRes.data : (Array.isArray(cRes.data?.documents) ? cRes.data.documents : []);
      setClientDocs(list || []);
    } catch {}
  };

  const presentTypes = new Set((docs || []).map(d => (d.document_type || '').toLowerCase()));
  const clientPresentTypes = new Set((clientDocs || []).map(d => (d.document_type || '').toLowerCase()));
  
  // Check for loan-specific documents
  const missing = REQUIRED_TYPES.filter(t => !presentTypes.has(t.toLowerCase()));
  
  // Check for client-level documents (identification and proof of residence)
  const hasIdentification = clientPresentTypes.has('identification');
  const hasProofOfResidence = clientPresentTypes.has('proof of residence') || clientPresentTypes.has('proof of address') || clientPresentTypes.has('por');
  const identificationMissing = !hasIdentification;
  const proofOfResidenceMissing = !hasProofOfResidence;

  const canContinue = activeLoan && activeLoan.application_type === 'Online' && (activeLoan.status === 'Pending' || activeLoan.status === 'Awaiting Client');

  const viewDocument = async (docId) => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const resp = await fetch(apiUrl(`/api/document/${docId}/view`), { headers: { Authorization: `Bearer ${token}` } });
      if (!resp.ok) return;
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch {}
  };

  const uploadClientDocument = async (file, docType) => {
    if (!file || !clientId) return;
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      // API expects field name 'contract' for file payloads throughout the app
      formData.append('contract', file);
      formData.append('client_id', clientId);
      // Normalize UI label to server-accepted document_type (matches DB CHECK constraint)
      const normalizeType = (s) => {
        const t = String(s || '').toLowerCase();
        if (t === 'proof of residence' || t === 'proof of address' || t === 'por') return 'Proof Of Residence';
        if (t === 'identification' || t === 'id' || t.includes('identification')) return 'Identification';
        if (t === 'online client photo' || t === 'photo' || t === 'client photo') return 'Online Client Photo';
        if (t === 'signed contract' || t.includes('contract') || t.includes('agreement')) return 'Signed Contract';
        if (t === 'bank statement' || t.includes('statement')) return 'Bank Statement';
        if (t === 'payslip' || t === 'pay slip') return 'Payslip';
        return s;
      };
      formData.append('document_type', normalizeType(docType));
      const resp = await fetch(apiUrl('/api/document/upload'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      if (!resp.ok) throw new Error('Upload failed');
      await refreshClientDocs();
    } catch (e) {
      alert('Failed to upload document');
    }
  };

  return (
    <div className={`bg-white border border-gray-200 rounded-lg p-4 shadow-sm ${className}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-base font-semibold text-gray-800">Documents Hub</h3>
        {canContinue && (
          <button
            onClick={() => typeof onContinue === 'function' && onContinue(activeLoan)}
            className="text-sm text-blue-600 hover:underline"
          >Open Application</button>
        )}
      </div>
      {/* Loan context and required checklist */}
      {!activeLoan ? (
        <div className="text-sm text-gray-600">No loans available.</div>
      ) : loading ? (
        <div className="h-3 bg-gray-100 rounded animate-pulse" />
      ) : (
        <>
          <div className="text-sm text-gray-700 mb-2">{activeLoan ? `Loan #${activeLoan.id} · ${activeLoan.status}` : 'No recent loans'}</div>
          {/* Checklist for online applications */}
          {activeLoan.application_type === 'Online' && (
            <>
              <ul className="text-sm space-y-1 mb-3">
                {/* Client document requirements */}
                <li className="flex items-center gap-2">
                  <span className={`inline-block w-2.5 h-2.5 rounded-full ${!identificationMissing ? 'bg-green-500' : 'bg-gray-300'}`} />
                  <span className={!identificationMissing ? 'text-gray-800' : 'text-gray-500'}>Identification</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className={`inline-block w-2.5 h-2.5 rounded-full ${!proofOfResidenceMissing ? 'bg-green-500' : 'bg-gray-300'}`} />
                  <span className={!proofOfResidenceMissing ? 'text-gray-800' : 'text-gray-500'}>Proof of Residence</span>
                </li>
                {/* Loan document requirements */}
                {REQUIRED_TYPES.map(t => {
                  const has = !missing.includes(t);
                  return (
                    <li key={t} className="flex items-center gap-2">
                      <span className={`inline-block w-2.5 h-2.5 rounded-full ${has ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className={has ? 'text-gray-800' : 'text-gray-500'}>{t}</span>
                    </li>
                  );
                })}
              </ul>
              {(missing.length > 0 || identificationMissing || proofOfResidenceMissing) && (
                <div className="mt-1 text-xs text-gray-500">
                  Missing: {[
                    ...(identificationMissing ? ['Identification'] : []),
                    ...(proofOfResidenceMissing ? ['Proof of Residence'] : []),
                    ...missing
                  ].join(', ')}
                </div>
              )}
            </>
          )}

          {/* Recent loan documents list (first 5) */}
          <div className="mt-2">
            <div className="text-xs uppercase text-gray-500 mb-1">Loan Documents</div>
            {docs.length === 0 ? (
              <div className="text-sm text-gray-500">No documents found for this loan.</div>
            ) : (
              <ul className="text-sm divide-y divide-gray-100 border border-gray-100 rounded">
                {docs.slice(0, 5).map(d => (
                  <li key={d.id} className="flex items-center justify-between px-2 py-1.5">
                    <div className="truncate pr-3">
                      <span className="text-gray-700">{d.document_type || 'Document'}</span>
                      {(d.file_name || d.file_path) && <span className="text-gray-500 ml-2">· {d.file_name || d.file_path}</span>}
                    </div>
                    <button onClick={() => viewDocument(d.id)} className="text-blue-600 text-xs hover:underline">View</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {/* Client documents (Identification, Proof Of Residence) */}
      <div className="mt-4">
        <div className="text-xs uppercase text-gray-500 mb-1">Client Documents</div>
        {clientLoading ? (
          <div className="h-3 bg-gray-100 rounded animate-pulse" />
        ) : (
          <ul className="text-sm divide-y divide-gray-100 border border-gray-100 rounded">
            {[{ key: 'Identification', label: 'Identification' }, { key: 'Proof of Residence', label: 'Proof of Residence' }].map((item) => {
              const key = item.key.toLowerCase();
              // find matching doc
              const match = (clientDocs || [])
                .filter(cd => {
                  const t = (cd.document_type || '').toLowerCase();
                  if (key === 'identification') return t === 'identification' || t.includes('id');
                  // proof of residence synonyms
                  return t === 'proof of residence' || t === 'proof of address' || t === 'por';
                })
                .sort((a, b) => (new Date(b.created_at || 0)) - (new Date(a.created_at || 0)) || (b.id || 0) - (a.id || 0))[0];
              const present = Boolean(match && match.id);
              const inputId = `upload-${item.key.replace(/\s+/g, '-').toLowerCase()}`;
              return (
                <li key={item.key} className="flex items-center justify-between px-2 py-1.5">
                  <div className="flex items-center gap-2 truncate pr-3">
                    <span className={`inline-block w-2.5 h-2.5 rounded-full ${present ? 'bg-green-500' : 'bg-gray-300'}`} />
                    <span className={present ? 'text-gray-800' : 'text-gray-500'}>{item.label}</span>
                    {present && (match.file_name || match.file_path) && (
                      <span className="text-gray-500 ml-2 truncate">· {match.file_name || match.file_path}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {present && (
                      <button onClick={() => viewDocument(match.id)} className="text-blue-600 text-xs hover:underline">View</button>
                    )}
                    <input
                      id={inputId}
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files && e.target.files[0];
                        if (file) uploadClientDocument(file, item.key);
                        // clear selection to allow re-upload of same filename
                        e.target.value = '';
                      }}
                    />
                    <label htmlFor={inputId} className="text-xs text-gray-700 cursor-pointer hover:underline">
                      {present ? 'Replace' : 'Upload'}
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default DocumentsHubCard;
