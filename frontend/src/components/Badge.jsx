import React from 'react';

const BADGE_VARIANTS = {
  primary: 'border-violet-200 bg-violet-50 text-[#6D28D9]',
  secondary: 'border-indigo-200 bg-indigo-50 text-[#4F46E5]',
  success: 'border-emerald-200 bg-emerald-50 text-[#16A34A]',
  warning: 'border-amber-200 bg-amber-50 text-amber-700',
  error: 'border-red-200 bg-red-50 text-[#EF4444]',
  neutral: 'border-[#E2E8F0] bg-slate-50 text-[#64748B]',
};

export default function Badge({ children, variant = 'neutral', className = '' }) {
  const styles = BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles} ${className}`}
    >
      {children}
    </span>
  );
}
