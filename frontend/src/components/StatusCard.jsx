import React from 'react';
import { CheckCircle2, Clock, AlertCircle, Loader2 } from 'lucide-react';

const STATUS_STYLES = {
  connected: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  pending: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock,
    iconColor: 'text-amber-600',
  },
  error: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: AlertCircle,
    iconColor: 'text-rose-600',
  },
  loading: {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Loader2,
    iconColor: 'text-indigo-600 animate-spin',
  },
};

export default function StatusCard({
  title,
  statusLabel,
  state = 'loading',
  detail,
  meta,
  icon: HeaderIcon,
}) {
  const style = STATUS_STYLES[state] || STATUS_STYLES.loading;
  const StateIcon = style.icon;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {HeaderIcon && (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <HeaderIcon className="h-5 w-5" />
            </div>
          )}
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
            {meta && <p className="text-xs text-slate-500">{meta}</p>}
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${style.badge}`}
        >
          <StateIcon className={`h-3.5 w-3.5 ${style.iconColor}`} />
          {statusLabel}
        </span>
      </div>

      {detail && (
        <p className="mt-4 text-sm leading-relaxed text-slate-600">{detail}</p>
      )}
    </div>
  );
}
