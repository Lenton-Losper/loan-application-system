import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import {
  IdCard,
  Briefcase,
  Banknote
} from 'lucide-react';

const SectionTitle = ({ icon, title }) => (
  <div className="flex items-center gap-2 mb-2 border-b-2 border-blue-200 pb-1">
    <span className="text-blue-700">{icon}</span>
    <span className="text-lg font-semibold text-blue-800">{title}</span>
  </div>
);

const InfoRow = ({ label, value }) => (
  <div className="flex gap-2 py-1">
    <span className="font-medium text-gray-700 w-40">{label}:</span>
    <span className="text-gray-900">{value || '-'}</span>
  </div>
);

const ClientProfile = () => {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionType, setActionType] = useState('info');

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem('token');
  const res = await axios.get(apiUrl('/api/clients/my-profile'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        setProfile(res.data);
        setError('');
      } catch (err) {
        setError('Could not fetch profile.');
      }
    };
    fetchProfile();
  }, []);

  const getMessageClass = () => {
    switch (actionType) {
      case 'success':
        return 'bg-green-50 text-green-800 border-green-200';
      case 'error':
        return 'bg-red-50 text-red-800 border-red-200';
      case 'warning':
        return 'bg-yellow-50 text-yellow-800 border-yellow-200';
      default:
        return 'bg-blue-50 text-blue-800 border-blue-200';
    }
  };

  if (error) {
    return <div className="p-4 text-red-600">{error}</div>;
  }

  if (!profile) {
    return <div className="p-4">Loading...</div>;
  }

  const { personal_info, occupation_info, bank_info } = profile;

  return (
    <div className="max-w-full min-h-screen bg-gray-50">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Client Profile
      </h1>

      {/* Stats Section */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-blue-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-blue-700">{personal_info.full_name}</span>
          <span className="text-sm text-gray-600 mb-2">Full Name</span>
        </div>
        <div className="bg-green-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-green-700">{personal_info.phone_number}</span>
          <span className="text-sm text-gray-600 mb-2">Phone Number</span>
        </div>
        <div className="bg-yellow-50 rounded-lg shadow p-4 flex flex-col items-center">
          <span className="text-lg font-bold text-yellow-700">{personal_info.id_passport_no}</span>
          <span className="text-sm text-gray-600 mb-2">ID/Passport No</span>
        </div>
      </div>

      {actionMessage && (
        <div className={`mb-2 p-3 rounded border flex items-center justify-between ${getMessageClass()}`}>
          <span>{actionMessage}</span>
          <button
            onClick={() => setActionMessage('')}
            className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
            aria-label="Close"
            title="Close"
          >
            &times;
          </button>
        </div>
      )}

      {/* Personal Information Section */}
      <div className="mb-8 bg-white rounded shadow p-6">
        <SectionTitle icon={<IdCard size={22} />} title="Personal Information" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 mt-2">
          <InfoRow label="Full Name" value={personal_info.full_name} />
          <InfoRow label="ID/Passport No" value={personal_info.id_passport_no} />
          <InfoRow label="Postal Address" value={personal_info.postal_address} />
          <InfoRow label="ERF No" value={personal_info.erf_no} />
          <InfoRow label="Location/Suburb" value={personal_info.suburb} />
          <InfoRow label="City/Town" value={personal_info.city} />
          <InfoRow label="Country" value={personal_info.country} />
          <InfoRow label="Residential Address" value={personal_info.residential_address} />
          <InfoRow label="Phone Number" value={personal_info.phone_number} />
          <InfoRow label="Marital Status" value={personal_info.marital_status} />
          <InfoRow label="Gender" value={personal_info.gender} />
        </div>
      </div>

      {/* Occupation Information Section */}
      <div className="mb-8 bg-white rounded shadow p-6">
        <SectionTitle icon={<Briefcase size={22} />} title="Occupation Information" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 mt-2">
          <InfoRow label="Occupation" value={occupation_info.occupation} />
          <InfoRow label="Employer Name" value={occupation_info.employer_name} />
          <InfoRow label="Employer Phone" value={occupation_info.employer_phone} />
          <InfoRow label="Employer Address" value={occupation_info.employer_address} />
          <InfoRow label="Payslip Number" value={occupation_info.payslip_number} />
        </div>
      </div>

      {/* Bank Information Section */}
      <div className="bg-white rounded shadow p-6">
        <SectionTitle icon={<Banknote size={22} />} title="Bank Information" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 mt-2">
          <InfoRow label="Bank Name" value={bank_info.bank_name} />
          <InfoRow label="Branch Code" value={bank_info.branch_code} />
          <InfoRow label="Account Number" value={bank_info.account_number} />
          <InfoRow label="Account Type" value={bank_info.account_type} />
        </div>
      </div>
    </div>
  );
};

export default ClientProfile;