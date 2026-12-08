import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthPreviewProvider, ToastProvider } from './context';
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
import AiDetectivePage from './pages/AiDetectivePage';
import MyReportsPage from './pages/MyReportsPage';
import NotificationsPage from './pages/NotificationsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import SettingsPage from './pages/SettingsPage';
import HelpPage from './pages/HelpPage';
import ProfilePage from './pages/ProfilePage';

export default function App() {
  return (
    <ToastProvider>
      <AuthPreviewProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Workspace Routes */}
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<Navigate to="overview" replace />} />
              <Route path="overview" element={<DashboardPage />} />
              <Route path="report-lost" element={<ReportLostPage />} />
              <Route path="report-found" element={<ReportFoundPage />} />
              <Route path="explore" element={<ExploreItemsPage />} />
              <Route path="matches" element={<AiMatchesPage />} />
              <Route path="investigation" element={<AiInvestigationPage />} />
              <Route path="verification" element={<OwnershipVerificationPage />} />
              <Route path="detective" element={<AiDetectivePage />} />
              <Route path="my-reports" element={<MyReportsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="admin" element={<AdminDashboardPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="help" element={<HelpPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthPreviewProvider>
    </ToastProvider>
  );
}
