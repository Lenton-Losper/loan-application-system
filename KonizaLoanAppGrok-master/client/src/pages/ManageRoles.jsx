import React, { useState, useEffect, useRef, useContext, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';
import { apiUrl } from '../config/api';
// ResponsiveTable no longer used; switched to card-based layout
import KpiCard from '../components/Admin/KpiCard';
import { rolesMetrics } from '../utils/adminMetrics';
import { exportToCsv } from '../utils/adminExport';

const PAGE_SIZE = 10;

const ManageRoles = () => {
  const [roles, setRoles] = useState([]);
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const hasManageConfig = Array.isArray(user?.permissions) && user.permissions.includes('ManageConfig');
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);
  const [formData, setFormData] = useState({ name: '', description: '', is_active: true });
  const [message, setMessage] = useState('');
  const [formErrors, setFormErrors] = useState({ name: '' });
  const [confirmAction, setConfirmAction] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showActions, setShowActions] = useState({}); // { roleId: { open: boolean, position: { top, left } } }
  const actionsPopupRef = useRef(null);

  // Inline permissions assignment modal state
  // Inline card-based permission assignment (no modal)
  const [permModules, setPermModules] = useState([]); // list of module names
  const [permMap, setPermMap] = useState({}); // { module_name: boolean }
  const [permLoading, setPermLoading] = useState(false);
  const [permMessage, setPermMessage] = useState('');
  const [newModuleName, setNewModuleName] = useState('');
  const [permSearch, setPermSearch] = useState('');
  const [permCopyRoleId, setPermCopyRoleId] = useState('');
  const [expandedRoleId, setExpandedRoleId] = useState(null);

  // Derive groups from module names for better readability
  const deriveGroup = (mod) => {
    if (!mod) return 'General';
    const m = String(mod);
    if (/report/i.test(m)) return 'Reports';
    if (/config|setting/i.test(m)) return 'Configuration';
    if (/loan/i.test(m)) return 'Loans';
    if (/client/i.test(m)) return 'Clients';
    if (/user/i.test(m)) return 'Users';
    if (/role/i.test(m)) return 'Roles';
    if (/manage/i.test(m)) return 'Management';
    return 'General';
  };

  const filteredModules = useMemo(() => {
    const q = (permSearch || '').toLowerCase().trim();
    if (!q) return permModules;
    return permModules.filter(m => m.toLowerCase().includes(q));
  }, [permModules, permSearch]);

  const groupedModules = useMemo(() => {
    const map = {};
    filteredModules.forEach(m => {
      const g = deriveGroup(m);
      if (!map[g]) map[g] = [];
      map[g].push(m);
    });
    // Sort groups and modules
    const sorted = Object.fromEntries(
      Object.entries(map)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([g, mods]) => [g, mods.sort((a, b) => a.localeCompare(b))])
    );
    return sorted;
  }, [filteredModules]);

  useEffect(() => {
    fetchRoles();
  }, []);
  
  // Add click outside handler to close action dropdowns
  useEffect(() => {
    function handleClickOutside(event) {
      // Check if clicked element is NOT a button that opens the dropdown
      const isActionButton = event.target.closest('button') && 
        event.target.closest('button').innerText?.includes('Actions');
      
      // Don't close if clicking on an action menu item
      const isActionMenuItem = event.target.closest('button') &&
        event.target.closest('div')?.id?.startsWith('actions-menu-');
      
      if (!isActionButton && !isActionMenuItem && actionsPopupRef.current && !actionsPopupRef.current.contains(event.target)) {
        handleCloseActions();
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const fetchRoles = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(apiUrl('/api/roles'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const rolesWithDropdownFlag = response.data.map(role => ({ ...role, showActions: false }));
      setRoles(rolesWithDropdownFlag);
      setError(null);
    } catch (err) {
  const status = err.response?.status;
  if (status === 401) setError('Unauthorized: please log in');
  else if (status === 403) setError('Access denied: insufficient permissions');
  else if (status === 404) setError('Roles endpoint not found (404)');
  else setError(`Error fetching roles: ${err.response?.data?.error || err.message}`);
    }
  };

  const handleExport = () => {
    const rows = filteredRoles.map(r => ({
      ID: r.id,
      Name: r.name,
      Description: r.description || '',
      Active: r.is_active ? 'Yes' : 'No'
    }));
    exportToCsv('roles.csv', rows);
  };

  const validateForm = () => {
    let valid = true;
    const errors = { name: '' };
    if (!formData.name.trim()) {
      errors.name = 'Role name is required';
      valid = false;
    }
    setFormErrors(errors);
    return valid;
  };

  const handleAddRole = async () => {
    if (!validateForm()) return;
    try {
      const token = localStorage.getItem('token');
      await axios.post(apiUrl('/api/roles'), formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShowModal(false);
      setFormData({ name: '', description: '', is_active: true });
      setFormErrors({ name: '' });
      setMessage('Role added successfully');
      fetchRoles();
    } catch (err) {
      const errorResponse = err.response?.data;
      let errorMsg = 'Registration failed';
      if (errorResponse?.error?.includes('duplicate key value violates unique constraint')) {
        errorMsg = 'Role name already exists';
      } else if (errorResponse?.error) {
        errorMsg = errorResponse.error;
      } else if (err.response?.status === 404) {
        errorMsg = 'Roles endpoint not found';
      }
      setMessage(errorMsg);
    }
  };

  const handleUpdateRole = async () => {
    if (!validateForm()) return;
    try {
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/roles/${selectedRole.id}`), formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShowModal(false);
      setFormData({ name: '', description: '', is_active: true });
      setFormErrors({ name: '' });
      setMessage('Role updated successfully');
      fetchRoles();
    } catch (err) {
      setMessage(err.response?.data?.error || 'Error updating role');
    }
  };

  const handleToggleRole = async (roleId, action) => {
    try {
      const token = localStorage.getItem('token');
  // Use full API path for clarity
  const endpoint = action === 'disable' ? `/api/roles/${roleId}/disable` : `/api/roles/${roleId}/enable`;
  await axios.put(apiUrl(endpoint), {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMessage(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
      setConfirmAction(null);
      fetchRoles();
    } catch (err) {
  const status = err.response?.status;
  if (status === 401) setMessage('Unauthorized: please log in');
  else if (status === 403) setMessage('Access denied');
  else setMessage(err.response?.data?.error || `Error ${action} role`);
    }
  };

  const requestRoleToggle = (roleId, action, name) => {
    setConfirmAction({ roleId, action, name });
  };
  
  // Action dropdown handlers
  const handleShowActions = (roleId, event) => {
    // Get button position
    const buttonRect = event.currentTarget.getBoundingClientRect();
    
    // Update state with position info
    setShowActions(prev => {
      // Close any open menus
      const allClosed = Object.fromEntries(Object.keys(prev).map(id => [id, { open: false, position: null }]));
      
      // Toggle the current menu
      const isOpen = prev[roleId]?.open || false;
      
      return {
        ...allClosed,
        [roleId]: {
          open: !isOpen,
          position: !isOpen ? {
            top: buttonRect.bottom + window.scrollY,
            left: buttonRect.left + window.scrollX,
          } : null
        }
      };
    });
  };

  const handleCloseActions = () => {
    setShowActions(prev => {
      const allClosed = {};
      Object.keys(prev).forEach(id => {
        allClosed[id] = { open: false, position: null };
      });
      return allClosed;
    });
  };
  
  // Helper functions to handle both closing dropdown and opening modals
  const handleEditRole = (role) => {
    handleCloseActions();
    openModal(role);
  };
  
  const handleToggleRoleStatus = (role) => {
    handleCloseActions();
    requestRoleToggle(role.id, role.is_active ? 'disable' : 'enable', role.name);
  };

  // Open inline permission assignment for a role
  const openPermissionsForRole = async (role) => {
    try {
      handleCloseActions();
      if (expandedRoleId === role.id) {
        // collapse
        setExpandedRoleId(null);
        setSelectedRole(null);
        setPermModules([]);
        setPermMap({});
        setPermMessage('');
        setPermSearch('');
        setPermCopyRoleId('');
        return;
      }
      setSelectedRole(role);
      setExpandedRoleId(role.id);
      setPermMessage('');
      setPermLoading(true);
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      // Load modules and role map in parallel
      const [mRes, mapRes] = await Promise.all([
        axios.get(apiUrl('/api/permissions/modules'), { headers }),
        axios.get(apiUrl(`/api/permissions/role/${role.id}`), { headers })
      ]);
      setPermModules(Array.isArray(mRes.data) ? mRes.data : []);
      setPermMap(mapRes.data || {});
    } catch (e) {
      setPermMessage(e?.response?.data?.error || 'Failed to load permissions for this role');
    } finally {
      setPermLoading(false);
    }
  };

  const toggleModule = (mod) => setPermMap(prev => ({ ...prev, [mod]: !prev[mod] }));
  const selectAllModules = (value) => {
    const next = {};
    permModules.forEach(m => { next[m] = !!value; });
    setPermMap(next);
  };
  const saveRolePermissions = async () => {
    if (!selectedRole) return;
    try {
      setPermLoading(true);
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/permissions/role/${selectedRole.id}`), { permissions: permMap }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPermMessage('Permissions updated');
    } catch (e) {
      setPermMessage(e?.response?.data?.error || 'Failed to update permissions');
    } finally {
      setPermLoading(false);
    }
  };
  const copyPermissionsFromRole = async (sourceRoleId) => {
    if (!sourceRoleId || !selectedRole) return;
    try {
      setPermLoading(true);
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      const res = await axios.get(apiUrl(`/api/permissions/role/${sourceRoleId}`), { headers });
      const src = res.data || {};
      // Normalize to current module registry
      const next = {};
      permModules.forEach(m => { next[m] = !!src[m]; });
      setPermMap(next);
      setPermMessage('Copied from selected role (not saved yet)');
    } catch (e) {
      setPermMessage(e?.response?.data?.error || 'Failed to copy permissions');
    } finally {
      setPermLoading(false);
    }
  };
  const createPermissionModule = async () => {
    const mod = (newModuleName || '').trim();
    if (!mod) { setPermMessage('Module name is required'); return; }
    try {
      setPermLoading(true);
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      await axios.post(apiUrl('/api/permissions/create'), { module_name: mod }, { headers });
      // Refresh modules
      const mRes = await axios.get(apiUrl('/api/permissions/modules'), { headers });
      const list = Array.isArray(mRes.data) ? mRes.data : [];
      setPermModules(list);
      setPermMap(prev => ({ ...prev, [mod]: prev?.[mod] ?? false }));
      setNewModuleName('');
      setPermMessage('Permission module created');
    } catch (e) {
      setPermMessage(e?.response?.data?.error || 'Failed to create permission module');
    } finally {
      setPermLoading(false);
    }
  };

  const openModal = (role = null) => {
    setSelectedRole(role);
    setFormData(role || { name: '', description: '', is_active: true });
    setMessage('');
    setFormErrors({ name: '' });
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
      setRoles(prev => prev.map(role => ({ ...role, showActions: false })));
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    setCurrentPage(1); // Reset to first page on search
  }, [searchTerm]);

  const getMessageClass = () => {
    if (message.includes('Error') || message === 'Role name already exists' || message === 'Registration failed') {
      return 'bg-red-100 text-red-700';
    } else if (message.includes('successful')) {
      return 'bg-green-100 text-green-700';
    }
    return 'bg-yellow-100 text-yellow-700';
  };

  // Search filter
  const filteredRoles = roles.filter(role =>
    role.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (role.description || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (role.is_active ? 'active' : 'inactive').includes(searchTerm.toLowerCase())
  );

  // Pagination logic
  const totalPages = Math.ceil(filteredRoles.length / PAGE_SIZE);
  const paginatedRoles = filteredRoles.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  
  // Render actions dropdown for each row
  const renderActions = (role) => {
    const actionState = showActions[role.id] || { open: false, position: null };
    
    return (
      <div className="relative">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            handleShowActions(role.id, e);
          }}
          className="px-2 py-1 rounded-md text-xs font-medium bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center gap-1"
        >
          Actions <span className="text-xs">▼</span>
        </button>
        {actionState.open && actionState.position && (
          <div
            id={`actions-menu-${role.id}`}
            ref={actionsPopupRef}
            className="fixed z-50 w-36 bg-white border border-gray-200 rounded shadow-lg"
            style={{
              top: `${actionState.position.top}px`,
              left: `${actionState.position.left}px`,
            }}
          >
            {hasManageConfig && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  openPermissionsForRole(role);
                }}
                className="block w-full text-left px-3 py-2 hover:bg-gray-50 text-sm"
              >
                Manage Permissions
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleEditRole(role);
              }}
              className="block w-full text-left px-3 py-2 hover:bg-gray-50 text-sm"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleToggleRoleStatus(role);
              }}
              className={`block w-full text-left px-3 py-2 hover:bg-gray-50 text-sm ${
                role.is_active ? 'text-red-600' : 'text-green-600'
              }`}
            >
              {role.is_active ? 'Disable' : 'Enable'}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Role Management Dashboard
      </h1>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 mb-2">
        {(() => {
          const m = rolesMetrics(roles);
          return (
            <>
              <KpiCard label="Total Roles" value={m.total} color="gray" />
              <KpiCard label="Active Roles" value={m.active} color="green" />
              <KpiCard label="Inactive Roles" value={m.inactive} color={m.inactive>0?'red':'green'} />
            </>
          );
        })()}
      </div>

      {error && <div className="p-2 rounded-lg mb-2 bg-red-100 text-red-700">{error}</div>}
      {message && <div className={`p-2 rounded-lg mb-2 flex items-center justify-between ${getMessageClass()}`}>
        <span>{message}</span>
        <button
          onClick={() => setMessage('')}
          className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
          aria-label="Close"
          title="Close"
        >
          &times;
        </button>
      </div>}

      {confirmAction && (
        <div className="flex items-center justify-between bg-yellow-100 text-yellow-800 p-2 rounded mb-4 shadow">
          <span>
            Are you sure you want to <strong>{confirmAction.action}</strong> the role{' '}
            <strong>{confirmAction.name}</strong>?
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => handleToggleRole(confirmAction.roleId, confirmAction.action)}
              className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
            >
              Confirm
            </button>
            <button
              onClick={() => setConfirmAction(null)}
              className="bg-gray-300 text-gray-800 px-3 py-1 rounded hover:bg-gray-400"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mb-2 flex flex-col sm:flex-row justify-between items-center gap-2">
        {/* Search on the left */}
        <input
          type="text"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          placeholder="Search roles..."
          className="p-2 border border-gray-300 rounded-lg w-full sm:max-w-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {/* Add button, export, and pagination side by side on the right */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {hasManageConfig && (
          <button onClick={() => openModal()} className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition font-semibold flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Add Role
          </button>
          )}
          {hasManageConfig && (
            <button
              onClick={handleExport}
              className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-semibold"
            >
              Export CSV
            </button>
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
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Next"
            >
              &#8250;
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages}
              className="px-2 py-1 rounded-r-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Last"
            >
              &#187;
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {paginatedRoles.length === 0 && (
          <div className="p-4 rounded-lg bg-white shadow-md text-center text-gray-500">No roles found.</div>
        )}
        {paginatedRoles.map((role) => (
          <div key={role.id} className="rounded-lg bg-white shadow-md border border-gray-100">
            <div className="p-3 flex items-start justify-between">
              <div>
                <div className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  {role.name}
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${role.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {role.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="text-sm text-gray-600 mt-0.5">{role.description || 'No description'}</div>
              </div>
              <div className="flex items-center gap-2">
                {hasManageConfig && (
                  <button onClick={() => openPermissionsForRole(role)} className="px-3 py-1.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-sm font-medium">
                    {expandedRoleId === role.id ? 'Hide Permissions' : 'Assign Permissions'}
                  </button>
                )}
                <button onClick={() => handleEditRole(role)} className="px-3 py-1.5 rounded bg-white border text-sm hover:bg-gray-50">Edit</button>
                <button onClick={() => handleToggleRoleStatus(role)} className={`px-3 py-1.5 rounded text-sm ${role.is_active ? 'bg-red-50 text-red-700 hover:bg-red-100' : 'bg-green-50 text-green-700 hover:bg-green-100'}`}>
                  {role.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>

            {expandedRoleId === role.id && (
              <div className="border-t border-gray-100 p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <input
                    value={permSearch}
                    onChange={(e) => setPermSearch(e.target.value)}
                    placeholder="Search modules..."
                    className="p-2 border rounded w-56"
                  />
                  {hasManageConfig && (
                    <>
                      <button onClick={() => selectAllModules(true)} className="px-3 py-2 border rounded bg-white hover:bg-gray-50">Select All</button>
                      <button onClick={() => selectAllModules(false)} className="px-3 py-2 border rounded bg-white hover:bg-gray-50">Select None</button>
                      <div className="flex items-center gap-2 ml-auto">
                        <label className="text-sm text-gray-600">Copy from role:</label>
                        <select
                          value={permCopyRoleId}
                          onChange={(e) => { setPermCopyRoleId(e.target.value); if (e.target.value) copyPermissionsFromRole(e.target.value); }}
                          className="p-2 border rounded min-w-[180px]"
                        >
                          <option value="">-- Select Role --</option>
                          {roles.filter(r => r.id !== role.id).map(r => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                        <input
                          value={newModuleName}
                          onChange={(e) => setNewModuleName(e.target.value)}
                          placeholder="Add module (e.g. ManageLoans)"
                          className="p-2 border rounded w-56"
                        />
                        <button onClick={createPermissionModule} className="px-3 py-2 bg-green-600 text-white rounded">Add</button>
                        <button onClick={saveRolePermissions} className="px-3 py-2 bg-blue-600 text-white rounded font-semibold">Save</button>
                      </div>
                    </>
                  )}
                </div>
                {permMessage && (
                  <div className="mb-2 p-2 rounded bg-blue-50 text-blue-700 text-sm">{permMessage}</div>
                )}

                {/* Grouped module cards */}
                {Object.keys(groupedModules).length === 0 ? (
                  <div className="p-4 text-center text-gray-500 border rounded">No modules match your filter.</div>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(groupedModules).map(([group, mods]) => {
                      const total = mods.length;
                      const selectedCount = mods.reduce((s, m) => s + (permMap[m] ? 1 : 0), 0);
                      return (
                        <div key={group}>
                          <div className="flex items-center justify-between mb-2">
                            <div className="font-semibold text-gray-800">
                              {group} <span className="text-xs text-gray-600">({selectedCount}/{total})</span>
                            </div>
                            {hasManageConfig && (
                              <div className="flex gap-2">
                                <button onClick={() => { const next = { ...permMap }; mods.forEach(m => { next[m] = true; }); setPermMap(next); }} className="px-2 py-1 text-xs border rounded bg-white hover:bg-gray-50">Select All</button>
                                <button onClick={() => { const next = { ...permMap }; mods.forEach(m => { next[m] = false; }); setPermMap(next); }} className="px-2 py-1 text-xs border rounded bg-white hover:bg-gray-50">Select None</button>
                              </div>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                            {mods.map((mod) => (
                              <div key={mod} className="p-3 border rounded-lg bg-white shadow-sm flex items-center justify-between hover:shadow transition">
                                <div className="text-gray-800 text-sm font-medium truncate" title={mod}>{mod}</div>
                                <input
                                  type="checkbox"
                                  className="w-5 h-5 accent-blue-600"
                                  disabled={permLoading || !hasManageConfig}
                                  checked={!!permMap[mod]}
                                  onChange={() => toggleModule(mod)}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="p-2 sm:p-4 rounded-lg bg-white shadow-lg w-full max-w-md sm:max-w-lg">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800 mb-2 sm:mb-4">
              {selectedRole ? 'Edit Role' : 'Add Role'}
            </h2>
            <div className="mb-2 sm:mb-3">
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Role Name"
                className="w-full p-1 sm:p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              {formErrors.name && <p className="text-red-500 text-sm mt-1">{formErrors.name}</p>}
            </div>
            <div className="mb-2 sm:mb-3">
              <input
                type="text"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Description"
                className="w-full p-1 sm:p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex justify-end gap-1 sm:gap-2">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition font-medium"
              >
                Cancel
              </button>
              <button
                onClick={selectedRole ? handleUpdateRole : handleAddRole}
                className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition font-medium"
              >
                {selectedRole ? 'Update' : 'Add'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* No modal; permissions shown inline per role card */}
    </div>
  );
};

export default ManageRoles;