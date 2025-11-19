import React, { useState, useEffect, useRef, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import ResponsiveTable from '../components/ResponsiveTable';
import Button from '../components/UI/Button';
import KpiCard from '../components/Admin/KpiCard';
import { usersMetrics } from '../utils/adminMetrics';
import { exportToCsv } from '../utils/adminExport';
import { AuthContext } from '../context/AuthContext';

const PAGE_SIZE = 10;

const ManageUsers = () => {
  const { user } = useContext(AuthContext);
  const hasPerm = (p) => Array.isArray(user?.permissions) && user.permissions.includes(p);
  const canManageUsers = hasPerm('ManageUsers') || hasPerm('ManageConfig');
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [formData, setFormData] = useState({ email: '', roleId: '', isActive: true });
  const [message, setMessage] = useState('');
  const [formErrors, setFormErrors] = useState({ email: '', roleId: '' });
  const [confirmAction, setConfirmAction] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  // Actions dropdown state and ref (match ManageClients behavior)
  const [showActions, setShowActions] = useState({}); // { userId: { open: boolean, position: { top, left } } }
  const actionsPopupRef = useRef(null);

  useEffect(() => {
    fetchUsers();
    fetchRoles();
  }, []);

  // Outside click and ESC to close (match ManageClients pattern)
  useEffect(() => {
    function handleClickOutside(event) {
      // If clicking inside the actions popup, ignore
      if (actionsPopupRef.current && actionsPopupRef.current.contains(event.target)) return;

      // If clicking on an Actions button, don't immediately close before toggle handles it
      const isActionButton = event.target.closest('button') &&
        event.target.closest('button').innerText?.includes('Actions');
      if (isActionButton) return;

      // Otherwise close any open dropdowns
      setShowActions(prev => {
        const allClosed = {};
        Object.keys(prev || {}).forEach(id => { allClosed[id] = { open: false, position: null }; });
        return allClosed;
      });
    }
    function handleKeyDown(e) { if (e.key === 'Escape') {
      setShowActions(prev => {
        const allClosed = {};
        Object.keys(prev || {}).forEach(id => { allClosed[id] = { open: false, position: null }; });
        return allClosed;
      });
    }}
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  useEffect(() => {
    setCurrentPage(1); // Reset to first page on search
  }, [searchTerm]);

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(apiUrl('/api/users'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(response.data);
      setError(null);
    } catch (err) {
      setError('Error fetching users: ' + err.message);
    }
  };

  const fetchRoles = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(apiUrl('/api/roles'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRoles(response.data.filter(role => role.is_active)); // Only active roles
    } catch (err) {
      console.error('Error fetching roles:', err);
      setRoles([]); // Fallback to empty array
    }
  };

  const validateForm = () => {
    let valid = true;
    const errors = { email: '', roleId: '' };

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      errors.email = 'Email is required';
      valid = false;
    } else if (!emailRegex.test(formData.email)) {
      errors.email = 'Please enter a valid email address';
      valid = false;
    }

    if (!formData.roleId) {
      errors.roleId = 'Role is required';
      valid = false;
    }

    setFormErrors(errors);
    return valid;
  };

  const addUser = async () => {
    if (!validateForm()) return;
    try {
      const token = localStorage.getItem('token');
      await axios.post(apiUrl('/api/register'), formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShowModal(false);
      setFormData({ email: '', roleId: '', isActive: true });
      setFormErrors({ email: '', roleId: '' });
      setMessage('User added successfully');
      fetchUsers();
    } catch (err) {
      const errorResponse = err.response?.data;
      let errorMsg = 'Registration failed';
      if (errorResponse?.error?.includes('duplicate key value violates unique constraint')) {
        errorMsg = 'Email already exists';
      } else if (errorResponse?.error) {
        errorMsg = errorResponse.error;
      }
      setMessage(errorMsg);
    }
  };

  const updateUser = async () => {
    if (!validateForm()) return;
    try {
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/users/${selectedUser.id}`), formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShowModal(false);
      setFormData({ email: '', roleId: '', isActive: true });
      setFormErrors({ email: '', roleId: '' });
      setMessage('User updated successfully');
      fetchUsers();
    } catch (err) {
      setMessage(err.response?.data?.error || 'Error updating user');
    }
  };

  const handleStatusChange = async (userId, action) => {
    try {
      const token = localStorage.getItem('token');
      const endpoint = action === 'activate' ? `api/users/${userId}/activate` : `api/users/${userId}/deactivate`;
      await axios.put(apiUrl(`/${endpoint}`), {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMessage(`User ${action}d successfully`);
      setConfirmAction(null);
      fetchUsers();
    } catch (err) {
      setMessage(err.response?.data?.error || `Error ${action}ing user`);
    }
  };

  const openConfirmDialog = (user, action) => {
    setShowActions({});
    setConfirmAction({ userId: user.id, action, email: user.email });
  };

  const openEditModal = (user) => {
    setShowActions({});
    setSelectedUser(user);
    setFormData({
      email: user.email,
      roleId: user.role_id.toString(),
      isActive: user.is_active
    });
    setMessage('');
    setFormErrors({ email: '', roleId: '' });
    setShowModal(true);
  };

  const openAddModal = () => {
    setSelectedUser(null);
    setFormData({ email: '', roleId: '', isActive: true });
    setMessage('');
    setFormErrors({ email: '', roleId: '' });
    setShowModal(true);
  };
  
  // Match ManageClients: compute fixed popup position from button rect
  const handleShowActions = (userId, event) => {
    const buttonRect = event.currentTarget.getBoundingClientRect();
    setShowActions(prev => {
      const allClosed = Object.fromEntries(Object.keys(prev).map(id => [id, { open: false, position: null }]));
      const isOpen = prev[userId]?.open || false;
      return {
        ...allClosed,
        [userId]: {
          open: !isOpen,
          position: !isOpen ? {
            top: buttonRect.bottom + window.scrollY,
            left: buttonRect.left + window.scrollX
          } : null
        }
      };
    });
  };

  const handleCloseActions = () => {
    setShowActions(prev => {
      const allClosed = {};
      Object.keys(prev).forEach(id => { allClosed[id] = { open: false, position: null }; });
      return allClosed;
    });
  };

  const getMessageClass = () => {
    if (message.includes('Error') || message === 'Email already exists' || message === 'Registration failed') {
      return 'bg-red-100 text-red-700';
    } else if (message.includes('successfully')) {
      return 'bg-green-100 text-green-700';
    }
    return 'bg-yellow-100 text-yellow-700';
  };

  const renderActions = (user) => {
    if (!canManageUsers) return null;
    const actionState = showActions[user.id] || { open: false, position: null };
    return (
      <div className="relative">
        <Button
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            handleShowActions(user.id, e);
          }}
          variant="action"
          size="sm"
        >
          Actions <span className="text-xs">▼</span>
        </Button>
        {actionState.open && actionState.position && (
          <div
            id={`actions-menu-${user.id}`}
            ref={actionsPopupRef}
            className="fixed z-50 w-40 bg-white border border-gray-200 rounded shadow-lg"
            onMouseDown={(e) => { e.stopPropagation(); }}
            style={{ top: `${actionState.position.top}px`, left: `${actionState.position.left}px` }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleCloseActions();
                openEditModal(user);
              }}
              onMouseDown={(e) => { e.stopPropagation(); }}
              className="block w-full text-left px-3 py-2 hover:bg-gray-50 text-sm"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleCloseActions();
                openConfirmDialog(user, user.is_active ? 'deactivate' : 'activate');
              }}
              onMouseDown={(e) => { e.stopPropagation(); }}
              className={`block w-full text-left px-3 py-2 text-sm ${user.is_active ? 'hover:bg-red-50 text-red-600' : 'hover:bg-green-50 text-green-600'}`}
            >
              {user.is_active ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        )}
      </div>
    );
  };

  // Search and pagination logic
  const filteredUsers = users.filter(user =>
    user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (user.role_name && user.role_name.toLowerCase().includes(searchTerm.toLowerCase()))
  );
  const totalPages = Math.ceil(filteredUsers.length / PAGE_SIZE);
  const paginatedUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Build columns dynamically based on permissions
  const columns = [
    {
      field: 'email',
      header: 'Email',
      formatter: (value) => <span className="font-medium">{value}</span>
    },
    {
      field: 'role_name',
      header: 'Role'
    },
    {
      field: 'is_active',
      header: 'Active',
      formatter: (value) => (
        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
          value ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
        }`}>
          {value ? 'Yes' : 'No'}
        </span>
      )
    },
  ];
  if (canManageUsers) {
    columns.push({
      field: 'actions',
      header: 'Actions',
      formatter: (_, row) => renderActions(row.user)
    });
  }

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        User Management Dashboard
      </h1>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-3">
        {(() => {
          const m = usersMetrics(users);
          return (
            <>
              <KpiCard label="Total Users" value={m.total} color="blue" />
              <KpiCard label="Active Users" value={m.active} color="green" />
              <KpiCard label="Inactive Users" value={m.inactive} color="red" />
            </>
          );
        })()}
      </div>

      {error && <div className="p-2 rounded-lg mb-2 bg-red-100 text-red-700">{error}</div>}
      {message && (
        <div className={`p-2 rounded-lg mb-2 flex items-center justify-between ${getMessageClass()}`}>
          <span>{message}</span>
          <button
            onClick={() => setMessage('')}
            className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
            aria-label="Close"
            title="Close"
          >
            &times;
          </button>
        </div>
      )}

      {confirmAction && (
        <div className="flex items-center justify-between bg-yellow-100 text-yellow-800 p-2 rounded mb-4 shadow">
          <span>
            Are you sure you want to <strong>{confirmAction.action}</strong> user <strong>{confirmAction.email}</strong>?
          </span>
          <div className="flex gap-2">
            <Button
              onClick={() => handleStatusChange(confirmAction.userId, confirmAction.action)}
              variant="primary"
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
          placeholder="Search users..."
          className="p-2 border border-gray-300 rounded-lg w-full sm:max-w-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {/* Add button and pagination side by side on the right */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {canManageUsers && (
            <>
              <Button
                onClick={() => {
                  const cols = [
                    { field: 'id', header: 'ID' },
                    { field: 'email', header: 'Email' },
                    { field: 'role_name', header: 'Role' },
                    { field: 'is_active', header: 'Active' },
                  ];
                  exportToCsv('users.csv', users, cols);
                }}
                variant="secondary"
                size="md"
              >
                Export CSV
              </Button>
              <Button 
                onClick={openAddModal} 
                variant="primary"
                size="md"
              >
                Add User
              </Button>
            </>
          )}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="px-2 py-1 rounded-l-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="First"
            >
              &#171;
            </button>
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Previous"
            >
              &#8249;
            </button>
            <span className="px-3 py-1 border border-gray-300 bg-blue-50 rounded text-blue-700 font-semibold">
              Page {currentPage} of {totalPages || 1}
            </span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Next"
            >
              &#8250;
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages || totalPages === 0}
              className="px-2 py-1 rounded-r-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Last"
            >
              &#187;
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Table (hidden on mobile) */}
      <div className="hidden md:block p-2 rounded-lg bg-white shadow-md">
        <ResponsiveTable
          data={paginatedUsers.map(user => ({
            id: user.id,
            email: user.email,
            role_name: user.role_name || 'N/A',
            is_active: user.is_active,
            user: user // Store the whole user object for reference
          }))}
          columns={columns}
          keyField="id"
          isLoading={false}
          emptyMessage="No users found."
          headerClassName="bg-gray-50"
          rowClassName={(row, index) => index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
        />
      </div>

      {/* Mobile Cards (visible on mobile only) */}
      <div className="md:hidden space-y-2">
        {paginatedUsers.length === 0 ? (
          <div className="p-3 bg-white rounded shadow text-gray-600">No users found.</div>
        ) : (
          paginatedUsers.map((u) => {
            const active = !!u.is_active;
            const actionState = showActions[u.id] || { open: false, position: null };
            return (
              <div
                key={u.id}
                className={`bg-white rounded shadow p-3 border-l-4 ${active ? 'border-green-500' : 'border-red-500'}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{u.email}</div>
                    <div className="text-xs text-gray-600">Role: {u.role_name || 'N/A'}</div>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                {canManageUsers && (
                  <div className="mt-3">
                    <div className="relative">
                      <Button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleShowActions(u.id, e); }}
                        variant="action"
                        size="sm"
                        className={`${actionState.open ? 'bg-blue-100 text-blue-700' : ''}`}
                      >
                        Actions <span className={`text-xs ml-1 transition-transform duration-200 ${actionState.open ? 'rotate-180' : ''}`}>▼</span>
                      </Button>
                      {actionState.open && actionState.position && (
                        <div
                          id={`actions-menu-${u.id}`}
                          ref={actionsPopupRef}
                          className="fixed z-50 w-44 bg-white border border-gray-200 rounded-md shadow-lg py-1"
                          onMouseDown={(e) => { e.stopPropagation(); }}
                          style={{ top: `${actionState.position.top}px`, left: `${actionState.position.left}px` }}
                        >
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCloseActions(); openEditModal(u); }}
                            onMouseDown={(e) => { e.stopPropagation(); }}
                            className="block w-full text-left px-4 py-2 hover:bg-blue-50 hover:text-blue-700 text-sm"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCloseActions(); openConfirmDialog(u, active ? 'deactivate' : 'activate'); }}
                            onMouseDown={(e) => { e.stopPropagation(); }}
                            className={`block w-full text-left px-4 py-2 text-sm ${active ? 'hover:bg-red-50 text-red-600' : 'hover:bg-green-50 text-green-600'}`}
                          >
                            {active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6">
            <h3 className="text-xl font-bold mb-4 text-blue-800">
              {selectedUser ? 'Edit User' : 'Add New User'}
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                selectedUser ? updateUser() : addUser();
              }}
            >
              <div className="mb-4">
                <label className="block font-semibold mb-1">Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
                  placeholder="email@example.com"
                />
                {formErrors.email && (
                  <p className="text-red-600 text-sm mt-1">{formErrors.email}</p>
                )}
              </div>
              <div className="mb-4">
                <label className="block font-semibold mb-1">Role</label>
                <select
                  value={formData.roleId}
                  onChange={(e) => setFormData({ ...formData, roleId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  <option value="">Select a role</option>
                  {(selectedUser
                    ? roles // editing: show all active roles
                    : roles.filter(r => (r.name || '').toLowerCase() !== 'client') // adding: hide Client
                  ).map(role => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
                {formErrors.roleId && (
                  <p className="text-red-600 text-sm mt-1">{formErrors.roleId}</p>
                )}
              </div>
              <div className="mb-6">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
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
                  {selectedUser ? 'Update' : 'Add'} User
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageUsers;