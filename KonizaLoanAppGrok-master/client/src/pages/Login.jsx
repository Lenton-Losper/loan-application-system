import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { apiUrl } from '../config/api';
import { AuthContext } from '../context/AuthContext';
import { getCompanyConfigCached } from '../utils/invoiceUtils';

const Login = () => {
  const { setUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [twoFAStage, setTwoFAStage] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [logoUrl, setLogoUrl] = useState(apiUrl('/api/company-config/logo'));
  const [placeholderEmail, setPlaceholderEmail] = useState('user@example.com');
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    let timer;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    (async () => {
      try {
        const cfg = await getCompanyConfigCached();
        if (cfg?.updated_at) setLogoUrl(`${apiUrl('/api/company-config/logo')}?v=${new Date(cfg.updated_at).getTime()}`);
        if (cfg?.email && cfg.email.includes('@')) {
          const domain = cfg.email.split('@')[1];
          setPlaceholderEmail(`user@${domain}`);
        }
      } catch {}
    })();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await axios.post(apiUrl('/api/auth/login'), { email, password });
      if (res.data.twofaRequired) {
        setTwoFAStage(true);
        setCountdown(600); // Start 10-minute countdown for code expiry
      } else if (res.data.token) {
        handleSuccessfulLogin(res.data);
      } else {
        setError('Unexpected response.');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await axios.post(apiUrl('/api/auth/verify-2fa'), { email, code });
      handleSuccessfulLogin(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError(null);
    try {
      await axios.post(apiUrl('/api/auth/resend-2fa'), { email });
      setCountdown(600); // Restart 10-minute countdown
    } catch (e) {
      setError('Failed to resend code.');
    }
  };

  const handleBackToLogin = () => {
    setTwoFAStage(false);
    setCode('');
    setError(null);
    setCountdown(0);
    setPassword(''); // For security
  };

  const handleSuccessfulLogin = (data) => {
    localStorage.setItem('token', data.token);
    const userData = {
      id: data.id,
      roleId: data.roleId,
      mustChangePassword: data.mustChangePassword || false,
      email: data.email,
      permissions: data.permissions || []
    };
    setUser(userData);
    navigate(userData.mustChangePassword ? '/change-password' : (userData.permissions.includes('SignDocuments') || userData.permissions.includes('ViewProfile') || userData.permissions.includes('ClientDashboard') ? '/dashboard' : '/admin'));
  };

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds < 10 ? '0' : ''}${remainingSeconds}`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-100 to-indigo-200 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 space-y-6">
        <div className="flex justify-center mb-4">
          <img src={logoUrl} alt="Company" className="h-16 object-contain" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = `${window.location.origin}/company-logo.svg`; }} />
        </div>
        <h2 className="text-center text-2xl font-bold text-gray-800">
          {twoFAStage ? 'Enter Verification Code' : 'Sign in to your account'}
        </h2>
        
        {!twoFAStage ? (
          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                placeholder={placeholderEmail}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-60 transition-transform transform hover:scale-105"
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-6">
            <p className="text-center text-gray-600">
              A code has been sent to your email. It will expire in{' '}
              <span className="font-semibold text-gray-800">{formatTime(countdown)}</span>.
            </p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Verification Code</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 tracking-widest text-center text-lg font-semibold"
                placeholder="123 456"
              />
            </div>
            <div className="flex justify-between items-center text-sm">
              <button 
                type="button" 
                onClick={handleBackToLogin} 
                className="text-gray-600 hover:underline"
              >
                &larr; Back to Login
              </button>
              <button 
                type="button" 
                onClick={handleResendCode} 
                className="text-blue-600 hover:underline"
              >
                Resend code
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-60 transition-transform transform hover:scale-105"
            >
              {loading ? 'Verifying…' : 'Verify code'}
            </button>
          </form>
        )}

        {error && <div className="mt-4 text-sm text-red-600 text-center p-3 bg-red-50 rounded-lg">{error}</div>}

        <div className="mt-6 text-center text-sm">
          <a href="/forgot-password" className="text-blue-600 hover:underline">Forgot password?</a>
        </div>
      </div>
    </div>
  );
};

export default Login;
