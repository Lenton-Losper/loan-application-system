import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import ContractPreview from '../components/ContractPreview';
import Button from '../components/UI/Button';
import KpiCard from '../components/Admin/KpiCard';
import { loansMetrics, toCurrency } from '../utils/adminMetrics';
import { exportToCsv } from '../utils/adminExport';
import { AuthContext } from '../context/AuthContext';

// Component to handle loan contract management
const ManageLoanContracts = () => {
  const { user } = useContext(AuthContext);
  const hasPerm = (p) => Array.isArray(user?.permissions) && user.permissions.includes(p);
  const canManageLoans = hasPerm('ManageLoans') || hasPerm('ManageConfig');
  // Treat a user with SignDocuments and without ManageLoans as a client-only viewer
  const isClient = Array.isArray(user?.permissions) && user.permissions.includes('SignDocuments') && !user.permissions.includes('ManageLoans');
  const [loans, setLoans] = useState([]);
  const [signedLoans, setSignedLoans] = useState([]);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [clientData, setClientData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showContractModal, setShowContractModal] = useState(false);
  const [isGeneratingContract, setIsGeneratingContract] = useState(false);
  const [message, setMessage] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  
  const PAGE_SIZE = 10;

  useEffect(() => {
    fetchLoans();
  }, []);

  const fetchLoans = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
  const response = await axios.get(apiUrl('/api/loans'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      const allLoans = response.data || [];
      setLoans(allLoans);
      // Filter to only loans that have a fully generated/signed contract
      const onlySigned = await filterSignedLoans(allLoans);
      setSignedLoans(onlySigned);
    } catch (err) {
      console.error('Error fetching loans:', err);
      setError('Failed to fetch loans. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  // Helper function to check if contract exists
  const checkContractExists = async (loanId) => {
    try {
      const token = localStorage.getItem('token');
      // Make a HEAD request to check if contract exists
  const response = await axios.head(apiUrl(`/api/contracts/${loanId}/view`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      return response.status === 200;
    } catch (err) {
      return false;
    }
  };

  // Build a signed-only list by checking contract existence for each loan
  const filterSignedLoans = async (list) => {
    if (!Array.isArray(list) || list.length === 0) return [];
    const results = await Promise.all(list.map(async (loan) => {
      const exists = await checkContractExists(loan.id);
      return exists ? loan : null;
    }));
    return results.filter(Boolean);
  };
  
  const handleViewContract = async (loan) => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      
      // First, check if a contract exists for this loan
      const contractExists = await checkContractExists(loan.id);
      
      if (contractExists) {
        // If contract exists, open it directly
  try {
    const resp = await fetch(apiUrl(`/api/contracts/${loan.id}/view`), { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) return alert('Failed to open contract');
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  } catch { alert('Failed to open contract'); }
        setLoading(false);
        return;
      }
      
      // If no contract exists, fetch client data for the contract modal to generate one
  const clientResponse = await axios.get(apiUrl(`/api/clients/${loan.client_id}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setSelectedLoan(loan);
      setClientData(clientResponse.data);
      setShowContractModal(true);
    } catch (err) {
      console.error('Error fetching contract details:', err);
      setError('Failed to load contract preview. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateContract = async (updatedClientData) => {
    setIsGeneratingContract(true);
    setMessage('');
    
    try {
      const token = localStorage.getItem('token');
      
      // Prepare data for contract generation
      const contractData = {
        loanId: selectedLoan.id,
        clientId: selectedLoan.client_id,
        clientData: updatedClientData,
        loanData: selectedLoan
      };
      
      // Call API to generate contract
      const response = await axios.post(
  apiUrl('/api/contracts/generate'),
        contractData,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      setMessage('Contract generated successfully!');
      
      // Optional: Refresh loan data after contract generation
      fetchLoans();
      
      // Close modal after success
      setTimeout(() => {
        setShowContractModal(false);
        setMessage('');
      }, 2000);
      
    } catch (err) {
      console.error('Error generating contract:', err);
      setMessage('Failed to generate contract: ' + (err.response?.data?.message || err.message));
    } finally {
      setIsGeneratingContract(false);
    }
  };

  const handleBackToLoanForm = () => {
    setShowContractModal(false);
  };

  // Filter loans based on search term
  const filteredLoans = signedLoans.filter(loan => {
    const fullName = (loan.clientName && String(loan.clientName).trim())
      || (`${loan.first_name || ''} ${loan.last_name || ''}`.trim())
      || (loan.client_name || '');
    const searchable = [
      loan.id?.toString?.() || '',
      loan.status || '',
      loan.principal_amount?.toString?.() || '',
      loan.start_date || '',
      loan.due_date || '',
      fullName
    ].join(' ').toLowerCase();

    return searchable.includes((searchTerm || '').toLowerCase());
  });

  // Paginate loans
  const totalPages = Math.ceil(filteredLoans.length / PAGE_SIZE);
  const paginatedLoans = filteredLoans.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="max-w-full">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 border-b-2 border-blue-200 pb-1 sm:pb-2">Manage Loan Contracts</h1>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 sm:gap-3 mb-2 mt-2">
        {(() => { const m = loansMetrics(loans); const approved = (m.counts && m.counts['Approved']) || 0; return (
          <>
            <KpiCard label="Approvals Pending" value={m.approvalsPending} color={m.approvalsPending>0?'amber':'green'} />
            <KpiCard label="Overdue Loans" value={m.overdueCount} color={m.overdueCount>0?'red':'green'} />
            <KpiCard label="Approved Loans" value={approved} color="blue" />
            <KpiCard label="Outstanding" value={toCurrency(m.outstandingAmount)} color="gray" />
            <KpiCard label="Today Repayments" value={toCurrency(m.todaysRepayments)} color="green" />
          </>
        ); })()}
      </div>

      {/* Search + Pagination row (search left, pagination right) */}
      <div className="mb-6 flex flex-col sm:flex-row justify-between items-center gap-2">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Search loans..."
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
            className="p-2 border border-gray-300 rounded-lg w-full sm:w-[420px] focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Button 
            variant="primary"
            onClick={fetchLoans}
            className="min-w-[120px]"
          >
            Refresh
          </Button>
        </div>

  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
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
            <span className="px-3 py-1 border border-gray-300 bg-blue-50 rounded text-blue-700 font-semibold">Page {currentPage} of {totalPages || 1}</span>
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
      
      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}
      
  {/* Loans Table */}
      {loading ? (
        <div className="flex items-center justify-center p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700"></div>
          <span className="ml-3 text-lg text-blue-700">Loading loans...</span>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="p-2 rounded-lg bg-white shadow-md hidden md:block">
            <div className="overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
              <div className="p-2 flex justify-end">
                {canManageLoans && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const rows = filteredLoans.map(l => {
                        const base = {
                          ID: l.id,
                          ClientID: l.client_id,
                          Status: l.status,
                          Principal: l.principal_amount,
                          StartDate: l.start_date,
                          DueDate: l.due_date
                        };
                        if (!isClient) {
                          base.ClientName = (l.clientName && String(l.clientName).trim()) || (`${l.first_name || ''} ${l.last_name || ''}`.trim()) || (l.client_name || '');
                        }
                        return base;
                      });
                      exportToCsv('loan_contracts.csv', rows);
                    }}
                  >
                    Export CSV
                  </Button>
                )}
              </div>
                <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loan ID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Client</th>
                  {!isClient && (
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Client Name</th>
                  )}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Start Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Due Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {paginatedLoans.length > 0 ? (
                  paginatedLoans.map((loan, index) => (
                    <tr key={loan.id} className={`hover:bg-gray-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{loan.id}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{loan.client_id}</td>
                      {!isClient && (
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                          {(() => {
                            const name = (loan.clientName && String(loan.clientName).trim())
                              || (`${loan.first_name || ''} ${loan.last_name || ''}`.trim())
                              || (loan.client_name || '');
                            return name || '-';
                          })()}
                        </td>
                      )}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        N${parseFloat(loan.principal_amount).toFixed(2)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full
                          ${loan.status === 'Approved' ? 'bg-green-100 text-green-800' : 
                            loan.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' : 
                            loan.status === 'Outstanding' ? 'bg-red-100 text-red-800' : 
                            loan.status === 'Paid Off' ? 'bg-blue-100 text-blue-800' : 
                            'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {loan.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(loan.start_date).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(loan.due_date).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        {canManageLoans && (
                          <Button 
                            variant="action"
                            onClick={() => handleViewContract(loan)}
                            className="ml-3"
                            title="View or Generate Contract"
                          >
                            View Contract
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="px-6 py-4 text-center text-gray-500">
                      No loans found matching your search criteria
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </div>
          {/* Mobile cards */}
          <div className="md:hidden space-y-3 mt-4">
            {paginatedLoans.length === 0 ? (
              <div className="p-3 text-center text-gray-500 bg-white rounded-lg shadow">No loans found matching your search criteria</div>
            ) : (
              paginatedLoans.map((loan) => (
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
                    <span className="font-bold">Loan #{loan.id}</span>
                    <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                      loan.status === 'Approved' ? 'bg-green-100 text-green-800' :
                      loan.status === 'Rejected' ? 'bg-red-100 text-red-800' :
                      loan.status === 'Outstanding' ? 'bg-yellow-100 text-yellow-800' :
                      loan.status === 'Pending' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {loan.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm mb-3">
                    <div>
                      <div className="text-gray-500 text-xs uppercase">Client</div>
                      <div className="font-medium">{loan.client_name || `Client ID: ${loan.client_id}`}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs uppercase">Amount</div>
                      <div className="font-medium">N${parseFloat(loan.principal_amount).toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs uppercase">Start Date</div>
                      <div className="font-medium">{new Date(loan.start_date).toLocaleDateString()}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs uppercase">Due Date</div>
                      <div className="font-medium">{new Date(loan.due_date).toLocaleDateString()}</div>
                    </div>
                  </div>
                  {canManageLoans && (
                    <div className="flex">
                      <Button
                        variant="primary"
                        size="md"
                        fullWidth
                        onClick={() => handleViewContract(loan)}
                        title="View or Generate Contract"
                      >
                        View Contract
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}
      
      {/* Contract Modal */}
      {showContractModal && selectedLoan && clientData && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
            <Button
              variant="icon"
              onClick={() => {
                setShowContractModal(false);
              }}
              className="absolute top-4 right-8 text-gray-600 hover:text-red-600 text-4xl font-bold z-10"
            >
              &times;
            </Button>
            <div className="p-8 max-w-5xl mx-auto">
              <h2 className="text-3xl font-bold mb-8 text-blue-800 flex items-center">
                <svg className="w-8 h-8 text-blue-600 mr-3 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Review Loan Agreement
              </h2>
              
              {/* Show error/success message */}
              {message && (
                <div className={`mb-8 p-4 rounded-lg border flex items-center justify-between ${
                  message.includes('Failed') || message.includes('Error') || message.includes('error')
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-green-50 text-green-800 border-green-200'
                }`}>
                  <span>{message}</span>
                  <button
                    onClick={() => setMessage('')}
                    className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
                    aria-label="Close"
                    title="Close"
                  >
                    ×
                  </button>
                </div>
              )}
              
              {/* Always show ContractPreview */}
              <ContractPreview
                loanData={{ ...selectedLoan, id: selectedLoan.id }}
                clientData={{
                  id: clientData.personal_info.id,
                  first_name: clientData.personal_info.first_name,
                  middle_name: clientData.personal_info.middle_name,
                  last_name: clientData.personal_info.last_name,
                  id_passport_no: clientData.personal_info.id_passport_no,
                  email: clientData.personal_info.email,
                  phone_number: clientData.personal_info.phone_number,
                  postal_address: clientData.personal_info.postal_address,
                  residential_address: clientData.personal_info.residential_address,
                  marital_status: clientData.personal_info.marital_status,

                  // Occupation details
                  occupation: clientData.occupation_info.occupation,
                  employer_name: clientData.occupation_info.employer_name,
                  payslip_number: clientData.occupation_info.payslip_number,
                  employer_address: clientData.occupation_info.employer_address,
                  employer_phone: clientData.occupation_info.employer_phone,

                  // Bank details
                  bank_name: clientData.bank_info.bank_name,
                  account_number: clientData.bank_info.account_number,
                  branch_code: clientData.bank_info.branch_code,
                  account_type: clientData.bank_info.account_type
                }}
                onEdit={handleBackToLoanForm}
                onGenerate={handleGenerateContract}
                loading={isGeneratingContract}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageLoanContracts;
