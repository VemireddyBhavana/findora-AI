import React from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-[#6D28D9] text-white hover:bg-[#5B21B6] focus:ring-[#8B5CF6]/40 shadow-sm',
  secondary:
    'bg-[#4F46E5] text-white hover:bg-[#4338CA] focus:ring-[#4F46E5]/40 shadow-sm',
  outline:
    'border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50 focus:ring-slate-300',
  ghost: 'text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] focus:ring-slate-200',
  danger:
    'bg-[#EF4444] text-white hover:bg-red-600 focus:ring-red-400/40 shadow-sm',
  success:
    'bg-[#16A34A] text-white hover:bg-emerald-700 focus:ring-emerald-400/40 shadow-sm',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'px-4 py-2.5 text-sm gap-2 rounded-xl',
  lg: 'px-5 py-3 text-sm gap-2 rounded-xl',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  className = '',
  type = 'button',
  ...props
}) {
  const variantClasses = VARIANTS[variant] || VARIANTS.primary;
  const sizeClasses = SIZES[size] || SIZES.md;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${variantClasses} ${sizeClasses} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : Icon ? (
        <Icon className="h-4 w-4 shrink-0" />
      ) : null}
      {children}
    </button>
  );
}
