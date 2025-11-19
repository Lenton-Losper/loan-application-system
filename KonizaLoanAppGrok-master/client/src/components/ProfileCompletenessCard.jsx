import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { apiUrl } from '../config/api';

const requiredFields = {
  personal_info: ['first_name', 'last_name', 'id_passport_no', 'email', 'phone_number', 'residential_address'],
  occupation_info: ['occupation', 'employer_name', 'payslip_number'],
  bank_info: ['bank_name', 'account_number', 'branch_code', 'account_type']
};

function computeCompleteness(profile) {
  if (!profile) return { total: 0, filled: 0, percent: 0, missing: [] };
  let total = 0;
  let filled = 0;
  const missing = [];

  Object.entries(requiredFields).forEach(([section, fields]) => {
    const data = profile[section] || {};
    fields.forEach(f => {
      total += 1;
      const val = data[f];
      const ok = val !== undefined && val !== null && String(val).trim().length > 0;
      if (ok) filled += 1; else missing.push(`${section}.${f}`);
    });
  });
  const percent = total ? Math.round((filled / total) * 100) : 0;
  return { total, filled, percent, missing };
}

const ProfileCompletenessCard = ({ className = '' }) => {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl('/api/clients/my-profile'), { headers: { Authorization: `Bearer ${token}` } });
        setProfile(res.data);
        setError('');
      } catch (e) {
        setError('Failed to load profile');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  const { percent, missing } = computeCompleteness(profile || {});

  return (
    <div className={`bg-white border border-gray-200 rounded-lg p-4 shadow-sm ${className}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-base font-semibold text-gray-800">Profile Completeness</h3>
        <Link to="/client/profile" className="text-sm text-blue-600 hover:underline">Edit</Link>
      </div>
      {loading ? (
        <div className="h-3 bg-gray-100 rounded animate-pulse" />
      ) : error ? (
        <div className="text-sm text-red-600">{error}</div>
      ) : (
        <>
          <div className="w-full bg-gray-100 rounded h-3 overflow-hidden">
            <div className="h-3 bg-blue-600" style={{ width: `${percent}%` }} />
          </div>
          <div className="mt-2 text-sm text-gray-600">{percent}% complete</div>
          {missing.length > 0 && (
            <div className="mt-2 text-xs text-gray-500">Missing: {missing.slice(0, 4).join(', ')}{missing.length > 4 ? '…' : ''}</div>
          )}
        </>
      )}
    </div>
  );
};

export default ProfileCompletenessCard;
