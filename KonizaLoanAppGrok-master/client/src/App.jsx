import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import AuthProvider, { AuthContext } from './context/AuthContext';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import ChangePassword from './pages/ChangePassword';
import ClientForm from './pages/ClientForm';
import ClientDashboard from './pages/ClientDashboard';
import AdminDashboard from './pages/AdminDashboard';
import CompanyConfig from './pages/CompanyConfig';
import ManageUsers from './pages/ManageUsers';
import ManageRoles from './pages/ManageRoles';
import AssignPermission from './pages/AssignPermission';
import ClientProfile from './pages/ClientProfile';
import ManageInterestRates from './pages/ManageInterestRates';
import ManageLoanReasons from './pages/ManageLoanReasons';
import ManageClients from './pages/ManageClients';
import ManageLoans from './pages/ManageLoans'; // Added import
import ManageLoanContracts from './pages/ManageLoanContracts'; // Added import
import ClientContracts from './pages/ClientContracts'; // Added import for client contracts
import Audits from './pages/Audits';
import LoanApplication from './pages/LoanApplication';
import MyLoans from './pages/MyLoans';

import DashboardLayout from './components/DashboardLayout';
import { getCompanyConfigCached } from './utils/invoiceUtils';

// Import global styles
import './App.css';
import './styles/typography.css';

// Permission-aware dashboard component: users with client permissions -> ClientDashboard, otherwise AdminDashboard
const RoleDashboard = () => {
  const { user } = React.useContext(AuthContext);
  if (!user) return null;
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  const isClient = perms.includes('SignDocuments') || perms.includes('ViewProfile');
  return isClient ? <ClientDashboard /> : <AdminDashboard />;
};

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user } = React.useContext(AuthContext);
  const location = useLocation();

  // Not authenticated or not allowed
  if (!user || (allowedRoles && !allowedRoles.includes(user.roleId))) {
    return <Navigate to="/login" replace />;
  }

  // Force password change: only allow accessing /change-password until completed
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  // Global admin setup enforcement so even non-permission routes (e.g., /admin) get redirected
  const [needsSetup, setNeedsSetup] = React.useState(false);
  React.useEffect(() => {
    (async () => {
      try {
        const cfg = await getCompanyConfigCached();
        const ok = cfg && [
          cfg.company_name,
          cfg.address,
          cfg.email,
          cfg.phone_number,
          cfg.bank_name,
          cfg.branch_code,
          cfg.account_number,
          cfg.account_type
        ].every(v => typeof v === 'string' && v.trim());
        const adminLike = Array.isArray(user.permissions) && user.permissions.includes('ManageConfig');
        setNeedsSetup(adminLike && !ok);
      } catch {
        const adminLike = Array.isArray(user.permissions) && user.permissions.includes('ManageConfig');
        setNeedsSetup(adminLike);
      }
    })();
  }, [user]);
  if (needsSetup && location.pathname !== '/company-config') {
    return <Navigate to="/company-config" replace />;
  }

  return children;
};

// Permission-aware route: requires the user to have at least one of the required permissions
const PermissionRoute = ({ children, required }) => {
  const { user } = React.useContext(AuthContext);
  const location = useLocation();
  const requiredList = Array.isArray(required) ? required : [required];

  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  // If user is admin-like (can ManageConfig) and company setup incomplete, force them to /company-config
  const [blocked, setBlocked] = React.useState(false);
  React.useEffect(() => {
    (async () => {
      try {
        const cfg = await getCompanyConfigCached();
        const ok = cfg && [
          cfg.company_name,
          cfg.address,
          cfg.email,
          cfg.phone_number,
          cfg.bank_name,
          cfg.branch_code,
          cfg.account_number,
          cfg.account_type
        ].every(v => typeof v === 'string' && v.trim());
        const adminLike = Array.isArray(user.permissions) && user.permissions.includes('ManageConfig');
        setBlocked(adminLike && !ok);
      } catch {
        const adminLike = Array.isArray(user.permissions) && user.permissions.includes('ManageConfig');
        setBlocked(adminLike);
      }
    })();
  }, [user]);
  if (blocked && location.pathname !== '/company-config') {
    return <Navigate to="/company-config" replace />;
  }
  const has = Array.isArray(user.permissions) && user.permissions.some(p => requiredList.includes(p));
  if (!has) return <Navigate to="/dashboard" replace />;
  return children;
};

