import React from 'react';

export default function Card({
  title,
  subtitle,
  action,
  footer,
  children,
  className = '',
  padding = 'p-6',
}) {
  return (
    <div
      className={`rounded-2xl border border-[#E2E8F0] bg-white shadow-sm ${className}`}
    >
      {(title || subtitle || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4">
          <div>
            {title && (
              <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>
            )}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className={padding}>{children}</div>
      {footer && (
        <div className="border-t border-[#E2E8F0] bg-slate-50/70 px-6 py-3.5 rounded-b-2xl">
          {footer}
        </div>
      )}
    </div>
  );
}
