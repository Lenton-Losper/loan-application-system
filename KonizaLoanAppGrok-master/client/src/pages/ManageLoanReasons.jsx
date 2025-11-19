import React, { useEffect, useMemo, useState, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import { AuthContext } from '../context/AuthContext';

const ManageLoanReasons = () => {
  const { user } = useContext(AuthContext);
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canView = perms.includes('LoanReason.View') || perms.includes('ManageConfig');
  const canCreate = perms.includes('LoanReason.Create') || perms.includes('ManageConfig');
  const canEdit = perms.includes('LoanReason.Edit') || perms.includes('ManageConfig');
  const canToggle = perms.includes('LoanReason.Toggle') || perms.includes('ManageConfig');

  const [reasons, setReasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', description: '', is_active: true });
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    const fetchReasons = async () => {
      setLoading(true);
      setError('');
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl('/api/loan-reasons?all=1'), {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = Array.isArray(res.data) ? res.data : [];
        setReasons(data);
      } catch (e) {
        setError(e?.response?.data?.error || 'Failed to load loan reasons');
      } finally {
        setLoading(false);
      }
    };
    if (canView) fetchReasons();
  }, []);

  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get(apiUrl('/api/loan-reasons?all=1'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      setReasons(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setError(e?.response?.data?.error || 'Failed to load loan reasons');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!canCreate && !canEdit) { setError('You do not have permission to save changes.'); return; }
    try {
      if (editingId) {
        if (!canEdit) { setError('You do not have permission to edit.'); return; }
        await axios.put(apiUrl(`/api/loan-reasons/${editingId}`), form, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        if (!canCreate) { setError('You do not have permission to create.'); return; }
        await axios.post(apiUrl('/api/loan-reasons'), form, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      setForm({ name: '', description: '', is_active: true });
      setEditingId(null);
      refresh();
    } catch (e) {
      setError(e?.response?.data?.error || 'Failed to save reason');
    }
  };

  const startEdit = (r) => {
    setEditingId(r.id);
    setForm({ name: r.name || '', description: r.description || '', is_active: !!r.is_active });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm({ name: '', description: '', is_active: true });
  };

  const toggleActive = async (id) => {
    if (!canToggle) { setError('You do not have permission to toggle.'); return; }
    try {
      await axios.patch(apiUrl(`/api/loan-reasons/${id}/toggle`), {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      refresh();
    } catch (e) {
      setError(e?.response?.data?.error || 'Failed to toggle');
    }
  };

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">Loan Reasons</h1>

      {error && (
        <div className="p-2 rounded-lg mb-3 bg-red-100 text-red-700">{error}</div>
      )}

      <div className="p-3 rounded-lg bg-white shadow-md">
        {/* Add/Edit form */}
        <form onSubmit={onSubmit} className="mb-4 grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
          <div className="md:col-span-1">
            <label className="block text-xs text-gray-600 mb-1">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full border rounded px-2 py-1"
              placeholder="e.g., Education"
              required
              disabled={!canCreate && !editingId}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs text-gray-600 mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full border rounded px-2 py-1"
              placeholder="Optional description"
              disabled={!canCreate && !editingId}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-600">Active</label>
            <input
              type="checkbox"
              checked={!!form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              disabled={!canCreate && !editingId}
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-3 py-1 bg-blue-600 text-white rounded" disabled={!(editingId ? canEdit : canCreate)}>
              {editingId ? 'Update' : 'Add'}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="px-3 py-1 border rounded">
                Cancel
              </button>
            )}
          </div>
        </form>

        {loading ? (
          <div className="text-gray-600">Loading reasons…</div>
        ) : reasons.length === 0 ? (
          <div className="text-gray-600">No reasons found.</div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="overflow-x-auto hidden md:block">
              <table className="w-full text-left divide-y divide-gray-100">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Active</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {reasons.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-3 py-2 text-sm text-gray-800">{r.id}</td>
                    <td className="px-3 py-2 text-sm font-medium text-gray-900">{r.name}</td>
                    <td className="px-3 py-2 text-sm text-gray-700">{r.description || '-'}</td>
                    <td className="px-3 py-2 text-sm">
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${r.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                        {r.is_active ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-sm">
                      <div className="flex gap-2">
                        {canEdit && (
                        <button
                          type="button"
                          onClick={() => startEdit(r)}
                          className="px-2 py-1 border rounded hover:bg-blue-50 text-blue-700"
                        >
                          Edit
                        </button>
                        )}
                        {canToggle && (
                        <button
                          type="button"
                          onClick={() => toggleActive(r.id)}
                          className={`px-2 py-1 border rounded ${r.is_active ? 'hover:bg-red-50 text-red-700' : 'hover:bg-green-50 text-green-700'}`}
                        >
                          {r.is_active ? 'Disable' : 'Enable'}
                        </button>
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
              {reasons.map((r) => (
                <div key={r.id} className={`p-4 rounded-lg shadow bg-white border-l-4 ${r.is_active ? 'border-green-500' : 'border-gray-400'}`}>
                  <div className="flex justify-between items-center mb-1">
                    <div className="font-semibold">{r.name}</div>
                    <span className={`px-2 py-1 rounded-full text-xs font-semibold ${r.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>{r.is_active ? 'Active' : 'Inactive'}</span>
                  </div>
                  <div className="text-sm text-gray-700 mb-3">{r.description || '-'}</div>
                  <div className="flex gap-2">
                    {canEdit && (
                      <button type="button" onClick={() => startEdit(r)} className="px-3 py-2 text-sm border rounded hover:bg-blue-50 text-blue-700">Edit</button>
                    )}
                    {canToggle && (
                      <button type="button" onClick={() => toggleActive(r.id)} className={`px-3 py-2 text-sm border rounded ${r.is_active ? 'hover:bg-red-50 text-red-700' : 'hover:bg-green-50 text-green-700'}`}>{r.is_active ? 'Disable' : 'Enable'}</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="text-xs text-gray-500 mt-3">Manage the reasons clients select when applying for a loan.</div>
    </div>
  );
};

export default ManageLoanReasons;