const RootRedirect = () => {
  const { user } = React.useContext(AuthContext);
  if (!user) return <Navigate to="/login" />;
  if (user.mustChangePassword) return <Navigate to="/change-password" />;
  return <Navigate to="/dashboard" />;
};

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Change Password: protected but rendered outside DashboardLayout */}
          <Route
            path="/change-password"
            element={
              <ProtectedRoute>
                <ChangePassword />
              </ProtectedRoute>
            }
          />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            {/* Client/staff pages gated by permissions */}
            <Route path="/client-form" element={
              <PermissionRoute required={["ClientOnboarding","ManageClients"]}>
                <ClientForm />
              </PermissionRoute>
            } />
            <Route path="/dashboard" element={<RoleDashboard />} />
            <Route path="/client/profile" element={
              <PermissionRoute required={["ViewProfile","SignDocuments"]}>
                <ClientProfile />
              </PermissionRoute>
            } />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/company-config" element={
              <PermissionRoute required={["CompanyConfig","ManageConfig"]}>
                <CompanyConfig />
              </PermissionRoute>
            } />
            <Route path="/manage-users" element={
              <PermissionRoute required="ManageUsers">
                <ManageUsers />
              </PermissionRoute>
            } />
            <Route
              path="/manage-roles"
              element={
                <PermissionRoute required="ManageConfig">
                  <ManageRoles />
                </PermissionRoute>
              }
            />
            <Route
              path="/assign-permission"
              element={
                <PermissionRoute required="ManageConfig">
                  <AssignPermission />
                </PermissionRoute>
              }
            />
            <Route
              path="/roles/:roleId/permissions"
              element={
                <PermissionRoute required="ManageConfig">
                  <AssignPermission />
                </PermissionRoute>
              }
            />
            <Route path="/manage-interest-rates" element={
              <PermissionRoute required="ManageConfig">
                <ManageInterestRates />
              </PermissionRoute>
            } />
            <Route path="/manage-loan-reasons" element={
              <PermissionRoute required={["LoanReason.View","LoanReason.Create","LoanReason.Edit","LoanReason.Toggle","ManageConfig"]}>
                <ManageLoanReasons />
              </PermissionRoute>
            } />
            <Route path="/manage-clients" element={
              <PermissionRoute required="ManageClients">
                <ManageClients />
              </PermissionRoute>
            } />
            <Route path="/manage-loans" element={
              <PermissionRoute required={["ViewLoans","ManageLoans"]}>
                <ManageLoans />
              </PermissionRoute>
            } /> {/* Added route with permission guard */}
            <Route path="/manage-loan-contracts" element={
              <PermissionRoute required="ManageLoans">
                <ManageLoanContracts />
              </PermissionRoute>
            } /> {/* Added contract route with guard */}
            <Route path="/audits" element={
              <PermissionRoute required={["Audits","ManageConfig"]}>
                <Audits />
              </PermissionRoute>
            } />
          <Route path="/loan-application" element={
            <PermissionRoute required="SignDocuments">
              <LoanApplication />
            </PermissionRoute>
          } />
          <Route path="/my-loans" element={
            <PermissionRoute required="SignDocuments">
              <MyLoans />
            </PermissionRoute>
          } />
          <Route path="/client-contracts" element={
            <PermissionRoute required="SignDocuments">
              <ClientContracts />
            </PermissionRoute>
          } /> {/* Added client contracts route with guard */}
          </Route>
          <Route path="/" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;