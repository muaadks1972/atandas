import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SettingsProvider } from './contexts/SettingsContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { Toaster } from '@/components/ui/sonner';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import LeaveRequestsPage from './pages/LeaveRequestsPage';
import MyLeavesPage from './pages/MyLeavesPage';
import EmployeesPage from './pages/EmployeesPage';
import OrganizationPage from './pages/OrganizationPage';
import ReportsPage from './pages/ReportsPage';
import NotificationsPage from './pages/NotificationsPage';
import AttendancePage from './pages/AttendancePage';
import AuditLogPage from './pages/AuditLogPage';
import DepartmentManagePage from './pages/DepartmentManagePage';
import SettingsPage from './pages/SettingsPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import AdminSubmitLeavePage from './pages/AdminSubmitLeavePage';
import Sidebar from './components/Sidebar';
import NotificationBell from './components/NotificationBell';
import TopBar from './components/TopBar';
import Footer from './components/Footer';
import PWAInstallBanner from './components/PWAInstallBanner';
import './App.css';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-slate-600 font-body">جاري التحميل...</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

const DashboardLayout = ({ children }) => (
  <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-x-hidden" data-testid="dashboard-layout">
    <Sidebar />
    <TopBar />
    <NotificationBell />
    <PWAInstallBanner />
    <main className="flex-1 w-full min-w-0 mr-0 sm:mr-64 p-3 sm:p-6 md:p-8 pt-20 sm:pt-24 flex flex-col">
      <div className="flex-1 w-full min-w-0">{children}</div>
      <Footer />
    </main>
  </div>
);

const wrap = (Page) => <ProtectedRoute><DashboardLayout><Page /></DashboardLayout></ProtectedRoute>;

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <SettingsProvider>
          <BrowserRouter>
            <div className="App">
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/dashboard" element={wrap(DashboardPage)} />
                <Route path="/attendance" element={wrap(AttendancePage)} />
                <Route path="/leave-requests" element={wrap(LeaveRequestsPage)} />
                <Route path="/my-leaves" element={wrap(MyLeavesPage)} />
                <Route path="/employees" element={wrap(EmployeesPage)} />
                <Route path="/organization" element={wrap(OrganizationPage)} />
                <Route path="/reports" element={wrap(ReportsPage)} />
                <Route path="/audit-logs" element={wrap(AuditLogPage)} />
                <Route path="/department-manage" element={wrap(DepartmentManagePage)} />
                <Route path="/settings" element={wrap(SettingsPage)} />
                <Route path="/change-password" element={wrap(ChangePasswordPage)} />
                <Route path="/submit-leave" element={wrap(AdminSubmitLeavePage)} />
                <Route path="/notifications" element={wrap(NotificationsPage)} />
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
              </Routes>
              <Toaster position="top-center" richColors />
            </div>
          </BrowserRouter>
        </SettingsProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
