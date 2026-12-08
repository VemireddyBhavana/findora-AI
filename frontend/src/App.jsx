import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, ToastProvider, useAuth } from './context';
import LoadingSpinner from './components/LoadingSpinner';
import ErrorBoundary from './components/ErrorBoundary';
import ErrorState from './components/ErrorState';
import AppLayout from './layouts/AppLayout';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ReportLostPage = lazy(() => import('./pages/ReportLostPage'));
const ReportFoundPage = lazy(() => import('./pages/ReportFoundPage'));
const ExploreItemsPage = lazy(() => import('./pages/ExploreItemsPage'));
const AiMatchesPage = lazy(() => import('./pages/AiMatchesPage'));
const AiInvestigationPage = lazy(() => import('./pages/AiInvestigationPage'));
const OwnershipVerificationPage = lazy(() => import('./pages/OwnershipVerificationPage'));
const ClaimsPage = lazy(() => import('./pages/ClaimsPage'));
const RecoveryPage = lazy(() => import('./pages/RecoveryPage'));
const LocationMapPage = lazy(() => import('./pages/LocationMapPage'));
const AiDetectivePage = lazy(() => import('./pages/AiDetectivePage'));
const MyReportsPage = lazy(() => import('./pages/MyReportsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const HelpPage = lazy(() => import('./pages/HelpPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <LoadingSpinner label="Loading page..." />
    </div>
  );
}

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
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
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
            </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
