import React, { useState, useRef, useEffect } from 'react';
import SignaturePad from '../components/SignaturePad'; // Adjust import path as needed
import TermsAndConditions from '../components/TermsAndConditions';
import ClientInformationConsentAgreement from './ClientInformationConsentAgreement';
import DebitOrderConsentAgreement from './DebitOrderConsentAgreement';
import AnnexureA from './AnnexureA';
import CameraCapture from './CameraCapture';
import { apiUrl } from '../config/api';
import PhoneInput from './UI/PhoneInput';
import { getCompanyConfigCached } from '../utils/invoiceUtils';

// Document type icons by file type
const getDocumentIcon = (docType) => {
  const type = docType ? docType.toLowerCase() : '';
  
  // Return different SVG based on document type
  if (type.includes('bank') || type.includes('statement')) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" />
      </svg>
    );
  } else if (type.includes('pay') || type.includes('slip') || type.includes('salary')) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2z" />
      </svg>
    );
  } else if (type.includes('id') || type.includes('passport') || type.includes('identity')) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
      </svg>
    );
  } else if (type.includes('contract') || type.includes('agreement') || type.includes('loan')) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    );
  }
  
  // Default icon for unknown document types
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
};

const ContractPreview = ({ loanData, clientData, onEdit, onGenerate, loading, references, setReferences, initialValues, requiredPhotoFile: propRequiredPhotoFile, requiredPhotoPreview: propRequiredPhotoPreview, setRequiredPhotoFile: propSetRequiredPhotoFile, setRequiredPhotoPreview: propSetRequiredPhotoPreview, readOnly = false }) => {
  // Use local state if references prop is not provided (for staff/admin)
  const [localReferences, setLocalReferences] = useState({
    reference1_name: clientData?.reference1_name || '',
    reference1_tel: clientData?.reference1_tel || '',
    reference2_name: clientData?.reference2_name || '',
    reference2_tel: clientData?.reference2_tel || ''
  });
  
  // State for documents fetched from the API
  const [fetchedDocuments, setFetchedDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [clientNotes, setClientNotes] = useState([]);
  const [signaturesData, setSignaturesData] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [companyConfig, setCompanyConfig] = useState(null);
  // Required photo state for Pending contract preview (local fallback if parent doesn't supply props)
  const [localRequiredPhotoFile, setLocalRequiredPhotoFile] = useState(null);
  const [localRequiredPhotoPreview, setLocalRequiredPhotoPreview] = useState(null);

  // Effective values: prefer props passed from parent (ClientDashboard) so captured image there is used
  const effectiveRequiredPhotoFile = propRequiredPhotoFile !== undefined && propRequiredPhotoFile !== null ? propRequiredPhotoFile : localRequiredPhotoFile;
  const effectiveRequiredPhotoPreview = propRequiredPhotoPreview !== undefined && propRequiredPhotoPreview !== null ? propRequiredPhotoPreview : localRequiredPhotoPreview;
  
  const effectiveReferences = references ?? localReferences;
  const effectiveSetReferences = setReferences ?? setLocalReferences;
  
  // Determine if this is client-side review (references are controlled by parent)
  // This should be strictly based on whether the component is being used by a client or staff/admin
  const isClientReview = Boolean(references && setReferences);
  const isReadOnly = Boolean(readOnly);
  
  // Log client data for debugging
  useEffect(() => {
    console.log('ContractPreview received clientData:', {
      name: `${clientData?.first_name || 'N/A'} ${clientData?.last_name || 'N/A'}`,
      address: clientData?.residential_address || 'N/A', 
      bank: clientData?.bank_name || 'N/A'},
      isClientReview
    );
  }, [clientData, isClientReview]);
  
  // Effect to fetch documents for both client and staff modes
  useEffect(() => {
    // load company configuration for dynamic lender details
    (async () => {
      try { const cfg = await getCompanyConfigCached(); setCompanyConfig(cfg); } catch {}
    })();
    if (loanData?.id) {
      setDocumentsLoading(true);
      
          const fetchDocuments = async () => {
        try {
          const token = localStorage.getItem('token');
          if (!token) {
            console.warn('No auth token found; cannot fetch documents/notes/signatures');
            setFetchedDocuments([]);
            setClientNotes([]);
            setSignaturesData(null);
            setDocumentsLoading(false);
            return;
          }
          // Use the same document endpoint used elsewhere in the app (singular "document")
          const response = await fetch(apiUrl(`/api/document/loan/${loanData.id}`), {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          });
          if (!response.ok) throw new Error('Failed to fetch documents');
          const data = await response.json();
          setFetchedDocuments(data.documents || []);

              // Fetch client-message notes
              try {
                const notesRes = await fetch(apiUrl(`/api/loans/${loanData.id}/notes`), {
                  headers: { 'Authorization': `Bearer ${token}` }
                });
                if (notesRes.ok) {
                  const notesJson = await notesRes.json();
                  // notes endpoint may return an array or { notes: [] }
                  const notesArray = Array.isArray(notesJson) ? notesJson : (Array.isArray(notesJson.notes) ? notesJson.notes : []);
                  setClientNotes(notesArray || []);
                }
              } catch (noteErr) {
                console.warn('Failed to fetch loan notes for client:', noteErr);
              }

              // Fetch signatures to pre-fill references if present
              try {
                const sigRes = await fetch(apiUrl(`/api/loans/${loanData.id}/signatures`), {
                  headers: { 'Authorization': `Bearer ${token}` }
                });
                if (sigRes.ok) {
                  const sigJson = await sigRes.json();
                  if (sigJson) {
                    setSignaturesData(sigJson);
                    // Parse references_json safely
                    try {
                      const refs = sigJson.references_json ? (typeof sigJson.references_json === 'string' ? JSON.parse(sigJson.references_json) : sigJson.references_json) : null;
                      if (refs) {
                        // If parent provided controlled references prop exists, populate it only if fields are empty
                        const parentHasRefs = Boolean(references);
                        if (parentHasRefs && typeof effectiveSetReferences === 'function') {
                          const allEmpty = !Object.values(references).some(v => v && String(v).trim() !== '');
                          if (allEmpty) {
                            effectiveSetReferences(prev => ({ ...prev, reference1_name: refs.reference1_name || prev.reference1_name, reference1_tel: refs.reference1_tel || prev.reference1_tel, reference2_name: refs.reference2_name || prev.reference2_name, reference2_tel: refs.reference2_tel || prev.reference2_tel }));
                          }
                        } else if (!references) {
                          setLocalReferences(prev => ({ ...prev, reference1_name: refs.reference1_name || prev.reference1_name, reference1_tel: refs.reference1_tel || prev.reference1_tel, reference2_name: refs.reference2_name || prev.reference2_name, reference2_tel: refs.reference2_tel || prev.reference2_tel }));
                        }
                      }
                    } catch (parseErr) {
                      console.warn('Failed to parse signatures.references_json', parseErr);
                    }
                  }
                }
              } catch (sigErr) {
                console.warn('Failed to fetch loan signatures for prefill:', sigErr);
              }
        } catch (error) {
          console.error('Error fetching documents:', error);
          setFetchedDocuments([]);
        } finally {
          setDocumentsLoading(false);
        }
      };
      
      fetchDocuments();
    }
  }, [loanData?.id]);

  // Upload handler for client to re-upload documents during Contract Review
  const handleUpload = async (file, docType) => {
    if (!loanData?.id) return;
    setUploadingDoc(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('contract', file);
      formData.append('loan_id', loanData.id);
      formData.append('client_id', clientData.id);
      formData.append('document_type', docType);

  const res = await fetch(apiUrl('/api/document/upload'), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });
      if (!res.ok) throw new Error('Upload failed');
      // Refresh documents
  const refreshed = await fetch(apiUrl(`/api/document/loan/${loanData.id}`), { headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` } });
      if (refreshed.ok) {
        const d = await refreshed.json();
        setFetchedDocuments(d.documents || []);
      }
    } catch (err) {
      console.error('Error uploading document:', err);
    } finally {
      setUploadingDoc(false);
    }
  };
  
  // Add state for signatures
  const [signature, setSignature] = useState(initialValues?.signature || null);
  // Lender signature (shown for Walk-in preview only)
  const [lenderSignature, setLenderSignature] = useState(initialValues?.lenderSignature || null);
  const [witness1Signature, setWitness1Signature] = useState(initialValues?.witness1Signature || null);
  const [witness2Signature, setWitness2Signature] = useState(null);

  // Add state for initials
  const [borrowerInitials, setBorrowerInitials] = useState(initialValues?.initials?.borrowerInitials || null);
  const [lenderInitials, setLenderInitials] = useState(initialValues?.initials?.lenderInitials || null);
  const [witness1Initials, setWitness1Initials] = useState(initialValues?.initials?.witness1Initials || null);
  const [witness2Initials, setWitness2Initials] = useState(null);
  
  // Show lender capture during staff review for Online loans (Awaiting Staff) and for Walk-in flows
  const isOnlineAwaitingStaff = loanData?.application_type === 'Online' && loanData?.status === 'Awaiting Staff';
  const showLenderBlock = loanData?.application_type === 'Walk-in' || isOnlineAwaitingStaff;

  // Resubmit mode: client reviewing an Online loan with a staff note while in Awaiting Client
  const hasNote = Array.isArray(clientNotes) && clientNotes.length > 0;
  const canResubmit = Boolean(isClientReview && loanData?.application_type === 'Online' && loanData?.status === 'Awaiting Client' && hasNote);
  
  // Add state for tracking scroll to bottom of terms
  const [termsScrolledToBottom, setTermsScrolledToBottom] = useState(readOnly ? true : false);
  const termsContainerRef = useRef(null);

  // Add state for error message
  const [errorMessage, setErrorMessage] = useState('');

  // Add state for signature locations
  const [signatureLocations, setSignatureLocations] = useState(
    initialValues?.signatureLocations || {
      borrowerLocation: 'Windhoek',
      lenderLocation: 'Windhoek'
    }
  );
  
  // Scroll tracking function for the terms container
  const handleTermsScroll = () => {
  if (isReadOnly) return;
  if (termsContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = termsContainerRef.current;
      // Check if user has scrolled to bottom (within 20px of the bottom)
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 20;
      if (isAtBottom && !termsScrolledToBottom) {
        setTermsScrolledToBottom(true);
      }
    }
  };
  
  // Add effect to show message when terms are scrolled to bottom
  useEffect(() => {
  if (!isReadOnly && termsScrolledToBottom && isClientReview) {
      setErrorMessage("Thank you for reading the terms. You can now sign the contract.");
      setTimeout(() => setErrorMessage(""), 3000);
    }
  }, [termsScrolledToBottom, isClientReview]);

  // Handle input changes
  const handleReferenceChange = (e) => {
    const { name, value } = e.target;
    if (typeof effectiveSetReferences === 'function') {
      effectiveSetReferences(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

  // Handle location input changes
  const handleLocationChange = (e) => {
    const { name, value } = e.target;
    setSignatureLocations(prev => ({
      ...prev,
      [name]: value
    }));
  };
  
  // Check for missing client data and show an error if needed
  useEffect(() => {
    if (!clientData || !clientData.first_name) {
      console.error('Missing client data in ContractPreview!');
      setErrorMessage('Client information is missing. Please refresh the page and try again.');
    } else {
      // Clear any previous error message about missing client data
      if (errorMessage === 'Client information is missing. Please refresh the page and try again.') {
        setErrorMessage('');
      }
    }
  }, [clientData]);

  // Validation for reference details and signature
  const validateForm = () => {
    // If client-side: only borrower and witness 1 required
    if (isReadOnly) {
      // In read-only mode, skip all validations and allow viewing only
      setErrorMessage("");
      return true;
    }
    if (isClientReview) {
      // Check if terms have been scrolled through
      if (!termsScrolledToBottom) {
        setErrorMessage("Please scroll through and read the entire loan agreement before signing the contract");
        return false;
      }
      if (!effectiveReferences || !effectiveReferences.reference1_name || !effectiveReferences.reference1_tel || 
          !effectiveReferences.reference2_name || !effectiveReferences.reference2_tel) {
        setErrorMessage("Please fill in all reference details before generating the contract");
        return false;
      }
      if (!signature) {
        setErrorMessage("Please sign as Borrower before generating");
        return false;
      }
      if (!borrowerInitials) {
        setErrorMessage("Please provide Borrower's initials before generating");
        return false;
      }
      if (!witness1Signature) {
        setErrorMessage("Please sign as Witness 1 before generating");
        return false;
      }
      if (!witness1Initials) {
        setErrorMessage("Please provide Witness 1's initials before generating");
        return false;
      }
      // If loan is Pending, require client photo to be captured here (mandatory)
      // Accept either a File (effectiveRequiredPhotoFile) or a preview data URL (effectiveRequiredPhotoPreview)
      if (loanData?.status === 'Pending' && !(effectiveRequiredPhotoFile || effectiveRequiredPhotoPreview)) {
        setErrorMessage('Client photo is required before signing the contract');
        return false;
      }
      // Lender and Witness 2 signature/initials are optional for client-side
      setErrorMessage('');
      return true;
    } else {
  // Staff/admin workflow:
  // Only require Borrower + Witness 1 here. Lender + Witness 2 are captured later in Awaiting Approval modal.

      if (!signature) {
        setErrorMessage("Please sign as Borrower before generating");
        return false;
      }
      if (!borrowerInitials) {
        setErrorMessage("Please provide Borrower's initials before generating");
        return false;
      }
      if (!witness1Signature) {
        setErrorMessage("Please sign as Witness 1 before generating");
        return false;
      }
      if (!witness1Initials) {
        setErrorMessage("Please provide Witness 1's initials before generating");
        return false;
      }

      // No validation for lender/witness2 at this stage
      setErrorMessage('');
      return true;
    }
  };

  // Modified onGenerate to include references, signature, and initials
  const handleGenerate = () => {
    // Log client data before validation
    console.log('Client data before validation:', clientData);
    
    if (!validateForm()) {
      return;
    }
    
    // Check if client data exists
    if (!clientData || !clientData.first_name) {
      setErrorMessage("Client data is missing. Please refresh the page and try again.");
      return;
    }
    
    // Create updated client data with references, signature, and initials
    const updatedClientData = {
      ...clientData,
      // Use effectiveReferences so staff/walk-in flow includes locally entered refs
      ...effectiveReferences,
      signature,
      // Include lender for Walk-in or Online (Awaiting Staff); witness 2 excluded at this stage
      ...(showLenderBlock ? { lenderSignature } : {}),
      witness1Signature,
      initials: {
        borrowerInitials,
        witness1Initials,
        ...(showLenderBlock ? { lenderInitials } : {})
      },
      signatureLocations
    };
    // include captured client photo file and/or preview when present (use effective value to respect parent capture)
    if (effectiveRequiredPhotoFile) {
      updatedClientData.clientPhotoFile = effectiveRequiredPhotoFile;
    }
    if (effectiveRequiredPhotoPreview) {
      updatedClientData.clientPhotoPreview = effectiveRequiredPhotoPreview;
    }
    onGenerate(updatedClientData);
  };

  // Resubmit using previously captured client signatures (for Awaiting Client with a note)
  const handleResubmit = () => {
    try {
      // Prefer references from current state; if empty, fall back to stored references_json
      let refs = effectiveReferences || {};
      const allEmpty = !Object.values(refs || {}).some(v => v && String(v).trim() !== '');
      if (allEmpty && signaturesData?.references_json) {
        try {
          const parsed = typeof signaturesData.references_json === 'string'
            ? JSON.parse(signaturesData.references_json)
            : signaturesData.references_json;
          refs = {
            reference1_name: parsed?.reference1_name || '',
            reference1_tel: parsed?.reference1_tel || '',
            reference2_name: parsed?.reference2_name || '',
            reference2_tel: parsed?.reference2_tel || ''
          };
        } catch {}
      }

      const updatedClientData = {
        ...clientData,
        ...refs,
        signature: signaturesData?.borrower_signature || null,
        witness1Signature: signaturesData?.witness1_signature || null,
        initials: {
          borrowerInitials: signaturesData?.borrower_initials || null,
          witness1Initials: signaturesData?.witness1_initials || null
        },
        signatureLocations: (() => {
          try {
            const locs = signaturesData?.signature_locations;
            return locs ? (typeof locs === 'string' ? JSON.parse(locs) : locs) : signatureLocations;
          } catch { return signatureLocations; }
        })()
      };

      // Basic presence check to avoid submitting empty signatures
      if (!updatedClientData.signature || !updatedClientData.witness1Signature || !updatedClientData.initials?.borrowerInitials || !updatedClientData.initials?.witness1Initials) {
        setErrorMessage('Previously captured signatures are incomplete. Please contact support or re-sign.');
        return;
      }
      onGenerate(updatedClientData);
    } catch (e) {
      setErrorMessage('Could not prepare resubmission payload. Please try again.');
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    // Format as DD/MM/YYYY
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };
  
  const calculateTotalAmount = () => {
    const principal = parseFloat(loanData.principal_amount) || 0;
    const interest = parseFloat(loanData.interest_rate) || 0;
    const total = principal + (principal * interest / 100);
    return total.toFixed(2);
  };

  return (
    <>
  {/* client notes/documents are now rendered in the modal header (ClientDashboard) */}

      <div className="contract-preview bg-white p-2 sm:p-4 md:p-6 border rounded-lg shadow-md">
        {/* Title - Only visible for client review */}
  {isClientReview && !isReadOnly && (
          <div className="text-center mb-4">
            <h1 className="text-xl sm:text-2xl font-bold mb-1 sm:mb-2">LOAN AGREEMENT</h1>
            <p className="text-xs sm:text-sm text-gray-500">Contract Preview - Please review before signing</p>
          </div>
        )}
      
  {/* Loan Documents Section - Only shown for staff/admin in its own section */}
  {/* Only show Documents panel for staff/admin and not for Walk-in applications */}
  {!isClientReview && loanData?.application_type !== 'Walk-in' && (
        <div className="mb-8">
          <h3 className="text-lg font-semibold mb-3 border-b pb-1">Documents</h3>
          
          {documentsLoading ? (
            <div className="py-6 text-center">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="mt-2 text-gray-600">Loading documents...</p>
            </div>
          ) : fetchedDocuments.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {fetchedDocuments.map((doc) => (
                <div key={doc.id} className="bg-white border border-gray-200 rounded-md overflow-hidden">
                  <div className="flex items-center px-4 py-3">
                    <div className="flex-shrink-0">
                      {getDocumentIcon(doc.document_type)}
                    </div>
                    <div className="ml-3 flex-grow">
                      <p className="text-sm font-medium text-gray-800">{doc.document_type}</p>
                      <p className="text-xs text-gray-500 truncate">{doc.file_path?.split('/').pop() || ''}</p>
                    </div>
                  </div>
                  <div className="bg-gray-50 px-4 py-2 flex justify-between border-t">
                    <button
                      onClick={async () => {
                        const token = localStorage.getItem('token');
                        if (!token) return alert('Authentication token not found. Please log in again.');
                        try {
                          const resp = await fetch(apiUrl(`/api/document/${doc.id}/view`), {
                            headers: { Authorization: `Bearer ${token}` }
                          });
                          if (!resp.ok) {
                            const txt = await resp.text();
                            return alert(`Failed to view document: ${resp.status} ${txt}`);
                          }
                          const blob = await resp.blob();
                          const url = URL.createObjectURL(blob);
                          window.open(url, '_blank');
                        } catch (e) {
                          alert('Failed to open document.');
                        }
                      }}
                      className="text-blue-600 hover:text-blue-800 text-xs flex items-center"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                      View
                    </button>
                    <button
                      onClick={async () => {
                        const token = localStorage.getItem('token');
                        if (!token) return alert('Authentication token not found. Please log in again.');
                        try {
                          const resp = await fetch(apiUrl(`/api/document/${doc.id}/download`), {
                            headers: { Authorization: `Bearer ${token}` }
                          });
                          if (!resp.ok) {
                            const txt = await resp.text();
                            return alert(`Failed to download: ${resp.status} ${txt}`);
                          }
                          const blob = await resp.blob();
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = (doc.file_path || 'document').split('/').pop();
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          URL.revokeObjectURL(url);
                        } catch (e) {
                          alert('Failed to download document.');
                        }
                      }}
                      className="text-blue-600 hover:text-blue-800 text-xs flex items-center"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center p-6 bg-white border border-gray-200 rounded-lg">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-gray-400 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-gray-600">No documents have been uploaded for this loan</p>
              <p className="text-sm text-gray-500 mt-1">Loan ID: {loanData?.id}</p>
            </div>
          )}
        </div>

      )}

  {/* client notes/documents are now rendered above the contract card to avoid duplication */}
      
  {/* SECTION 1: Contract Terms - Scrollable for clients or for staff when Walk-in application */}
  {(isClientReview || loanData?.application_type === 'Walk-in') && (
        <div className="mb-8">
          {/* Client message is rendered above the agreement (outside the scrollable terms) */}

          {/* Attached documents removed from inside the contract terms (rendered above) */}

          <h3 className="text-lg font-semibold mb-3 border-b pb-1">Contract Terms</h3>

          {/* Contract terms for clients only */}
          <div
            ref={termsContainerRef}
            onScroll={handleTermsScroll}
            className="border border-gray-300 rounded p-3 max-h-[300px] sm:max-h-[350px] overflow-y-auto"
          >
            <div className="bg-blue-50 text-blue-800 p-2 text-center text-sm border-b border-blue-100 mb-3">
              {isClientReview
                ? 'Please scroll through and read the entire loan agreement before signing'
                : 'Review the full loan agreement before finalizing (Walk-in)'}
            </div>

            {/* Show client information */}
            <div>
              <div className="text-center mb-3 sm:mb-4">
                <p className="text-sm sm:text-base">Date: {formatDate(new Date())}</p>
              </div>

              <div className="mb-4 sm:mb-6">
                <p className="text-center font-medium text-sm sm:text-base mb-2 sm:mb-4">This Loan Agreement ("Agreement") is entered into between:</p>

                {/* Center-aligned layout for lender and borrower */}
                <div className="flex flex-col gap-4 sm:gap-6 my-3 sm:my-4 text-xs sm:text-sm md:text-base">
                  {/* Lender section - centered */}
                  <div className="border-b pb-2 sm:pb-4 text-center">
                    <p className="font-bold mb-1 sm:mb-2">LENDER:</p>
                    <p>{companyConfig?.company_name || 'Lender'}</p>
                    {companyConfig?.address && <p>{companyConfig.address}</p>}
                    {companyConfig?.email && <p>Email: {companyConfig.email}</p>}
                    {companyConfig?.phone_number && <p>Tel: {companyConfig.phone_number}</p>}
                  </div>

                  {/* Borrower section - centered */}
                  <div className="text-center">
                    <p className="font-bold mb-1 sm:mb-2">BORROWER:</p>
                    <p>{clientData.first_name} {clientData.middle_name || ''} {clientData.last_name}</p>
                    <p>ID/Passport No: {clientData.id_passport_no}</p>
                    <p>Address: {clientData.residential_address}</p>
                    <p>Phone: {clientData.phone_number}</p>
                    <p>Email: {clientData.email}</p>
                    <p>Postal Address: {clientData.postal_address}</p>
                  </div>
                </div>
              </div>

              {/* Borrower's Personal Information Section */}
              <div className="contract-sections space-y-2 sm:space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold mb-2 sm:mb-4">BORROWER'S PERSONAL INFORMATION:</h2>
                  {/* Personal Information Section */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 sm:gap-x-8 gap-y-1 sm:gap-y-2 text-xs sm:text-sm">
                    <div className="flex">
                      <p className="font-medium w-32">Postal Address:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.postal_address || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-24">Tel no:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.phone_number || '_______________________'}</p>
                    </div>
                    <div className="col-span-2 flex">
                      <p className="font-medium w-32">Physical Address:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.residential_address || '___________________________________________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">Marital Status:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.marital_status || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">I.D./Passport No:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.id_passport_no || '_______________________'}</p>
                    </div>
                  </div>

                  <div className="border-t-2 border-gray-600 my-4"></div>

                  <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                    <div className="flex">
                      <p className="font-medium w-32">Occupation:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.occupation || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">Employer Tel no:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.employer_phone || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">Employer Name:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.employer_name || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">Employer Address:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.employer_address || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">Payslip No:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.payslip_number || '_______________________'}</p>
                    </div>
                  </div>

                  <div className="border-t-2 border-gray-600 my-4"></div>

                  <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                    <div className="flex">
                      <p className="font-medium w-24">Bank:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.bank_name || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-24">Branch:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.branch_code || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">Bank Account No:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.account_number || '_______________________'}</p>
                    </div>
                    <div className="flex">
                      <p className="font-medium w-32">Type of Account:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.account_type || '_______________________'}</p>
                    </div>
                  </div>

                  <div className="border-t-2 border-gray-600 my-4"></div>
                </div>
              </div>

              {/* Loan Details section */}
              <div className="mt-4 sm:mt-8">
                <h2 className="text-base sm:text-lg font-bold mb-2 sm:mb-4">LOAN DETAILS</h2>

                <div className="border border-gray-800 overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <tbody>
                      <tr>
                        <td className="border border-gray-800 p-2 w-1/4 align-top">
                          <p className="font-bold">LOAN AMOUNT</p>
                          <p className="mt-2">Paid to Borrower</p>
                          <p className="mt-2">N${parseFloat(loanData.principal_amount).toFixed(2)}</p>
                        </td>
                        <td className="border border-gray-800 p-2 w-1/4 align-top">
                          <p className="font-bold">FINANCE CHARGES AT</p>
                          <p className="mt-2 uppercase text-xs">{loanData.interest_rate}% fixed interest rate</p>
                          <p className="mt-2">Interest Amount N${(parseFloat(loanData.principal_amount) * parseFloat(loanData.interest_rate) / 100).toFixed(2)}</p>
                        </td>
                        <td className="border border-gray-800 p-2 w-1/4 align-top">
                          <p className="font-bold">TOTAL REPAYABLE</p>
                          <p className="mt-6">N${calculateTotalAmount()}</p>
                        </td>
                        <td className="border border-gray-800 p-2 w-1/4 align-top">
                          <p className="font-bold">INSTALMENT AMOUNT</p>
                          <p className="mt-2">N${parseFloat(loanData.monthly_payment).toFixed(2)}</p>
                          <p className="mt-3 text-xs">First instalment due date:</p>
                          <p>{formatDate(loanData.start_date)}</p>
                          <p className="mt-2 text-xs">Last instalment due date:</p>
                          <p>{formatDate(loanData.due_date)}</p>
                          <p className="mt-2 text-xs">Number of instalments:</p>
                          <p>{loanData.duration_months}</p>
                          <p className="mt-2 text-xs">Frequency (monthly):</p>
                          <p>Monthly</p>
                        </td>
                      </tr>
                      <tr>
                        <td colSpan="4" className="border border-gray-800 p-2">
                          <p>Penalty interest will be charged at <span className="underline">{'5'}%</span> per month on the outstanding amount.</p>
                          <p className="text-xs italic">(The penalty interest may not exceed 5% per month and may not be charged for a period of more than three (3) months).</p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* PERIOD OF LOAN section - only shown for client review */}
              <div className="mt-4 sm:mt-8 border border-gray-800 p-2 sm:p-4">
                <h2 className="font-bold uppercase text-sm sm:text-base mb-2 sm:mb-4">PERIOD OF LOAN</h2>
                <p className="mb-4">The Borrower shall repay the capital amount including interest (as stated above) on or before <span className="border-b border-black px-4">{formatDate(loanData.due_date)}</span>.</p>
                <TermsAndConditions />
                <br />
                <div className="my-4">
                  <ClientInformationConsentAgreement 
                    companyName={companyConfig?.company_name || 'the Lender'} 
                    companyAddress={companyConfig?.address || 'our business address'} 
                    clientName={[clientData?.first_name, clientData?.middle_name, clientData?.last_name].filter(Boolean).join(' ')}
                  />
                  <DebitOrderConsentAgreement 
                    companyName={companyConfig?.company_name || 'the Lender'}
                    companyAddress={companyConfig?.address || 'our business address'}
                    clientName={[clientData?.first_name, clientData?.middle_name, clientData?.last_name].filter(Boolean).join(' ')}
                    amount={loanData?.monthly_payment ? Number(loanData.monthly_payment).toFixed(2) : '____'}
                    dayOfMonth={(loanData?.start_date ? new Date(loanData.start_date).getDate() : '____').toString()}
                    months={loanData?.duration_months || '____'}
                    startDate={loanData?.start_date ? new Date(loanData.start_date).toLocaleDateString() : '______________________________'}
                    bankName={clientData?.bank_name}
                    branchCode={clientData?.branch_code}
                    accountNumber={clientData?.account_number}
                    accountType={clientData?.account_type}
                  />
                </div>
                <div className="my-6 border-t pt-4 border-gray-300"><AnnexureA /></div>
                <p className="mb-6">I acknowledge that this agreement has been completed in full prior to my signature.</p>
                {!termsScrolledToBottom && isClientReview && !isReadOnly && (
                  <div className="sticky bottom-0 bg-yellow-100 text-yellow-800 p-2 text-center text-sm border-t border-yellow-200">Please scroll to the end to acknowledge you have read the entire loan agreement</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* SECTION 2: References and Signatures */}
  {!isReadOnly && (
  <div className="mt-8">
        <h3 className="text-lg font-semibold mb-3 border-b pb-1">References and Signatures</h3>
        
        {/* References section */}
        <div className="mb-6">
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <h4 className="font-medium mb-3 border-b pb-2">References <span className="text-red-500">*</span></h4>
            <p className="text-xs text-red-500 mb-3">All reference fields are required</p>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium w-6">1.</p>
                  <p className="font-medium">Name: <span className="text-red-500">*</span></p>
                </div>
                <input 
                  type="text"
                  name="reference1_name"
                  value={effectiveReferences.reference1_name}
                  onChange={handleReferenceChange}
                  className={`border ${!effectiveReferences.reference1_name ? 'border-red-400' : 'border-gray-300'} rounded py-2 px-3 w-full bg-gray-50 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500`}
                  placeholder="Enter reference name"
                  required
                />
              </div>
            
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium">Tel No: <span className="text-red-500">*</span></p>
                </div>
                <PhoneInput
                  value={effectiveReferences.reference1_tel || ''}
                  onChange={(combined) => {
                    if (typeof effectiveSetReferences === 'function') {
                      effectiveSetReferences(prev => ({ ...prev, reference1_tel: combined }));
                    }
                  }}
                  required
                />
              </div>
              
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium w-6">2.</p>
                  <p className="font-medium">Name: <span className="text-red-500">*</span></p>
                </div>
                <input 
                  type="text"
                  name="reference2_name"
                  value={effectiveReferences.reference2_name}
                  onChange={handleReferenceChange}
                  className={`border ${!effectiveReferences.reference2_name ? 'border-red-400' : 'border-gray-300'} rounded py-2 px-3 w-full bg-gray-50 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500`}
                  placeholder="Enter reference name"
                  required
                />
              </div>
              
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium">Tel No: <span className="text-red-500">*</span></p>
                </div>
                <PhoneInput
                  value={effectiveReferences.reference2_tel || ''}
                  onChange={(combined) => {
                    if (typeof effectiveSetReferences === 'function') {
                      effectiveSetReferences(prev => ({ ...prev, reference2_tel: combined }));
                    }
                  }}
                  required
                />
              </div>
            </div>
          </div>
        </div>
        
        {/* Signature section */}
        <div className="mt-6 pt-4">
          <h4 className="font-medium mb-4 text-lg">Signatures</h4>
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 mb-4">
            <p className="mb-4 flex items-baseline flex-wrap text-xs sm:text-sm">
              <span className="mr-2 font-medium">Signed at</span> 
              <input 
                type="text"
                name="borrowerLocation"
                value={signatureLocations.borrowerLocation}
                onChange={handleLocationChange}
                className="border-b border-black px-2 py-1 mr-2 min-w-[80px] sm:min-w-[100px] max-w-[150px] text-xs sm:text-sm bg-transparent"
                required
              /> 
              <span className="mr-2">on this</span>
              <span className="border-b border-black px-2 py-1 mx-1 inline-block w-8 sm:w-10 text-center">
                {new Date().getDate()}
              </span>
              <span className="mr-2">day of</span>
              <span className="border-b border-black px-2 py-1 mx-1 inline-block w-24 sm:w-32 text-center">
                {new Date().toLocaleString('default', { month: 'long' })}
              </span>
              <span className="mr-1">20</span>
              <span className="border-b border-black px-2 py-1 inline-block w-8 sm:w-10 text-center">
                {new Date().getFullYear().toString().substr(-2)}
              </span>.
            </p>
            
            <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 mb-6`}>
              <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                {/* Borrower Signature */}
                <div className="flex flex-col items-center">
                  <h5 className="font-medium mb-3 text-center">Borrower's Signature</h5>
                  {signature ? (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden">
                      <img src={signature} alt="Borrower's Signature" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden" id="borrower-signature-pad">
                      <SignaturePad 
                        onSignatureChange={setSignature}
                        height={96}
                        width={320}
                        backgroundColor="rgba(255, 255, 255, 1)"
                        hideInterface={true}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-3 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        const sigCanvas = document.querySelector("#borrower-signature-pad canvas");
                        if (sigCanvas && sigCanvas.toDataURL) {
                          const signatureData = sigCanvas.toDataURL('image/png');
                          setSignature(signatureData);
                        }
                      }}
                      className="px-4 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm transition"
                    >
                      Save Signature
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSignature(null);
                        // Also clear the canvas
                        const sigCanvas = document.querySelector("#borrower-signature-pad canvas");
                        if (sigCanvas && sigCanvas.getContext) {
                          const context = sigCanvas.getContext("2d");
                          context.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
                        }
                      }}
                      className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm transition"
                    >
                      Clear
                    </button>
                  </div>
                  <p className="text-center mb-4 text-sm text-gray-600">(Signature of Borrower)</p>
                  
                  {/* Borrower Initials */}
                  <div className="mt-2 border-t border-gray-200 pt-4 w-full">
                    <div className="flex flex-col items-center">
                      <span className="text-sm font-medium mb-2">Borrower's Initials:</span>
                      {borrowerInitials ? (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden">
                          <img src={borrowerInitials} alt="Borrower Initials" className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden" id="borrower-initials-pad">
                          <SignaturePad 
                            onSignatureChange={setBorrowerInitials}
                            height={56}
                            width={128}
                            backgroundColor="rgba(255, 255, 255, 1)"
                            hideInterface={true}
                          />
                        </div>
                      )}
                      <div className="flex space-x-2 mb-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            const initialsCanvas = document.querySelector("#borrower-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.toDataURL) {
                              const initialsData = initialsCanvas.toDataURL('image/png');
                              setBorrowerInitials(initialsData);
                            }
                          }}
                          className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-xs transition"
                        >
                          Save Initials
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBorrowerInitials(null);
                            // Also clear the canvas
                            const initialsCanvas = document.querySelector("#borrower-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.getContext) {
                              const context = initialsCanvas.getContext("2d");
                              context.clearRect(0, 0, initialsCanvas.width, initialsCanvas.height);
                            }
                          }}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs transition"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Witness 1 Signature & Initials */}
              <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                <div className="flex flex-col items-center">
                  <h5 className="font-medium mb-3 text-center">Witness 1 Signature</h5>
                  {witness1Signature ? (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden">
                      <img src={witness1Signature} alt="Witness 1 Signature" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden" id="witness1-signature-pad">
                      <SignaturePad 
                        onSignatureChange={setWitness1Signature}
                        height={96}
                        width={320}
                        backgroundColor="rgba(255, 255, 255, 1)"
                        hideInterface={true}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-3 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        const sigCanvas = document.querySelector("#witness1-signature-pad canvas");
                        if (sigCanvas && sigCanvas.toDataURL) {
                          const signatureData = sigCanvas.toDataURL('image/png');
                          setWitness1Signature(signatureData);
                        }
                      }}
                      className="px-4 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm transition"
                    >
                      Save Signature
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWitness1Signature(null);
                        // Also clear the canvas
                        const sigCanvas = document.querySelector("#witness1-signature-pad canvas");
                        if (sigCanvas && sigCanvas.getContext) {
                          const context = sigCanvas.getContext("2d");
                          context.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
                        }
                      }}
                      className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm transition"
                    >
                      Clear
                    </button>
                  </div>
                  <p className="text-center mb-4 text-sm text-gray-600">(Witness 1 Signature)</p>
                  
                  {/* Witness 1 Initials */}
                  <div className="mt-2 border-t border-gray-200 pt-4 w-full">
                    <div className="flex flex-col items-center">
                      <span className="text-sm font-medium mb-2">Witness 1 Initials:</span>
                      {witness1Initials ? (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden">
                          <img src={witness1Initials} alt="Witness 1 Initials" className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden" id="witness1-initials-pad">
                          <SignaturePad 
                            onSignatureChange={setWitness1Initials}
                            height={56}
                            width={128}
                            backgroundColor="rgba(255, 255, 255, 1)"
                            hideInterface={true}
                          />
                        </div>
                      )}
                      <div className="flex space-x-2 mb-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            const initialsCanvas = document.querySelector("#witness1-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.toDataURL) {
                              const initialsData = initialsCanvas.toDataURL('image/png');
                              setWitness1Initials(initialsData);
                            }
                          }}
                          className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-xs transition"
                        >
                          Save Initials
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWitness1Initials(null);
                            // Also clear the canvas
                            const initialsCanvas = document.querySelector("#witness1-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.getContext) {
                              const context = initialsCanvas.getContext("2d");
                              context.clearRect(0, 0, initialsCanvas.width, initialsCanvas.height);
                            }
                          }}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs transition"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Lender block (Walk-in or Online Awaiting Staff) */}
              {showLenderBlock && (
              <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                <div className="flex flex-col items-center">
                  <h5 className="font-medium mb-3 text-center">Lender's Signature</h5>
                  <p className="text-xs text-gray-500 mb-2">
                    {loanData?.application_type === 'Walk-in'
                      ? 'For Walk-in applications, lender can sign at this stage.'
                      : 'For Online loans in Awaiting Staff, lender can sign at this stage.'}
                  </p>
                  {lenderSignature ? (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden">
                      <img src={lenderSignature} alt="Lender Signature" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden" id="walkin-lender-signature-pad">
                      <SignaturePad
                        onSignatureChange={setLenderSignature}
                        height={96}
                        width={320}
                        backgroundColor="rgba(255, 255, 255, 1)"
                        hideInterface={true}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-3 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        const sigCanvas = document.querySelector('#walkin-lender-signature-pad canvas');
                        if (sigCanvas && sigCanvas.toDataURL) {
                          const signatureData = sigCanvas.toDataURL('image/png');
                          setLenderSignature(signatureData);
                        }
                      }}
                      className="px-4 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm transition"
                    >
                      Save Signature
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLenderSignature(null);
                        const sigCanvas = document.querySelector('#walkin-lender-signature-pad canvas');
                        if (sigCanvas && sigCanvas.getContext) {
                          const context = sigCanvas.getContext('2d');
                          context.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
                        }
                      }}
                      className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm transition"
                    >
                      Clear
                    </button>
                  </div>
                  <p className="text-center mb-4 text-sm text-gray-600">(Signature of Lender)</p>

                  {/* Lender Initials */}
                  <div className="mt-2 border-t border-gray-200 pt-4 w-full">
                    <div className="flex flex-col items-center">
                      <span className="text-sm font-medium mb-2">Lender's Initials:</span>
                      {lenderInitials ? (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden">
                          <img src={lenderInitials} alt="Lender Initials" className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden" id="walkin-lender-initials-pad">
                          <SignaturePad 
                            onSignatureChange={setLenderInitials}
                            height={56}
                            width={128}
                            backgroundColor="rgba(255, 255, 255, 1)"
                            hideInterface={true}
                          />
                        </div>
                      )}
                      <div className="flex space-x-2 mb-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            const initialsCanvas = document.querySelector('#walkin-lender-initials-pad canvas');
                            if (initialsCanvas && initialsCanvas.toDataURL) {
                              const initialsData = initialsCanvas.toDataURL('image/png');
                              setLenderInitials(initialsData);
                            }
                          }}
                          className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-xs transition"
                        >
                          Save Initials
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLenderInitials(null);
                            const initialsCanvas = document.querySelector('#walkin-lender-initials-pad canvas');
                            if (initialsCanvas && initialsCanvas.getContext) {
                              const context = initialsCanvas.getContext('2d');
                              context.clearRect(0, 0, initialsCanvas.width, initialsCanvas.height);
                            }
                          }}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs transition"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              )}
            </div>
          </div>
        </div>
      </div>
      
  )}

          {/* Previously captured signatures (shown during client review when a staff note exists) */}
          {isReadOnly && canResubmit && signaturesData && (
            <div className="mt-6 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
              <h3 className="text-lg font-semibold mb-3 border-b pb-1">Your previously captured signatures</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Borrower */}
                <div>
                  <div className="text-sm font-medium mb-2">Borrower</div>
                  <div className="mb-3">
                    <div className="text-xs text-gray-600 mb-1">Signature</div>
                    {signaturesData.borrower_signature ? (
                      <div className="border-2 border-gray-300 rounded bg-white h-24 w-72 sm:w-80 flex items-center justify-center overflow-hidden">
                        <img src={signaturesData.borrower_signature} alt="Borrower Signature" className="h-full w-full object-contain" />
                      </div>
                    ) : (<div className="text-xs text-gray-500">Not available</div>)}
                  </div>
                  <div>
                    <div className="text-xs text-gray-600 mb-1">Initials</div>
                    {signaturesData.borrower_initials ? (
                      <div className="border-2 border-gray-300 rounded bg-white h-14 w-32 flex items-center justify-center overflow-hidden">
                        <img src={signaturesData.borrower_initials} alt="Borrower Initials" className="h-full w-full object-contain" />
                      </div>
                    ) : (<div className="text-xs text-gray-500">Not available</div>)}
                  </div>
                </div>
                {/* Witness 1 */}
                <div>
                  <div className="text-sm font-medium mb-2">Witness 1</div>
                  <div className="mb-3">
                    <div className="text-xs text-gray-600 mb-1">Signature</div>
                    {signaturesData.witness1_signature ? (
                      <div className="border-2 border-gray-300 rounded bg-white h-24 w-72 sm:w-80 flex items-center justify-center overflow-hidden">
                        <img src={signaturesData.witness1_signature} alt="Witness 1 Signature" className="h-full w-full object-contain" />
                      </div>
                    ) : (<div className="text-xs text-gray-500">Not available</div>)}
                  </div>
                  <div>
                    <div className="text-xs text-gray-600 mb-1">Initials</div>
                    {signaturesData.witness1_initials ? (
                      <div className="border-2 border-gray-300 rounded bg-white h-14 w-32 flex items-center justify-center overflow-hidden">
                        <img src={signaturesData.witness1_initials} alt="Witness 1 Initials" className="h-full w-full object-contain" />
                      </div>
                    ) : (<div className="text-xs text-gray-500">Not available</div>)}
                  </div>
                </div>
              </div>
            </div>
          )}
      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row justify-end space-y-2 sm:space-y-0 sm:space-x-4 mt-8">
        <button
          type="button"
          onClick={onEdit}
          className="px-5 sm:px-6 py-2.5 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 text-sm sm:text-base font-medium transition shadow-sm"
        >
          {isReadOnly ? 'Close' : 'Edit'}
        </button>
        {!isReadOnly ? (
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || (isClientReview && !termsScrolledToBottom)}
            className={`px-5 sm:px-6 py-2.5 ${
              loading || (isClientReview && !termsScrolledToBottom) ? 'bg-blue-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
            } text-white rounded-md text-sm sm:text-base font-medium transition shadow-sm`}
          >
            {loading ? 'Generating...' : 'Submit Contract'}
          </button>
        ) : (
          canResubmit && (
            <button
              type="button"
              onClick={handleResubmit}
              disabled={loading}
              className={`px-5 sm:px-6 py-2.5 ${loading ? 'bg-blue-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} text-white rounded-md text-sm sm:text-base font-medium transition shadow-sm`}
            >
              {loading ? 'Submitting…' : 'Resubmit for Review'}
            </button>
          )
        )}
  </div>
      
  {/* Help text for disabled button */}
  {(isClientReview && !termsScrolledToBottom && !isReadOnly) && (
        <div className="mt-2 text-xs text-center text-amber-600 bg-amber-50 p-2 rounded-md border border-amber-200">
          Please scroll through the entire loan agreement to enable the submit button
        </div>
      )}

      {/* Display error message if exists */}
      {errorMessage && (
        <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-md border border-red-200">
          {errorMessage}
        </div>
      )}
    </div>
    </>
  );
};

export default ContractPreview;
