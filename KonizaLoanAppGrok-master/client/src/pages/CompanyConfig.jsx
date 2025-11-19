import React, { useEffect, useMemo, useState, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import Button from '../components/UI/Button';
import PhoneInput from '../components/UI/PhoneInput';
import BankInfoForm from '../components/Forms/BankInfoForm';
import { AuthContext } from '../context/AuthContext';

const CompanyConfig = () => {
  const { user } = useContext(AuthContext);
  const canEdit = useMemo(() => {
    const perms = Array.isArray(user?.permissions) ? user.permissions : [];
    return perms.includes('ManageConfig') || perms.includes('CompanyConfig');
  }, [user]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [logoPreview, setLogoPreview] = useState('');
  const [form, setForm] = useState({
    companyName: '',
    address: '',
    phoneNumber: '',
    email: '',
    bank_name: '',
    branch_code: '',
    account_number: '',
    account_type: ''
  });
  const [logoFile, setLogoFile] = useState(null);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await axios.get(apiUrl('/api/company-config'));
        const cfg = res.data || {};
        setForm({
          companyName: cfg.company_name || '',
          address: cfg.address || '',
          phoneNumber: cfg.phone_number || '',
          email: cfg.email || '',
          bank_name: cfg.bank_name || '',
          branch_code: cfg.branch_code || '',
          account_number: cfg.account_number || '',
          account_type: cfg.account_type || ''
        });
        // Compute a viewable URL for the stored logo
        // Always point preview to the logo endpoint; it will 404 if none
        setLogoPreview(apiUrl('/api/company-config/logo'));
        setMessage('');
        setLoading(false);
      } catch (err) {
        setMessage('Failed to load company configuration');
        setMessageType('error');
        setLoading(false);
      }
    };
    fetchConfig();
  }, []);

  const getMsgClass = () => {
    switch (messageType) {
      case 'success': return 'bg-green-50 text-green-800 border-green-200';
      case 'error': return 'bg-red-50 text-red-800 border-red-200';
      case 'warning': return 'bg-yellow-50 text-yellow-800 border-yellow-200';
      default: return 'bg-blue-50 text-blue-800 border-blue-200';
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setLogoFile(file || null);
    if (file) {
      const reader = new FileReader();
      reader.onload = () => setLogoPreview(String(reader.result || ''));
      reader.readAsDataURL(file);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setMessage('');
    try {
      const fd = new FormData();
      fd.append('companyName', form.companyName);
      fd.append('address', form.address);
      fd.append('phoneNumber', form.phoneNumber);
      fd.append('email', form.email);
      // Bank details
      fd.append('bank_name', form.bank_name);
      fd.append('branch_code', form.branch_code);
      fd.append('account_number', form.account_number);
      fd.append('account_type', form.account_type);
      if (logoFile) fd.append('logo', logoFile);

      await axios.put(apiUrl('/api/company-config'), fd, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setMessage('Company configuration saved');
      setMessageType('success');
    } catch (err) {
      setMessage(err.response?.data?.error || 'Failed to save company configuration');
      setMessageType('error');
    }
    setSaving(false);
  };

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Company Configuration
      </h1>

      {message && (
        <div className={`mb-3 p-3 rounded border flex items-center justify-between ${getMsgClass()}`}>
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

      {loading ? (
        <div className="p-4 text-blue-700">Loading company details…</div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Left: Identity & Contacts */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
              <div className="flex items-center mb-4 pb-2 border-b border-gray-100">
                <svg className="w-6 h-6 text-blue-600 mr-2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 7l9-4 9 4-9 4-9-4z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 10l-9 4-9-4m18 0v6l-9 4-9-4v-6" />
                </svg>
                <h2 className="text-lg font-semibold text-blue-800">Company Details</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Company Name</label>
                  <input
                    name="companyName"
                    value={form.companyName}
                    onChange={handleChange}
                    required
                    className="border p-2 rounded w-full"
                    placeholder="Company Name"
                  />
                </div>
                <div>
                  <PhoneInput
                    label="Phone Number"
                    value={form.phoneNumber}
                    onChange={(combined) => setForm(prev => ({ ...prev, phoneNumber: combined }))}
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                  <input
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    required
                    className="border p-2 rounded w-full"
                    placeholder="Physical or postal address"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    required
                    className="border p-2 rounded w-full"
                    placeholder="info@company.com"
                  />
                </div>
              </div>
            </div>

            {/* Use the same BankInfoForm used by Add Client modal for identical format and dropdown items */}
            <BankInfoForm
              formData={form}
              setFormData={(next) => setForm(next)}
              formErrors={{}}
              readOnly={false}
            />
          </div>

          {/* Right: Logo */}
          <div className="space-y-4">
            <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
              <div className="flex items-center mb-4 pb-2 border-b border-gray-100">
                <svg className="w-6 h-6 text-purple-600 mr-2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M3 12h18M3 17h18" />
                </svg>
                <h2 className="text-lg font-semibold text-purple-800">Branding</h2>
              </div>
              <div className="space-y-3">
                {logoPreview ? (
                  <img src={logoPreview} alt="Company Logo" className="max-h-24 object-contain" />
                ) : (
                  <div className="h-24 flex items-center justify-center bg-gray-50 text-gray-400 border rounded">No logo</div>
                )}
                <input type="file" accept="image/*" onChange={handleFileChange} className="w-full" />
                <p className="text-xs text-gray-500">Accepted: PNG, JPG, GIF, SVG</p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="md" disabled={!canEdit || saving}>
                {saving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default CompanyConfig;