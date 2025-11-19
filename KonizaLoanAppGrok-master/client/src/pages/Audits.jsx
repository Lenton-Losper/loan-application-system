import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import { AuthContext } from '../context/AuthContext';
import ResponsiveTable from '../components/ResponsiveTable';
import KpiCard from '../components/Admin/KpiCard';
import { auditsMetrics } from '../utils/adminMetrics';
import { exportToCsv } from '../utils/adminExport';

const PAGE_SIZE = 10;

const Audits = () => {
  const { user } = useContext(AuthContext);
  const [audits, setAudits] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [message, setMessage] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [modalContent, setModalContent] = useState('');

  useEffect(() => {
    const fetchAudits = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl('/api/audits?limit=1000'), {
          headers: { Authorization: `Bearer ${token}` }
        });
        // endpoint returns array in legacy mode; support both shapes
        const data = Array.isArray(res.data) ? res.data : (res.data.data || []);
        setAudits(data);
      } catch (err) {
        // Show server-provided message when available, otherwise the JS error
        setMessage(err.response?.data?.error || err.message || 'Failed to fetch audits');
      }
    };
    fetchAudits();
  }, []);

  const filteredAudits = audits.filter(a => {
    if (!searchTerm) return true;
    const hay = [a.action, a.entity_type, a.entity_id, a.user_id, typeof a.details === 'string' ? a.details : JSON.stringify(a.details || {})].join(' ').toLowerCase();
    return hay.includes(searchTerm.toLowerCase());
  });

  const totalPages = Math.max(1, Math.ceil(filteredAudits.length / PAGE_SIZE));
  const paginated = filteredAudits.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="max-w-full min-h-screen p-2 sm:p-4">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Audit Trail
      </h1>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-3 mb-2">
        {(() => { 
          const m = auditsMetrics(audits); 
          const freq = audits.reduce((acc,a)=>{const k=a.action||'Unknown'; acc[k]=(acc[k]||0)+1; return acc;},{});
          const top = Object.entries(freq).sort((a,b)=>b[1]-a[1])[0]?.[0] || '-';
          return (
          <>
            <KpiCard label="Total Events" value={m.total} color="gray" />
            <KpiCard label="Today" value={m.today} color={m.today>0?'green':'gray'} />
            <KpiCard label="Active Users" value={m.uniqueUsers} color="blue" />
            <KpiCard label="Top Action" value={top} color="amber" />
          </>
        ); })()}
      </div>

      {message && <div className="p-2 rounded-lg mb-2 bg-red-100 text-red-700">{message}</div>}

      {/* Search (left) + Pagination (right) row to match ManageClients layout */}
      <div className="mb-4 flex flex-col sm:flex-row justify-between items-center gap-2">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Search audits..."
            value={searchTerm}
            onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
            className="p-2 border border-gray-300 rounded-lg w-full sm:w-[420px] focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={() => exportToCsv('audit_trail.csv', filteredAudits.map(a=>({
              ID: a.id,
              Time: a.created_at,
              User: a.user_id,
              Action: a.action,
              EntityType: a.entity_type,
              EntityId: a.entity_id,
              Details: typeof a.details==='string'?a.details:JSON.stringify(a.details||{})
            })))}
            className="px-3 py-2 border border-gray-300 rounded bg-white hover:bg-gray-50"
          >
            Export CSV
          </button>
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
            <span className="px-3 py-1 border border-gray-300 bg-blue-50 rounded text-blue-700 font-semibold">Page {currentPage} of {totalPages}</span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Next"
            >
              ›
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages}
              className="px-2 py-1 rounded-r-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Last"
            >
              »
            </button>
          </div>
        </div>
      </div>

      {/* Responsive table using shared ResponsiveTable for consistent look */}
      <div className="p-2 rounded-lg bg-white shadow-md">
        <ResponsiveTable
          data={paginated.map(a => ({
            id: a.id,
            time: a.created_at ? new Date(a.created_at).toLocaleString() : '-',
            user: a.user_id || '-',
            action: a.action || '-',
            entity: a.entity_type ? `${a.entity_type}#${a.entity_id || ''}` : '-',
            details: a.details ? (typeof a.details === 'string' ? a.details : JSON.stringify(a.details)) : '-',
            raw: a
          }))}
          columns={[
            { field: 'time', header: 'Time' },
            { field: 'user', header: 'User' },
            { field: 'action', header: 'Action' },
            { field: 'entity', header: 'Entity' },
            {
              field: 'details',
              header: 'Details',
              formatter: (value, row) => {
                const full = row.raw.details ? (typeof row.raw.details === 'string' ? row.raw.details : JSON.stringify(row.raw.details, null, 2)) : '';
                const preview = full.length > 120 ? `${full.slice(0, 120)}...` : full;
                return (
                  <div>
                    <pre className="whitespace-pre-wrap text-sm">{preview || '-'}</pre>
                    {full.length > 120 && (
                      <button onClick={() => { setModalContent(full); setShowModal(true); }} className="text-blue-600 text-sm mt-1 underline">Read more</button>
                    )}
                  </div>
                );
              }
            }
          ]}
          keyField="id"
          isLoading={false}
          emptyMessage="No results found."
          onRowClick={(row) => { setModalContent(row.raw.details ? (typeof row.raw.details === 'string' ? row.raw.details : JSON.stringify(row.raw.details, null, 2)) : ''); setShowModal(true); }}
          headerClassName="bg-gray-50"
          rowClassName={(row, idx) => idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
        />
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-4">
        {paginated.length === 0 ? (
          <div className="p-4 bg-white rounded-lg shadow text-center text-gray-500">No results found.</div>
        ) : (
          paginated.map((a) => {
            const full = a.details ? (typeof a.details === 'string' ? a.details : JSON.stringify(a.details, null, 2)) : '';
            const preview = full.length > 120 ? `${full.slice(0, 120)}...` : full;
            return (
              <div key={a.id} className="bg-white rounded-lg shadow p-4">
                <div className="flex justify-between items-start mb-2">
                  <div className="text-sm text-gray-500">{a.created_at ? new Date(a.created_at).toLocaleString() : '-'}</div>
                  <div className="text-xs text-gray-500">{a.user_id || '-'}</div>
                </div>
                <div className="mb-2">
                  <div className="text-xs text-gray-500">Action</div>
                  <div className="font-medium">{a.action || '-'}</div>
                </div>
                <div className="mb-2">
                  <div className="text-xs text-gray-500">Entity</div>
                  <div className="font-medium">{a.entity_type ? `${a.entity_type}#${a.entity_id || ''}` : '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">Details</div>
                  <div className="text-sm whitespace-pre-wrap">{preview || '-'}</div>
                  {full.length > 120 && (
                    <button onClick={() => { setModalContent(full); setShowModal(true); }} className="text-blue-600 text-sm mt-1 underline">Read more</button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

  {/* Bottom pagination removed - top pagination used */}

      {/* Details Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-2xl p-6">
            <div className="flex items-start justify-between mb-4">
              <h3 className="text-lg font-semibold">Audit Details</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-500">Close</button>
            </div>
            <div className="overflow-auto max-h-[60vh]">
              <pre className="whitespace-pre-wrap text-sm">{modalContent}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Audits;
