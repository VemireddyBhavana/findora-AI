import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { useSystemStatus } from '../hooks/useSystemStatus';
import { notificationService } from '../services/notificationService';
import { useAuth } from '../context/AuthContext';

const ROUTE_META = {
  '/app/overview': { title: 'Dashboard Overview', breadcrumb: 'Overview' },
  '/app/report-lost': { title: 'Report Lost Item', breadcrumb: 'Report Lost Item' },
  '/app/report-found': { title: 'Report Found Item', breadcrumb: 'Report Found Item' },
  '/app/explore': { title: 'Explore Items', breadcrumb: 'Explore Items' },
  '/app/map': { title: 'Location Map', breadcrumb: 'Location Map' },
  '/app/matches': { title: 'AI Matches', breadcrumb: 'AI Matches' },
  '/app/investigation': { title: 'AI Investigation Monitor', breadcrumb: 'AI Investigation' },
  '/app/verification': { title: 'Ownership Verification', breadcrumb: 'Ownership Verification' },
  '/app/claims': { title: 'Ownership Claims', breadcrumb: 'Ownership Claims' },
  '/app/recovery': { title: 'Secure Recovery & QR', breadcrumb: 'Recovery & QR' },
  '/app/detective': { title: 'Findora Detective', breadcrumb: 'AI Detective' },
  '/app/my-reports': { title: 'My Reports', breadcrumb: 'My Reports' },
  '/app/notifications': { title: 'Notifications', breadcrumb: 'Notifications' },
  '/app/admin': { title: 'Admin Dashboard', breadcrumb: 'Admin Dashboard' },
  '/app/settings': { title: 'Settings', breadcrumb: 'Settings' },
  '/app/help': { title: 'Help & Guide', breadcrumb: 'Help' },
  '/app/profile': { title: 'User Profile', breadcrumb: 'User Profile' },
};

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const { health, aiStatus, refresh } = useSystemStatus();
  const { isAuthenticated } = useAuth();

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await notificationService.listNotifications();
      setUnreadCount(data.unread_count || 0);
    } catch {
      setUnreadCount(0);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshUnreadCount();
    if (!isAuthenticated) return undefined;
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refreshUnreadCount();
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [refreshUnreadCount, isAuthenticated]);

  const meta = ROUTE_META[location.pathname] || {
    title: 'Findora AI Workspace',
    breadcrumb: 'Workspace',
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#6D28D9] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          title={meta.title}
          breadcrumb={meta.breadcrumb}
          onOpenMobileMenu={() => setMobileOpen(true)}
          backendHealthy={health.connected}
          backendChecking={health.loading}
          unreadCount={unreadCount}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
        >
          <Outlet
            context={{
              health,
              aiStatus,
              refreshSystemStatus: refresh,
              refreshUnreadCount,
            }}
          />
        </main>
      </div>
    </div>
  );
}
