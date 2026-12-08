import React from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Camera,
  Cpu,
  FileText,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import AgentCard from '../components/AgentCard';
import ActivityTimeline from '../components/ActivityTimeline';
import StatusIndicator from '../components/StatusIndicator';
import { AGENT_PIPELINE_DEFINITIONS } from '../utils';

const AGENT_ICONS = {
  orchestrator: Cpu,
  vision: Camera,
  context: FileText,
  matching: Sparkles,
  notification: Bell,
  verification: ShieldCheck,
  recovery: QrCode,
};

export default function AiInvestigationPage() {
  // Real logs will load from GET /api/agents/logs/:caseId in Phase 4/6.
  const executionLogs = [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Autonomous Multi-Agent Architecture
            </h2>
            <p className="text-xs text-[#64748B]">
              All 7 backend agent skeletons exist and remain{' '}
              <strong>Idle / Awaiting Investigation</strong> until Phase 4 execution.
            </p>
          </div>
        </div>
        <StatusIndicator status="idle" label="Awaiting Investigation" />
      </div>

      {/* Visual Workflow Diagram */}
      <Card
        title="Collaborative Agent Workflow"
        subtitle="Orchestrated execution flow from item report to QR-verified recovery"
        action={<Badge variant="primary">7-Agent Pipeline</Badge>}
      >
        <div className="flex flex-col items-center gap-3 overflow-x-auto py-2 lg:flex-row lg:justify-between">
          {AGENT_PIPELINE_DEFINITIONS.map((agent, index) => {
            const Icon = AGENT_ICONS[agent.id] || Cpu;
            return (
              <React.Fragment key={agent.id}>
                <div className="flex w-full min-w-[140px] flex-col items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center lg:w-auto lg:flex-1">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#6D28D9] shadow-xs">
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-xs font-bold text-[#0F172A]">
                    {agent.name}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#64748B]">{agent.role}</p>
                </div>
                {index < AGENT_PIPELINE_DEFINITIONS.length - 1 && (
                  <ArrowRight className="h-4 w-4 shrink-0 rotate-90 text-slate-400 lg:rotate-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      {/* 7 Agent Monitoring Cards */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Agent Status Monitors
          </h3>
          <span className="text-xs text-[#64748B]">
            Real state: Idle (no simulated progress or durations)
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {AGENT_PIPELINE_DEFINITIONS.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              icon={AGENT_ICONS[agent.id]}
            />
          ))}
        </div>
      </section>

      {/* Execution Activity Timeline */}
      <Card
        title="Agent Execution Activity Timeline"
        subtitle="Real-time backend execution logs (no simulated entries)"
        action={<Badge variant="warning">Pending AI</Badge>}
      >
        <ActivityTimeline logs={executionLogs} />
      </Card>
    </div>
  );
}
