import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, LogOut, Menu, Search, UserCircle } from 'lucide-react';
import StatusIndicator from './StatusIndicator';
import { useAuth } from '../context/AuthContext';

export default function Navbar({
  title,
  breadcrumb,
  onOpenMobileMenu,
  backendHealthy,
  backendChecking,
  unreadCount = 0,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/app/explore?q=${encodeURIComponent(q)}` : '/app/explore');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials = (user?.full_name || 'U')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-xl border border-[#E2E8F0] p-2 text-[#64748B] hover:bg-slate-50 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            {breadcrumb && (
              <div className="hidden items-center gap-1 text-[11px] font-medium text-[#64748B] sm:flex">
                <Link to="/app/overview" className="hover:text-[#6D28D9]">
                  Findora AI
                </Link>
                <ChevronRight className="h-3 w-3" />
                <span className="truncate">{breadcrumb}</span>
              </div>
            )}
            <h1 className="truncate text-base font-bold text-[#0F172A] sm:text-lg">
              {title}
            </h1>
          </div>
        </div>

        <form onSubmit={handleSearch} role="search" aria-label="Workspace item search" className="hidden max-w-sm flex-1 md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search lost or found items"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lost or found items..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3.5 pl-10 text-xs text-[#0F172A] placeholder:text-slate-500 focus:border-[#6D28D9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20"
            />
          </div>
        </form>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block">
            <StatusIndicator
              status={
                backendChecking
                  ? 'pending'
                  : backendHealthy
                    ? 'connected'
                    : 'error'
              }
              label={
                backendChecking
                  ? 'API Checking'
                  : backendHealthy
                    ? 'API Connected'
                    : 'API Offline'
              }
            />
          </div>

          <Link
            to="/app/notifications"
            aria-label="Notifications"
            className="relative rounded-xl border border-[#E2E8F0] p-2 text-[#64748B] hover:bg-slate-50 hover:text-[#0F172A]"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#6D28D9] px-1 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </Link>

          <Link
            to="/app/profile"
            className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-3 pl-1.5 hover:bg-slate-100"
          >
            {user ? (
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6D28D9] text-xs font-bold text-white">
                {initials}
              </div>
            ) : (
              <UserCircle className="h-6 w-6 text-[#6D28D9]" />
            )}
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold leading-none text-[#0F172A]">
                {user?.full_name || 'Account'}
              </p>
              <p className="mt-0.5 text-[10px] capitalize text-[#64748B]">
                {user?.role || 'user'}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-xl border border-[#E2E8F0] p-2 text-[#64748B] hover:bg-red-50 hover:text-[#EF4444]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
