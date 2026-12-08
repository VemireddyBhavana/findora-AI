import React from 'react';
import { Terminal } from 'lucide-react';
import EmptyState from './EmptyState';

export default function ActivityTimeline({ logs = [] }) {
  if (!logs.length) {
    return (
      <EmptyState
        icon={Terminal}
        title="Awaiting Investigation"
        description="No real agent execution logs exist yet. When Phase 3 investigation pipelines run on submitted reports, each agent action and verified output will stream here."
      />
    );
  }

  return (
    <div className="space-y-4">
      {logs.map((entry, idx) => (
        <div key={entry.id || idx} className="relative flex gap-4 pl-2">
          <div className="flex flex-col items-center">
            <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#6D28D9]" />
            {idx < logs.length - 1 && (
              <span className="mt-1 h-full w-px bg-[#E2E8F0]" />
            )}
          </div>
          <div className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A]">{entry.agent}</span>
              <span className="text-[11px] font-medium text-[#64748B]">
                {entry.timestamp}
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#4F46E5]">{entry.action}</p>
            <p className="mt-1 text-xs text-[#64748B]">{entry.result}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
