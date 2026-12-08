import React from 'react';
import { Clock } from 'lucide-react';
import StatusIndicator from './StatusIndicator';

export default function AgentCard({ agent, icon: Icon }) {
  return (
    <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
            {Icon && <Icon className="h-5 w-5" />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">{agent.name}</h3>
            <p className="text-xs text-[#64748B]">{agent.role}</p>
          </div>
        </div>
        <StatusIndicator status={agent.status} label={agent.status} />
      </div>

      <p className="mt-3.5 text-xs leading-relaxed text-[#64748B]">
        {agent.responsibility}
      </p>

      <div className="mt-4 space-y-2 border-t border-[#E2E8F0] pt-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[#64748B]">
            <Clock className="h-3.5 w-3.5" />
            Duration
          </span>
          <span className="font-medium text-[#0F172A]">{agent.duration}</span>
        </div>
        <div>
          <span className="text-[#64748B]">Latest action: </span>
          <span className="font-medium text-[#0F172A]">{agent.latestAction}</span>
        </div>
        <div className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#64748B]">
          {agent.outputSummary}
        </div>
      </div>
    </div>
  );
}
