import React, { useEffect, useMemo, useState, useContext } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { apiUrl } from '../config/api';
import KpiCard from '../components/Admin/KpiCard';
import { exportToCsv } from '../utils/adminExport';
import { AuthContext } from '../context/AuthContext';

const AssignPermission = () => {
  const navigate = useNavigate();
  const { roleId: routeRoleId } = useParams();
  const { user } = useContext(AuthContext);
  const canManage = Array.isArray(user?.permissions) && user.permissions.includes('ManageConfig');
  const [roles, setRoles] = useState([]);
  const [roleId, setRoleId] = useState(routeRoleId || '');
  const [modules, setModules] = useState([]); // [string]
  const [permMap, setPermMap] = useState({}); // { module: boolean }
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newModuleName, setNewModuleName] = useState('');

  // Metrics
  const metrics = useMemo(() => {
    const totalModules = modules.length;
    const assignedCount = Object.values(permMap).filter(Boolean).length;
    return {
      totalRoles: roles.length,
      totalModules,
      assignedCount,
      unassignedCount: Math.max(0, totalModules - assignedCount),
    };
  }, [roles.length, modules, permMap]);

  // Load roles and modules
  useEffect(() => {
    const token = localStorage.getItem('token');
    const headers = { Authorization: `Bearer ${token}` };
    (async () => {
      try {
        const [rRes, mRes] = await Promise.all([
          axios.get(apiUrl('/api/roles'), { headers }),
          axios.get(apiUrl('/api/permissions/modules'), { headers }),
        ]);
        setRoles(rRes.data);
        setModules(mRes.data);
      } catch (e) {
        setMessage('Failed to load roles/modules');
      }
    })();
  }, []);

  // Load permissions for selected role
  useEffect(() => {
    if (!roleId) { setPermMap({}); return; }
    const token = localStorage.getItem('token');
    const headers = { Authorization: `Bearer ${token}` };
    setLoading(true);
    axios.get(apiUrl(`/api/permissions/role/${roleId}`), { headers })
      .then(res => setPermMap(res.data || {}))
      .catch(() => setMessage('Failed to fetch role permissions'))
      .finally(() => setLoading(false));
  }, [roleId]);

  // Handlers
  const toggleModule = (mod) => {
    setPermMap(prev => ({ ...prev, [mod]: !prev[mod] }));
  };
  const setAll = (value) => {
    const next = {};
    modules.forEach(m => { next[m] = !!value; });
    setPermMap(next);
  };
  const handleSave = async () => {
    if (!roleId) return;
    try {
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/permissions/role/${roleId}`), { permissions: permMap }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessage('Permissions updated');
    } catch (e) {
      setMessage(e.response?.data?.error || 'Failed to update permissions');
    }
  };
  const handleExport = () => {
    if (!roleId) return;
    const rows = modules.map(m => ({ Module: m, Assigned: permMap[m] ? 'Yes' : 'No' }));
    exportToCsv(`role_${roleId}_permissions.csv`, rows);
  };
  const handleCreateModule = async () => {
    const mod = newModuleName.trim();
    if (!mod) { setMessage('Module name is required'); return; }
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      await axios.post(apiUrl('/api/permissions/create'), { module_name: mod }, { headers });
      // Refresh modules
      const mRes = await axios.get(apiUrl('/api/permissions/modules'), { headers });
      setModules(mRes.data);
      // extend map with new module default false
      setPermMap(prev => ({ ...prev, [mod]: prev?.[mod] ?? false }));
      setShowAddModal(false);
      setNewModuleName('');
      setMessage('Permission module created');
    } catch (e) {
      setMessage(e.response?.data?.error || 'Failed to create permission module');
    }
  };

  // Sync URL when selecting a role
  useEffect(() => {
    if (roleId) navigate(`/roles/${roleId}/permissions`, { replace: true });
  }, [roleId]);

  return (
    <div className="w-full min-h-screen p-2 sm:p-4">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Assign Permission to Role
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-3 mb-2">
        <KpiCard label="Total Roles" value={metrics.totalRoles} color="gray" />
        <KpiCard label="Modules" value={metrics.totalModules} color="blue" />
        <KpiCard label="Assigned (Role)" value={metrics.assignedCount} color="green" />
        <KpiCard label="Unassigned (Role)" value={metrics.unassignedCount} color={metrics.unassignedCount>0?'amber':'green'} />
      </div>

      <div className="mb-4 flex flex-wrap gap-2 items-center">
        <label className="font-semibold">Select Role:</label>
        <select
          value={roleId}
          onChange={e => setRoleId(e.target.value)}
          className="p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[220px]"
        >
          <option value="">-- Select Role --</option>
          {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        {roleId && canManage && (
          <>
            <button onClick={handleExport} className="px-3 py-2 border border-gray-300 rounded bg-white hover:bg-gray-50">Export CSV</button>
            <button onClick={() => setShowAddModal(true)} className="bg-green-600 text-white px-3 py-2 rounded font-medium">Add Permission</button>
            <button onClick={() => setAll(true)} className="px-3 py-2 border rounded bg-white hover:bg-gray-50">Select All</button>
            <button onClick={() => setAll(false)} className="px-3 py-2 border rounded bg-white hover:bg-gray-50">Select None</button>
            <button onClick={handleSave} className="bg-blue-600 text-white px-4 py-2 rounded font-semibold">Save Changes</button>
          </>
        )}
      </div>

      {message && <div className="mb-3 p-2 rounded bg-blue-50 text-blue-700">{message}</div>}

      {roleId && (
        <div className="bg-white rounded-lg shadow-md p-4">
          {/* Desktop table */}
          <div className="overflow-x-auto hidden md:block">
            <table className="w-full text-left border-separate border-spacing-y-1">
              <thead>
                <tr className="bg-gradient-to-r from-blue-100 to-blue-200 text-gray-700 rounded-lg">
                  <th className="p-2 font-semibold rounded-tl-lg">Module</th>
                  <th className="p-2 font-semibold rounded-tr-lg w-28">Access</th>
                </tr>
              </thead>
              <tbody>
                {modules.length === 0 && (
                  <tr>
                    <td colSpan={2} className="p-2 text-center text-gray-500">No modules defined.</td>
                  </tr>
                )}
                {modules.map((mod, idx) => (
                  <tr key={mod} className={`hover:bg-blue-50 transition duration-150 rounded-lg ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                    <td className="p-2 text-gray-800">{mod}</td>
                    <td className="p-2 text-center">
                      <input type="checkbox" className="w-5 h-5 accent-blue-600" disabled={loading || !canManage} checked={!!permMap[mod]} onChange={() => toggleModule(mod)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {modules.length === 0 ? (
              <div className="p-3 text-center text-gray-500 bg-white rounded-lg shadow">No modules defined.</div>
            ) : (
              modules.map((mod) => (
                <div key={mod} className="p-3 rounded-lg shadow bg-white border-l-4 border-blue-500 flex items-center justify-between">
                  <div className="text-sm font-medium text-gray-800 mr-3 break-words">{mod}</div>
                  <label className="flex items-center gap-2">
                    <span className="text-xs text-gray-600">Access</span>
                    <input
                      type="checkbox"
                      className="w-5 h-5 accent-blue-600"
                      disabled={loading || !canManage}
                      checked={!!permMap[mod]}
                      onChange={() => toggleModule(mod)}
                    />
                  </label>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {showAddModal && canManage && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6">
            <h3 className="text-lg font-semibold mb-3">Add Permission Module</h3>
            <input
              value={newModuleName}
              onChange={e => setNewModuleName(e.target.value)}
              placeholder="Module name (e.g. ManagePermissions)"
              className="w-full p-2 border border-gray-300 rounded mb-3"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setShowAddModal(false); setNewModuleName(''); }}
                className="px-3 py-2 rounded border"
                type="button"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateModule}
                className="px-3 py-2 rounded bg-blue-600 text-white"
                type="button"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssignPermission;