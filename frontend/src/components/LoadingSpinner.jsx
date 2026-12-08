import React from 'react';
import { Loader2 } from 'lucide-react';

export function SkeletonCard() {
  return (
    <div aria-hidden="true" className="animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-6">
      <div className="h-4 w-1/3 rounded bg-slate-200" />
      <div className="mt-4 h-7 w-1/2 rounded bg-slate-200" />
      <div className="mt-3 h-3 w-full rounded bg-slate-100" />
    </div>
  );
}

export default function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center py-10 text-center"
    >
      <Loader2 className="h-7 w-7 animate-spin text-[#6D28D9]" aria-hidden="true" />
      <p className="mt-2.5 text-xs font-medium text-[#64748B]">{label}</p>
    </div>
  );
}
