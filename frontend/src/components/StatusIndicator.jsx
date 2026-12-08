import React from 'react';

const STATE_CONFIG = {
  connected: { dot: 'bg-[#16A34A]', text: 'text-[#16A34A]', bg: 'bg-emerald-50 border-emerald-200' },
  completed: { dot: 'bg-[#16A34A]', text: 'text-[#16A34A]', bg: 'bg-emerald-50 border-emerald-200' },
  running: { dot: 'bg-[#4F46E5] animate-pulse', text: 'text-[#4F46E5]', bg: 'bg-indigo-50 border-indigo-200' },
  pending: { dot: 'bg-[#F59E0B]', text: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
  waiting: { dot: 'bg-[#F59E0B]', text: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
  idle: { dot: 'bg-slate-400', text: 'text-[#64748B]', bg: 'bg-slate-50 border-[#E2E8F0]' },
  failed: { dot: 'bg-[#EF4444]', text: 'text-[#EF4444]', bg: 'bg-red-50 border-red-200' },
  error: { dot: 'bg-[#EF4444]', text: 'text-[#EF4444]', bg: 'bg-red-50 border-red-200' },
};

export default function StatusIndicator({ status = 'idle', label }) {
  const key = status.toLowerCase();
  const cfg = STATE_CONFIG[key] || STATE_CONFIG.idle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${cfg.bg} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {label || status}
    </span>
  );
}
