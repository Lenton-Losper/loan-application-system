import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import Button from '../components/UI/Button';
import { apiUrl } from '../config/api';
import KpiCard from '../components/Admin/KpiCard';
import { ratesMetrics } from '../utils/adminMetrics';
import { exportToCsv } from '../utils/adminExport';
import { AuthContext } from '../context/AuthContext';

const PAGE_SIZE = 10;

const ManageInterestRates = () => {
  const { user } = useContext(AuthContext);
  const canManageConfig = Array.isArray(user?.permissions) && user.permissions.includes('ManageConfig');
  const [rates, setRates] = useState([]);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedRate, setSelectedRate] = useState(null);
  const [formData, setFormData] = useState({ rate: '', description: '', is_active: true });
  const [message, setMessage] = useState('');
  const [formErrors, setFormErrors] = useState({ rate: '' });
  const [confirmAction, setConfirmAction] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    fetchRates();
  }, []);

  const fetchRates = async () => {
    try {
      const token = localStorage.getItem('token');
  const response = await axios.get(apiUrl('/api/interestrates'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const ratesWithDropdownFlag = response.data.map(rate => ({ ...rate, showActions: false }));
      setRates(ratesWithDropdownFlag);
      setError(null);
    } catch (err) {
      setError(`Error fetching rates: ${err.response?.status === 404 ? 'Interest rates endpoint not found' : err.message}`);
    }
  };

  const validateForm = () => {
    let valid = true;
    const errors = { rate: '' };
    if (!formData.rate || isNaN(formData.rate)) {
      errors.rate = 'Interest rate is required and must be a number';
      valid = false;
    }
    setFormErrors(errors);
    return valid;
  };

  const handleAddRate = async () => {
    if (!validateForm()) return;
    try {
      const token = localStorage.getItem('token');
  await axios.post(apiUrl('/api/interestrates'), formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShowModal(false);
      setFormData({ rate: '', description: '', is_active: true });
      setFormErrors({ rate: '' });
      setMessage('Interest rate added successfully');
      fetchRates();
    } catch (err) {
      const errorResponse = err.response?.data;
      let errorMsg = 'Registration failed';
      if (errorResponse?.error?.includes('duplicate key value violates unique constraint')) {
        errorMsg = 'Interest rate already exists';
      } else if (errorResponse?.error) {
        errorMsg = errorResponse.error;
      } else if (err.response?.status === 404) {
        errorMsg = 'Interest rates endpoint not found';
      }
      setMessage(errorMsg);
    }
  };

  const handleUpdateRate = async () => {
    if (!validateForm()) return;
    try {
      const token = localStorage.getItem('token');
  await axios.put(apiUrl(`/api/interestrates/${selectedRate.id}`), formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShowModal(false);
      setFormData({ rate: '', description: '', is_active: true });
      setFormErrors({ rate: '' });
      setMessage('Interest rate updated successfully');
      fetchRates();
    } catch (err) {
      setMessage(err.response?.data?.error || 'Error updating interest rate');
    }
  };

  // Disable/Enable interest rate
  const handleToggleRate = async (rateId, action) => {
    try {
      const token = localStorage.getItem('token');
  const endpoint = action === 'disable' ? `/api/interestrates/${rateId}/disable` : `/api/interestrates/${rateId}/enable`;
  await axios.put(apiUrl(endpoint), {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMessage(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
      setConfirmAction(null);
      fetchRates();
    } catch (err) {
      setMessage(err.response?.data?.error || `Error ${action} interest rate`);
    }
  };

  const requestRateToggle = (rateId, action, rateValue) => {
    setConfirmAction({ rateId, action, rateValue });
  };

  const openModal = (rate = null) => {
    setSelectedRate(rate);
    setFormData(rate ? { ...rate } : { rate: '', description: '', is_active: true });
    setMessage('');
    setFormErrors({ rate: '' });
    setShowModal(true);
  };

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  useEffect(() => {
    const handleClickOutside = () => {
      setRates(prev => prev.map(rate => ({ ...rate, showActions: false })));
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    setCurrentPage(1); // Reset to first page on search
  }, [searchTerm]);

  const getMessageClass = () => {
    if (message.includes('Error') || message === 'Interest rate already exists' || message === 'Registration failed') {
      return 'bg-red-100 text-red-700';
    } else if (message.includes('successful')) {
      return 'bg-green-100 text-green-700';
    }
    return 'bg-yellow-100 text-yellow-700';
  };

  // Search filter
  const filteredRates = rates.filter(rate =>
    String(rate.rate).toLowerCase().includes(searchTerm.toLowerCase()) ||
    (rate.description || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (rate.is_active ? 'active' : 'inactive').includes(searchTerm.toLowerCase())
  );

  // Pagination logic
  const totalPages = Math.ceil(filteredRates.length / PAGE_SIZE);
  const paginatedRates = filteredRates.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Interest Rate Management Dashboard
      </h1>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-3 mb-2">
        {(() => { const m = ratesMetrics(rates); const sorted=(rates||[]).map(r=>Number(r.rate)).filter(n=>!isNaN(n)).sort((a,b)=>a-b); const mid=sorted.length? (sorted.length%2?sorted[(sorted.length-1)/2]:(sorted[sorted.length/2-1]+sorted[sorted.length/2])/2):0; return (
          <>
            <KpiCard label="Total Rates" value={m.total} color="gray" />
            <KpiCard label="Active Rates" value={m.active} color="green" />
            <KpiCard label="Inactive Rates" value={m.inactive} color={m.inactive>0?'amber':'green'} />
            <KpiCard label="Median Rate (%)" value={mid} color="blue" />
          </>
        ); })()}
      </div>

      {error && <div className="p-2 rounded-lg mb-2 bg-red-100 text-red-700">{error}</div>}
      {message && <div className={`p-2 rounded-lg mb-2 flex items-center justify-between ${getMessageClass()}`}>
        <span>{message}</span>
        <Button
          onClick={() => setMessage('')}
          variant="text"
          size="sm"
          className="ml-4 rounded-full"
          aria-label="Close"
          title="Close"
        >
          &times;
        </Button>
      </div>}

      {confirmAction && (
        <div className="flex items-center justify-between bg-yellow-100 text-yellow-800 p-2 rounded mb-4 shadow">
          <span>
            Are you sure you want to <strong>{confirmAction.action}</strong> the interest rate{' '}
            <strong>{confirmAction.rateValue}%</strong>?
          </span>
          <div className="flex gap-2">
            <Button
              onClick={() => handleToggleRate(confirmAction.rateId, confirmAction.action)}
              variant={confirmAction.action === 'enable' ? 'success' : 'danger'}
              size="sm"
            >
              Confirm
            </Button>
            <Button
              onClick={() => setConfirmAction(null)}
              variant="secondary"
              size="sm"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="mb-2 flex flex-col sm:flex-row justify-between items-center gap-2">
        {/* Search on the left */}
        <input
          type="text"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          placeholder="Search interest rates..."
          className="p-2 border border-gray-300 rounded-lg w-full sm:max-w-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {/* Add button, export and pagination side by side on the right */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {canManageConfig && (
            <Button 
              onClick={() => openModal()} 
              variant="primary"
              size="md"
            >
              Add Interest Rate
            </Button>
          )}
          {canManageConfig && (
            <Button
              onClick={() => exportToCsv('interest_rates.csv', rates.map(r=>({ID:r.id,Rate:r.rate,Description:r.description||'',Active:r.is_active?'Yes':'No'})))}
              variant="secondary"
              size="md"
            >
              Export CSV
            </Button>
          )}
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
      </div>

      {/* Desktop table */}
      <div className="p-2 rounded-lg bg-white shadow-md hidden md:block">
        <table className="w-full text-left divide-y divide-gray-100">
          <thead>
            <tr className="bg-gray-50">
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Rate (%)</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedRates.length === 0 && (
              <tr>
                <td colSpan={4} className="p-2 text-center text-gray-500">No results found.</td>
              </tr>
            )}
            {paginatedRates.map((rate, idx) => (
              <tr
                key={rate.id}
                className={`${
                  idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'
                } hover:bg-gray-50 transition-colors`}
              >
                <td className="px-3 py-2 text-sm text-gray-700">{rate.rate}</td>
                <td className="px-3 py-2 text-sm text-gray-700">{rate.description || 'N/A'}</td>
                <td className="px-3 py-2 text-sm text-gray-700">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${rate.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {rate.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="p-2 relative rounded-r-lg">
                  <div className="relative">
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        setRates(prev =>
                          prev.map(r =>
                            r.id === rate.id
                              ? { ...r, showActions: !r.showActions }
                              : { ...r, showActions: false }
                          )
                        );
                      }}
                      variant="action"
                      size="sm"
                    >
                      Actions ▼
                    </Button>
                    {rate.showActions && canManageConfig && (
                      <div className="absolute right-0 mt-1 bg-white border border-gray-200 shadow-lg rounded-lg z-10 w-40">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openModal(rate);
                            setRates(prev =>
                              prev.map(r => (r.id === rate.id ? { ...r, showActions: false } : r))
                            );
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            requestRateToggle(rate.id, rate.is_active ? 'disable' : 'enable', rate.rate);
                            setRates(prev =>
                              prev.map(r => (r.id === rate.id ? { ...r, showActions: false } : r))
                            );
                          }}
                          className={`w-full text-left px-3 py-2 hover:${rate.is_active ? 'bg-red-50' : 'bg-green-50'} transition-colors ${
                            rate.is_active ? 'text-red-700' : 'text-green-700'
                          }`}
                        >
                          {rate.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {paginatedRates.length === 0 ? (
          <div className="p-3 text-center text-gray-500 bg-white rounded-lg shadow">No results found.</div>
        ) : (
          paginatedRates.map((rate) => (
            <div
              key={rate.id}
              className={`p-4 rounded-lg shadow bg-white border-l-4 ${rate.is_active ? 'border-green-500' : 'border-red-500'}`}
            >
              <div className="flex justify-between items-center mb-2">
                <div className="font-semibold">Rate: {rate.rate}%</div>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${rate.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {rate.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="text-sm text-gray-700 mb-3">{rate.description || 'N/A'}</div>
              {canManageConfig && (
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openModal(rate)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant={rate.is_active ? 'danger' : 'success'}
                    size="sm"
                    onClick={() => requestRateToggle(rate.id, rate.is_active ? 'disable' : 'enable', rate.rate)}
                  >
                    {rate.is_active ? 'Disable' : 'Enable'}
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6">
            <h3 className="text-xl font-bold mb-4 text-blue-800">
              {selectedRate ? 'Edit Interest Rate' : 'Add Interest Rate'}
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                selectedRate ? handleUpdateRate() : handleAddRate();
              }}
            >
              <div className="mb-4">
                <label className="block font-semibold mb-1">Interest Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.rate}
                  onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
                  required
                />
                {formErrors.rate && <p className="text-red-600 text-sm mt-1">{formErrors.rate}</p>}
              </div>
              <div className="mb-4">
                <label className="block font-semibold mb-1">Description</label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="mb-6">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={e => setFormData({ ...formData, is_active: e.target.checked })}
                    className="mr-2"
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="flex justify-end gap-4">
                <Button
                  type="button"
                  onClick={() => setShowModal(false)}
                  variant="secondary"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                >
                  {selectedRate ? 'Update' : 'Add'} Interest Rate
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageInterestRates;