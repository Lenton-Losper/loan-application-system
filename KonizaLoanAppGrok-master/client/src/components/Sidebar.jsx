import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { getCompanyConfigCached } from '../utils/invoiceUtils';
import {
  Menu,
  X,
  Home,
  UserPlus,
  FileSignature,
  Shield,
  Settings,
  LogOut,
  Users,
  UserCheck,
  User,
  IdCard,
  Percent,
  CreditCard,
  List
} from 'lucide-react';

  const Sidebar = ({ onCloseMobile }) => {
    const { user, logout: contextLogout } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  
  const handleLinkClick = () => {
    // Close mobile sidebar when clicking a link (if on mobile)
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

    const handleLogout = () => {
      contextLogout?.('manual');
      navigate('/login');
      if (onCloseMobile) {
        onCloseMobile();
      }
    };

  const links = [
    // Dashboard visible to all authenticated users
    { to: '/dashboard', label: 'Dashboard', icon: <Home size={18} /> },
    // Place key management items right after dashboard
    { to: '/manage-clients', label: 'Manage Clients', permission: 'ManageClients', icon: <User size={18} /> },
    { to: '/manage-loans', label: 'Manage Loans', permission: 'ManageLoans', icon: <CreditCard size={18} /> },
    // Rest of client-facing items
    { to: '/client/profile', label: 'My Profile', permission: 'ViewProfile', icon: <IdCard size={18} /> },
    { to: '/client-form', label: 'Client Onboarding', permission: 'ClientOnboarding', icon: <UserPlus size={18} /> },
    { to: '/loan-application', label: 'Loan Application', permission: 'SignDocuments', icon: <FileSignature size={18} /> },
    { to: '/my-loans', label: 'My Loans', permission: 'SignDocuments', icon: <CreditCard size={18} /> },
    { to: '/client-contracts', label: 'Contracts', permission: 'SignDocuments', icon: <FileSignature size={18} /> }, // Renamed from 'Loan Contracts'
    // Admin/config items
    { to: '/company-config', label: 'Company Config', permission: ['CompanyConfig', 'ManageConfig'], icon: <Settings size={18} /> },
    { to: '/manage-users', label: 'Manage Users', permission: 'ManageUsers', icon: <Users size={18} /> },
    { to: '/manage-roles', label: 'Manage Roles', permission: 'ManageConfig', icon: <UserCheck size={18} /> },
    { to: '/manage-interest-rates', label: 'Interest Rates', permission: 'ManageConfig', icon: <Percent size={18} /> },
  { to: '/manage-loan-reasons', label: 'Loan Reasons', permission: ['LoanReason.View','LoanReason.Create','LoanReason.Edit','LoanReason.Toggle','ManageConfig'], icon: <List size={18} /> },
    { to: '/manage-loan-contracts', label: 'Contracts', permission: 'ManageLoans', icon: <FileSignature size={18} /> }, // Renamed from 'Loan Contracts'
    { to: '/audits', label: 'Audit Trail', permission: 'Audits', icon: <Shield size={18} /> },
  ];

  const [companyName, setCompanyName] = useState('');
  useEffect(() => {
    (async () => {
      try { const cfg = await getCompanyConfigCached(); setCompanyName(cfg?.company_name || 'Company'); } catch {}
    })();
  }, []);

  return (
    <div className={`h-screen bg-white text-gray-700 flex flex-col transition-all duration-300 ${collapsed ? 'w-16' : 'w-64'} overflow-hidden border-r border-gray-100`}>
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        {!collapsed && (
          <h1 className="font-bold text-blue-600 text-base sm:text-lg truncate">
            {companyName || 'Company'}
          </h1>
        )}
        <div className="flex items-center">
          {/* Mobile close button (X) */}
          {onCloseMobile && (
            <button 
              onClick={onCloseMobile}
              className="mr-2 lg:hidden p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors duration-200 min-w-10 min-h-10 flex items-center justify-center"
              aria-label="Close sidebar"
            >
              <X size={24} />
            </button>
          )}
          {/* Toggle collapse button */}
          <button 
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:block text-gray-500 hover:text-gray-700"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <Menu size={18} /> : <X size={18} />}
          </button>
        </div>
      </div>
      {user && (
        <div className="flex items-center gap-2 p-4 border-b border-gray-100 bg-gray-50">
          <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center">
            <User size={16} className="text-blue-600" />
          </div>
          {!collapsed && <span className="font-medium text-sm truncate">{user.email}</span>}
        </div>
      )}
      <nav className="flex-1 py-4 px-2 space-y-0.5">
        {links
          .filter(link => {
            if (!user) return false;
            if (!link.permission) return true;
            const perms = Array.isArray(user.permissions) ? user.permissions : [];
            // Support single permission string or array of acceptable permissions
            if (Array.isArray(link.permission)) {
              return link.permission.some(p => perms.includes(p));
            }
            return perms.includes(link.permission);
          })
          .map((link, index) => {
            const isActive = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={handleLinkClick}
                title={collapsed ? link.label : ''}
                className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm ${
                  isActive 
                    ? 'bg-blue-50 text-blue-600 font-medium' 
                    : 'hover:bg-gray-50 text-gray-600 hover:text-gray-900'
                }`}
              >
                <span className={isActive ? 'text-blue-600' : 'text-gray-400'}>{link.icon}</span>
                {!collapsed && <span className="truncate">{link.label}</span>}
              </Link>
            );
          })}
        {user && (
          <div className="pt-4 mt-4 border-t border-gray-100">
              <button
                onClick={handleLogout}
              title={collapsed ? 'Logout' : ''}
              className="flex items-center gap-3 px-3 py-2 rounded-md text-sm w-full hover:bg-gray-50 text-gray-600 hover:text-gray-900"
            >
              <LogOut size={18} className="text-gray-400" />
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        )}
      </nav>
    </div>
  );
};

export default Sidebar;