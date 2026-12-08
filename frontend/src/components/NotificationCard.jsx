import React from 'react';
import { Bell, Check, CheckCircle2, PackageCheck, ShieldAlert, Sparkles, XCircle } from 'lucide-react';
import Button from './Button';

const TYPE_ICONS = {
  match: { icon: Sparkles, bg: 'bg-violet-50 text-[#6D28D9]' },
  verification: { icon: ShieldAlert, bg: 'bg-indigo-50 text-[#4F46E5]' },
  approval: { icon: CheckCircle2, bg: 'bg-emerald-50 text-[#16A34A]' },
  rejection: { icon: XCircle, bg: 'bg-red-50 text-[#EF4444]' },
  collection: { icon: PackageCheck, bg: 'bg-amber-50 text-amber-600' },
  recovered: { icon: CheckCircle2, bg: 'bg-emerald-50 text-[#16A34A]' },
};

export default function NotificationCard({
  notification,
  onMarkRead,
  onAction,
}) {
  const cfg = TYPE_ICONS[notification.type] || {
    icon: Bell,
    bg: 'bg-slate-100 text-[#64748B]',
  };
  const Icon = cfg.icon;

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border p-4 transition sm:flex-row sm:items-start sm:justify-between ${
        notification.read
          ? 'border-[#E2E8F0] bg-white'
          : 'border-violet-200 bg-violet-50/30'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${cfg.bg}`}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            {!notification.read && (
              <span className="h-2 w-2 rounded-full bg-[#6D28D9]" aria-label="Unread" />
            )}
            <h4 className="text-sm font-semibold text-[#0F172A]">
              {notification.title}
            </h4>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
            {notification.message}
          </p>
          <span className="mt-2 inline-block text-[11px] font-medium text-slate-400">
            {notification.timestamp}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {notification.actionLabel && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onAction?.(notification)}
          >
            {notification.actionLabel}
          </Button>
        )}
        {!notification.read && (
          <Button
            variant="ghost"
            size="sm"
            icon={Check}
            onClick={() => onMarkRead?.(notification.id)}
          >
            Mark as Read
          </Button>
        )}
      </div>
    </div>
  );
}
