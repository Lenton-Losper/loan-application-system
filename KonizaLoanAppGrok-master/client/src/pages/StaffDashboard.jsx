import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import Navbar from '../components/Sidebar';

const StaffDashboard = () => {
  const [clients, setClients] = useState([]);
  const [loans, setLoans] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchClientData = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('No token available');
        const response = await axios.get(apiUrl('/api/clients/staff'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setClients(response.data);
        setError(null);
      } catch (err) {
        console.error('Error fetching clients:', err.message, err.response?.data);
        setError('Error fetching clients: ' + err.message);
      }
    };
    
    const fetchLoansData = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('No token available');
        const response = await axios.get(apiUrl('/api/loans/staff'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setLoans(response.data || []);
      } catch (err) {
        console.error('Error fetching loans:', err.message, err.response?.data);
      }
    };
    
    fetchClientData();
    fetchLoansData();
  }, []);

  return (
    <div className="max-w-full">
      <div className="w-full max-w-full py-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
          Staff Dashboard
        </h1>
        
        {error && <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded-lg mb-6 text-sm">{error}</div>}
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-lg shadow p-4 border-t-4 border-blue-500">
            <div className="text-sm font-medium text-gray-500 uppercase">Total Clients</div>
            <div className="mt-1 flex items-baseline justify-between">
              <div className="text-2xl font-semibold text-gray-900">{clients.length}</div>
              <div className="text-xs font-medium text-gray-500">Assigned</div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-4 border-t-4 border-green-500">
            <div className="text-sm font-medium text-gray-500 uppercase">Active Loans</div>
            <div className="mt-1 flex items-baseline justify-between">
              <div className="text-2xl font-semibold text-gray-900">
                {loans.filter(loan => loan.status === 'Approved' || loan.status === 'Outstanding').length}
              </div>
              <div className="text-xs font-medium text-gray-500">Current</div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-4 border-t-4 border-yellow-500">
            <div className="text-sm font-medium text-gray-500 uppercase">Pending Reviews</div>
            <div className="mt-1 flex items-baseline justify-between">
              <div className="text-2xl font-semibold text-gray-900">
                {loans.filter(loan => loan.status === 'Pending').length}
              </div>
              <div className="text-xs font-medium text-gray-500">Waiting</div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-4 border-t-4 border-red-500">
            <div className="text-sm font-medium text-gray-500 uppercase">Rejected</div>
            <div className="mt-1 flex items-baseline justify-between">
              <div className="text-2xl font-semibold text-gray-900">
                {loans.filter(loan => loan.status === 'Rejected').length}
              </div>
              <div className="text-xs font-medium text-gray-500">Total</div>
            </div>
          </div>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
              <h2 className="text-base font-medium text-gray-700">Client Overview</h2>
            </div>
            {/* Desktop table */}
            <div className="overflow-x-auto hidden md:block">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Name
                    </th>
                    <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {clients.length === 0 ? (
                    <tr>
                      <td colSpan="3" className="px-3 py-4 text-center text-sm text-gray-500">No clients found</td>
                    </tr>
                  ) : (
                    clients.map((client, index) => (
                      <tr key={client.id} className={`hover:bg-gray-50 transition-colors duration-150 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                        <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{client.full_name}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`px-2 py-1 inline-flex text-xs leading-5 font-medium rounded-full ${
                            client.status === 'Active' ? 'bg-green-100 text-green-800' : 
                            client.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' : 
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {client.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">
                          <button className="inline-flex items-center border border-gray-300 px-2 py-1 text-xs font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-500">
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <div className="md:hidden p-3 space-y-3">
              {clients.length === 0 ? (
                <div className="p-3 text-center text-gray-500 bg-white rounded-lg shadow">No clients found</div>
              ) : (
                clients.map((client) => (
                  <div key={client.id} className="p-3 rounded-lg shadow bg-white border-l-4 border-blue-500">
                    <div className="flex justify-between items-center mb-1">
                      <div className="font-medium">{client.full_name}</div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${client.status === 'Active' ? 'bg-green-100 text-green-800' : client.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'}`}>{client.status}</span>
                    </div>
                    <div className="mt-2">
                      <button className="w-full inline-flex items-center justify-center border border-gray-300 px-2 py-2 text-xs font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-500">View Details</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
              <h2 className="text-base font-medium text-gray-700">Recent Loans</h2>
            </div>
            {/* Desktop table */}
            <div className="overflow-x-auto hidden md:block">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Loan ID
                    </th>
                    <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Client
                    </th>
                    <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {loans.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="px-3 py-4 text-center text-sm text-gray-500">No loans found</td>
                    </tr>
                  ) : (
                    loans.map((loan, index) => (
                      <tr key={loan.id} className={`hover:bg-gray-50 transition-colors duration-150 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                        <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{loan.id}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{loan.client_name || 'Unknown'}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`px-2 py-1 inline-flex text-xs leading-5 font-medium rounded-full ${
                            loan.status === 'Approved' ? 'bg-green-100 text-green-800' : 
                            loan.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' :
                            loan.status === 'Rejected' ? 'bg-red-100 text-red-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {loan.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">
                          <button className="inline-flex items-center border border-gray-300 px-2 py-1 text-xs font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-500">
                            Review
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <div className="md:hidden p-3 space-y-3">
              {loans.length === 0 ? (
                <div className="p-3 text-center text-gray-500 bg-white rounded-lg shadow">No loans found</div>
              ) : (
                loans.map((loan) => (
                  <div key={loan.id} className={`p-3 rounded-lg shadow bg-white border-l-4 ${
                    loan.status === 'Approved' ? 'border-green-500' : loan.status === 'Pending' ? 'border-yellow-500' : loan.status === 'Rejected' ? 'border-red-500' : 'border-gray-300'
                  }`}>
                    <div className="flex justify-between items-center mb-1">
                      <div className="font-medium">Loan #{loan.id}</div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        loan.status === 'Approved' ? 'bg-green-100 text-green-800' :
                        loan.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' :
                        loan.status === 'Rejected' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>{loan.status}</span>
                    </div>
                    <div className="text-sm text-gray-700 mb-3">{loan.client_name || 'Unknown'}</div>
                    <div>
                      <button className="w-full inline-flex items-center justify-center border border-gray-300 px-2 py-2 text-xs font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-500">Review</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
            <h2 className="text-base font-medium text-gray-700">Tasks</h2>
          </div>
          <div className="p-4 space-y-3">
            <div className="flex items-center p-3 border border-gray-200 rounded-md bg-gray-50">
              <div className="flex-shrink-0 mr-3">
                <svg className="h-5 w-5 text-yellow-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">You have pending loan reviews to complete.</p>
              </div>
            </div>
            <div className="flex items-center p-3 border border-gray-200 rounded-md bg-gray-50">
              <div className="flex-shrink-0 mr-3">
                <svg className="h-5 w-5 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">Update your profile information for compliance.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StaffDashboard;