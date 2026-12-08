import React, { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Compass,
  FilePlus2,
  FileSearch,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  MapPin,
  QrCode,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCircle,
  X,
} from 'lucide-react';
import Logo from './Logo';

const SIDEBAR_SECTIONS = [
  {
    title: 'MAIN MENU',
    items: [
      { label: 'Overview', to: '/app/overview', icon: LayoutDashboard },
      { label: 'Report Lost Item', to: '/app/report-lost', icon: FileSearch },
      { label: 'Report Found Item', to: '/app/report-found', icon: FilePlus2 },
      { label: 'Explore Items', to: '/app/explore', icon: Compass },
      { label: 'Location Map', to: '/app/map', icon: MapPin },
    ],
  },
  {
    title: 'AI INTELLIGENCE',
    items: [
      { label: 'AI Matches', to: '/app/matches', icon: Sparkles },
      { label: 'AI Investigation', to: '/app/investigation', icon: Activity },
      { label: 'AI Detective', to: '/app/detective', icon: Bot },
    ],
  },
  {
    title: 'MANAGEMENT',
    items: [
      { label: 'My Reports', to: '/app/my-reports', icon: FolderKanban },
      { label: 'Ownership Claims', to: '/app/claims', icon: Scale },
      { label: 'Recovery & QR', to: '/app/recovery', icon: QrCode },
      { label: 'Notifications', to: '/app/notifications', icon: Bell },
      { label: 'Admin Dashboard', to: '/app/admin', icon: ShieldCheck },
    ],
  },
  {
    title: 'BOTTOM SECTION',
    items: [
      { label: 'Settings', to: '/app/settings', icon: Settings },
      { label: 'Help', to: '/app/help', icon: HelpCircle },
      { label: 'User Profile', to: '/app/profile', icon: UserCircle },
    ],
  },
];

function SidebarContent({ collapsed, onToggleCollapse, onCloseMobile }) {
  return (
    <div className="flex h-full flex-col border-r border-[#E2E8F0] bg-white">
      <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-4">
        <Logo to="/app/overview" collapsed={collapsed} />
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] lg:inline-flex"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Primary workspace navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {SIDEBAR_SECTIONS.map((section) => (
          <div key={section.title}>
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-slate-600">
                {section.title}
              </p>
            )}
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onCloseMobile}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-violet-50 text-[#6D28D9]'
                          : 'text-[#64748B] hover:bg-slate-50 hover:text-[#0F172A]'
                      } ${collapsed ? 'justify-center px-2' : ''}`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      <aside
        aria-label="Sidebar navigation"
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
          />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation menu backdrop"
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw]">
            <SidebarContent collapsed={false} onCloseMobile={onCloseMobile} />
          </div>
        </div>
      )}
    </>
  );
}
