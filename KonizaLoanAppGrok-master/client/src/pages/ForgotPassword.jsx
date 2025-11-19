import React, { useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { apiUrl } from '../config/api';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus(null);
    try {
      await axios.post(apiUrl('/api/auth/forgot-password'), { email });
      setStatus({ ok: true, msg: 'If an account exists, a reset link has been sent.' });
    } catch (e) {
      setStatus({ ok: false, msg: e?.response?.data?.error || 'Request failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-lg shadow p-6">
        <h2 className="text-center text-xl font-semibold text-gray-800 mb-4">Forgot your password?</h2>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-700 mb-1">Email</label>
            <input type="email" value={email} onChange={e=>setEmail(e.target.value)} required className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="you@example.com" />
          </div>
          <button type="submit" disabled={loading} className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-60">{loading ? 'Sending…' : 'Send reset link'}</button>
          <div className="text-center text-sm">
            <Link to="/login" className="text-blue-600 hover:underline">Back to login</Link>
          </div>
        </form>
        {status && (
          <div className={`mt-4 text-sm text-center ${status.ok ? 'text-green-600' : 'text-red-600'}`}>{status.msg}</div>
        )}
      </div>
    </div>
  );
};

export default ForgotPassword;
