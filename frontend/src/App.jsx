import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, ToastProvider, useAuth } from './context';
import LoadingSpinner from './components/LoadingSpinner';
import ErrorState from './components/ErrorState';
import AppLayout from './layouts/AppLayout';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import ReportLostPage from './pages/ReportLostPage';
import ReportFoundPage from './pages/ReportFoundPage';
import ExploreItemsPage from './pages/ExploreItemsPage';
import AiMatchesPage from './pages/AiMatchesPage';
import AiInvestigationPage from './pages/AiInvestigationPage';
import OwnershipVerificationPage from './pages/OwnershipVerificationPage';
import ClaimsPage from './pages/ClaimsPage';
import RecoveryPage from './pages/RecoveryPage';
import LocationMapPage from './pages/LocationMapPage';
import AiDetectivePage from './pages/AiDetectivePage';
import MyReportsPage from './pages/MyReportsPage';
import NotificationsPage from './pages/NotificationsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import SettingsPage from './pages/SettingsPage';
import HelpPage from './pages/HelpPage';
import ProfilePage from './pages/ProfilePage';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <LoadingSpinner label="Verifying session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

function AdminRoute({ children }) {
  const { isAdmin, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Checking permissions..." />;
  if (!isAdmin) {
    return (
      <ErrorState
        title="Administrator Access Required (HTTP 403)"
        message="This area is restricted to authorized administrators. Normal user accounts cannot access admin statistics or report management."
      />
    );
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Protected Workspace Routes */}
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="overview" replace />} />
              <Route path="overview" element={<DashboardPage />} />
              <Route path="report-lost" element={<ReportLostPage />} />
              <Route path="report-found" element={<ReportFoundPage />} />
              <Route path="explore" element={<ExploreItemsPage />} />
              <Route path="map" element={<LocationMapPage />} />
              <Route path="matches" element={<AiMatchesPage />} />
              <Route path="investigation" element={<AiInvestigationPage />} />
              <Route path="verification" element={<OwnershipVerificationPage />} />
              <Route path="claims" element={<ClaimsPage />} />
              <Route path="recovery" element={<RecoveryPage />} />
              <Route path="detective" element={<AiDetectivePage />} />
              <Route path="my-reports" element={<MyReportsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route
                path="admin"
                element={
                  <AdminRoute>
                    <AdminDashboardPage />
                  </AdminRoute>
                }
              />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="help" element={<HelpPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
