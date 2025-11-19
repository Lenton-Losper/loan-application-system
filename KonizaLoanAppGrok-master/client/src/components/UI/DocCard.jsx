import React from 'react';

// Document type icons
const IdDocumentIcon = () => (
  <svg className="w-10 h-10 text-blue-600" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5zm6-10.125a1.875 1.875 0 11-3.75 0 1.875 1.875 0 013.75 0zm1.294 6.336a6.721 6.721 0 01-3.17.789 6.721 6.721 0 01-3.168-.789 3.376 3.376 0 016.338 0z" />
  </svg>
);

const BankStatementIcon = () => (
  <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
  </svg>
);

const PayslipIcon = () => (
  <svg className="w-10 h-10 text-yellow-600" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 01-2.25 2.25M16.5 7.5V18a2.25 2.25 0 002.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 002.25 2.25h13.5M6 7.5h3v3H6v-3z" />
  </svg>
);

const ContractIcon = () => (
  <svg className="w-10 h-10 text-red-600" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m6.75 12l-3-3m0 0l-3 3m3-3v6m-1.5-15H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
  </svg>
);

const DefaultDocumentIcon = () => (
  <svg className="w-10 h-10 text-purple-600" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
  </svg>
);

const ViewIcon = () => (
  <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
);

const DownloadIcon = () => (
  <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

/**
 * DocCard - A reusable component for displaying document cards with consistent styling
 * 
 * @param {Object} props
 * @param {Object} props.document - The document object
 * @param {Function} props.onView - Function to call when the view button is clicked
 * @param {Function} props.onDownload - Function to call when the download button is clicked
 */
const DocCard = ({
  document,
  onView,
  onDownload,
  className = ''
}) => {
  // Get the appropriate icon based on document type
  const getDocumentIcon = () => {
    const docType = document.document_type?.toLowerCase();
    
    if (docType?.includes('identification') || docType?.includes('id')) {
      return <IdDocumentIcon />;
    }
    else if (docType?.includes('bank') || docType?.includes('statement')) {
      return <BankStatementIcon />;
    }
    else if (docType?.includes('payslip') || docType?.includes('pay slip')) {
      return <PayslipIcon />;
    }
    else if (docType?.includes('contract') || docType?.includes('agreement')) {
      return <ContractIcon />;
    }
    return <DefaultDocumentIcon />;
  };

  return (
    <div className={`bg-gray-50 rounded-lg overflow-hidden border border-gray-200 hover:shadow-md transition-shadow ${className}`}>
      <div className="p-3">
        <div className="font-medium text-sm mb-1" title={document.document_type}>
          {document.document_type}
        </div>
        <div className="text-xs text-gray-500 truncate" title={document.file_path}>
          {document.file_path}
        </div>
      </div>
      <div className="flex border-t border-gray-200">
        <button
          className="flex-1 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 transition flex items-center justify-center"
          onClick={() => onView(document.id)}
        >
          <ViewIcon />
          <span className="ml-1">View</span>
        </button>
        <div className="border-r border-gray-200"></div>
        <button
          className="flex-1 py-2 text-xs font-medium text-green-600 hover:bg-green-50 transition flex items-center justify-center"
          onClick={() => onDownload(document.id, document.file_path || `${document.document_type}.pdf`)}
        >
          <DownloadIcon />
          <span className="ml-1">Download</span>
        </button>
      </div>
    </div>
  );
};

/**
 * DocCardContainer - Container component for displaying multiple DocCards
 */
export const DocCardContainer = ({
  title,
  documents = [],
  isLoading = false,
  error = null,
  onView,
  onDownload,
  emptyMessage = "No documents found.",
  icon
}) => {
  return (
    <div className="bg-white rounded-lg p-5 shadow-sm border border-gray-100">
      <div className="flex items-center mb-4 pb-2 border-b border-gray-100">
        {icon}
        <h3 className="text-base font-medium text-gray-800">{title}</h3>
      </div>
      
      {isLoading ? (
        <div className="flex items-center justify-center py-6">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600 text-sm">Loading documents...</span>
        </div>
      ) : error ? (
        <div className="text-red-500 text-sm py-3">
          {error}
        </div>
      ) : documents.length === 0 ? (
        <div className="text-gray-500 text-sm py-3">
          {emptyMessage}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <DocCard 
              key={doc.id} 
              document={doc} 
              onView={onView} 
              onDownload={onDownload} 
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default DocCard;
