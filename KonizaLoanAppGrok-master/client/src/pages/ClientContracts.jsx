import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import { AuthContext } from '../context/AuthContext';
import Button from '../components/UI/Button';

const PAGE_SIZE = 10;

const ClientContracts = () => {
  const { user } = useContext(AuthContext);
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');

  // Row background by status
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
    fetchContracts();
  }, []);

  const fetchContracts = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      // Fetch loans for the client
  const response = await axios.get(apiUrl('/api/loans/my-loans'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      const loansWithContracts = await Promise.all(
        response.data.map(async (loan) => {
          try {
            // For each loan, check if it has a contract
            const contractResponse = await axios.head(
              apiUrl(`/api/contracts/${loan.id}/view`),
              { headers: { Authorization: `Bearer ${token}` } }
            );
            
            // If the contract exists (status 200), return the loan with hasContract=true
            if (contractResponse.status === 200) {
              return { ...loan, hasContract: true };
            }
            return { ...loan, hasContract: false };
          } catch (err) {
            return { ...loan, hasContract: false };
          }
        })
      );
      
      // Filter out loans without contracts
      setContracts(loansWithContracts.filter(loan => loan.hasContract));
      setError(null);
    } catch (err) {
      console.error('Error fetching contracts:', err);
      setError('Failed to fetch contracts. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const viewContract = async (loanId) => {
    const token = localStorage.getItem('token');
    if (!token) return setError('Authentication token not found. Please log in again.');
    try {
      const resp = await fetch(apiUrl(`/api/contracts/${loanId}/view`), { headers: { Authorization: `Bearer ${token}` } });
      if (!resp.ok) {
        const txt = await resp.text();
        return setError(`Failed to open contract: ${resp.status} ${txt}`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (e) {
      setError('Failed to open contract.');
    }
  };

  // Filter contracts based on search term
  const filteredContracts = contracts.filter(contract => {
    const searchable = [
      contract.id?.toString() || '',
      contract.status || '',
      contract.principal_amount?.toString() || '',
      contract.start_date || '',
      contract.due_date || ''
    ].join(' ').toLowerCase();
    
    return searchable.includes(searchTerm.toLowerCase());
  });

  // Pagination
  const totalPages = Math.ceil(filteredContracts.length / PAGE_SIZE);
  const paginatedContracts = filteredContracts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );
  
  // Format date helper
  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString();
  };

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        My Loan Contracts
      </h1>
      
      {/* Search and Pagination */}
      <div className="mb-6 flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="w-full sm:max-w-xs">
          <input
            type="text"
            placeholder="Search contracts..."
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
            Page {currentPage} of {Math.max(totalPages, 1)}
          </span>
          <Button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages || 1))}
            disabled={currentPage === totalPages || totalPages === 0}
            variant="primary"
            size="sm"
            className="rounded-none border-l-0"
            title="Next"
          >
            &#8250;
          </Button>
          <Button
            onClick={() => setCurrentPage(totalPages || 1)}
            disabled={currentPage === totalPages || totalPages === 0}
            variant="primary"
            size="sm"
            className="rounded-r-lg border-l-0"
            title="Last"
          >
            &#187;
          </Button>
        </div>
      </div>
      
      {/* Error message */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}
      
      {/* Loading state */}
      {loading ? (
        <div className="flex items-center justify-center p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700"></div>
          <span className="ml-3 text-lg text-blue-700">Loading contracts...</span>
        </div>
      ) : (
        <>
          {/* Desktop View */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loan ID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Start Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Due Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {paginatedContracts.length > 0 ? (
                  paginatedContracts.map((contract, idx) => (
                    <tr key={contract.id} className={`transition-colors duration-150 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-50`}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{contract.id}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        N${parseFloat(contract.principal_amount).toFixed(2)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full
                          ${contract.status === 'Approved' ? 'bg-green-100 text-green-800' : 
                            contract.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' : 
                            contract.status === 'Outstanding' ? 'bg-red-100 text-red-800' : 
                            contract.status === 'Paid Off' ? 'bg-blue-100 text-blue-800' : 
                            'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {contract.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatDate(contract.start_date)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatDate(contract.due_date)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <Button 
                          variant="action"
                          onClick={() => viewContract(contract.id)}
                          className="ml-3"
                        >
                          View Contract
                        </Button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="px-6 py-4 text-center text-gray-500">
                      No contracts found matching your search criteria
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          {/* Mobile View (uniform left-border style) */}
          <div className="md:hidden space-y-4">
            {paginatedContracts.length > 0 ? (
              paginatedContracts.map((contract) => (
                <div
                  key={contract.id}
                  className={`bg-white rounded-lg shadow-sm p-4 border-l-4 ${
                    contract.status === 'Approved'
                      ? 'border-green-500'
                      : contract.status === 'Rejected'
                      ? 'border-red-500'
                      : contract.status === 'Outstanding'
                      ? 'border-yellow-500'
                      : contract.status === 'Pending'
                      ? 'border-blue-500'
                      : 'border-gray-300'
                  }`}
                >
                  <div className="flex justify-between items-center mb-3">
                    <div className="font-medium">Loan #{contract.id}</div>
                    <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full
                      ${contract.status === 'Approved' ? 'bg-green-100 text-green-800' : 
                        contract.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' : 
                        contract.status === 'Outstanding' ? 'bg-red-100 text-red-800' : 
                        contract.status === 'Paid Off' ? 'bg-blue-100 text-blue-800' : 
                        'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {contract.status}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 text-sm mb-4">
                    <div>
                      <div className="text-xs text-gray-500">Amount:</div>
                      <div>N${parseFloat(contract.principal_amount).toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Start Date:</div>
                      <div>{formatDate(contract.start_date)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Due Date:</div>
                      <div>{formatDate(contract.due_date)}</div>
                    </div>
                  </div>
                  
                  <Button 
                    variant="primary"
                    onClick={() => viewContract(contract.id)}
                    size="sm"
                    className="w-full"
                  >
                    View Contract
                  </Button>
                </div>
              ))
            ) : (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center text-gray-500">
                No contracts found matching your search criteria
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ClientContracts;
