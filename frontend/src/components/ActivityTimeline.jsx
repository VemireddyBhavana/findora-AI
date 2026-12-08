import React from 'react';
import { Terminal } from 'lucide-react';
import EmptyState from './EmptyState';
import StatusIndicator from './StatusIndicator';

export default function ActivityTimeline({ logs = [] }) {
  if (!logs.length) {
    return (
      <EmptyState
        icon={Terminal}
        title="Awaiting Investigation"
        description="Submit a lost or found report to trigger an autonomous investigation and stream real agent execution logs here."
      />
    );
  }

  return (
    <div className="space-y-4">
      {logs.map((entry, idx) => {
        const ts = entry.completed_at || entry.started_at;
        const formattedTime = ts ? new Date(ts).toLocaleString() : '—';
        return (
          <div key={entry.id || idx} className="relative flex gap-4 pl-2">
            <div className="flex flex-col items-center">
              <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#6D28D9]" />
              {idx < logs.length - 1 && (
                <span className="mt-1 h-full w-px bg-[#E2E8F0]" />
              )}
            </div>
            <div className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#0F172A]">
                    {entry.agent_name === 'HumanReviewer' ? 'Authorized Human Reviewer' : entry.agent_name}
                  </span>
                  {entry.agent_name === 'HumanReviewer' && (
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-[#4F46E5]">
                      Human Decision
                    </span>
                  )}
                  <StatusIndicator status={entry.status} label={entry.status} />
                </div>
                <span className="text-[11px] font-medium text-[#64748B]">
                  {formattedTime}
                  {entry.duration_ms !== null && entry.duration_ms !== undefined
                    ? ` • ${entry.duration_ms} ms`
                    : ''}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-[#4F46E5]">
                {entry.action}
              </p>
              {entry.output_summary && (
                <p className="mt-1 text-xs text-[#64748B]">{entry.output_summary}</p>
              )}
              {entry.error_message && (
                <p className="mt-1 text-xs font-medium text-[#EF4444]">
                  Error: {entry.error_message}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
