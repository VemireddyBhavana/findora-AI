import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Camera,
  Cpu,
  Download,
  FileText,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import AgentCard from '../components/AgentCard';
import ActivityTimeline from '../components/ActivityTimeline';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusIndicator from '../components/StatusIndicator';
import { agentService } from '../services/agentService';
import { investigationService } from '../services/investigationService';
import { extractApiError } from '../services/api';
import { useToast } from '../context/ToastContext';

const AGENT_ICONS = {
  orchestrator: Cpu,
  vision: Camera,
  context: FileText,
  matching: Sparkles,
  notification: Bell,
  verification: ShieldCheck,
  recovery: QrCode,
};

const INV_STATUS_MAP = {
  queued: { status: 'waiting', label: 'Queued' },
  running: { status: 'running', label: 'Running' },
  completed: { status: 'completed', label: 'Completed' },
  partially_completed: { status: 'warning', label: 'Partially Completed' },
  failed: { status: 'failed', label: 'Failed' },
};

export default function AiInvestigationPage() {
  const { addToast } = useToast();
  const [agents, setAgents] = useState([]);
  const [investigations, setInvestigations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState(null);

  const loadOverview = useCallback(async (preferredId = null) => {
    try {
      const [agentList, invList] = await Promise.all([
        agentService.getAgentsOverview(),
        investigationService.listInvestigations(),
      ]);
      setAgents(Array.isArray(agentList) ? agentList : []);
      const invs = Array.isArray(invList) ? invList : [];
      setInvestigations(invs);

      const targetId =
        preferredId ||
        (selectedId && invs.some((i) => i.investigation_id === selectedId)
          ? selectedId
          : invs[0]?.investigation_id || null);
      setSelectedId(targetId);

      if (targetId) {
        const logRows = await investigationService.getLogs(targetId);
        setLogs(Array.isArray(logRows) ? logRows : []);
      } else {
        setLogs([]);
      }
      setError(null);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch investigation status.'));
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const selectedInv = investigations.find((i) => i.investigation_id === selectedId) || null;
  const isActiveRun =
    selectedInv &&
    (selectedInv.investigation_status === 'queued' ||
      selectedInv.investigation_status === 'running');

  // Poll only while selected investigation is queued or running; stop on terminal state & unmount.
  useEffect(() => {
    if (!isActiveRun || !selectedId) return;
    const timer = setInterval(() => {
      loadOverview(selectedId);
    }, 3000);
    return () => clearInterval(timer);
  }, [isActiveRun, selectedId, loadOverview]);

  const handleSelectInvestigation = async (invId) => {
    setSelectedId(invId);
    try {
      const logRows = await investigationService.getLogs(invId);
      setLogs(Array.isArray(logRows) ? logRows : []);
    } catch (err) {
      addToast({ type: 'error', title: 'Error', message: extractApiError(err) });
    }
  };

  const handleRetry = async () => {
    if (!selectedInv) return;
    setRetrying(true);
    try {
      const newInv = await investigationService.retryInvestigation(
        selectedInv.investigation_id
      );
      addToast({
        type: 'info',
        title: 'Investigation Re-queued',
        message: `Started ${newInv.investigation_id}.`,
      });
      await loadOverview(newInv.investigation_id);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Retry Failed',
        message: extractApiError(err),
      });
    } finally {
      setRetrying(false);
    }
  };

  const handleExportCsv = async () => {
    if (!selectedInv) return;
    try {
      const blob = await investigationService.exportReportCsv(selectedInv.investigation_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `findora-investigation-${selectedInv.investigation_id}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addToast({ type: 'success', title: 'Report Downloaded', message: `Exported ${selectedInv.investigation_id} summary as CSV.` });
    } catch (err) {
      addToast({ type: 'error', title: 'Export Failed', message: extractApiError(err, 'Could not export investigation report.') });
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading multi-agent investigation monitor..." />;
  }

  if (error) {
    return (
      <ErrorState
        title="Could Not Load Investigation Monitor"
        message={error}
        onRetry={() => loadOverview()}
      />
    );
  }

  const invBadge =
    INV_STATUS_MAP[selectedInv?.investigation_status] || {
      status: 'idle',
      label: 'Awaiting Investigation',
    };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Autonomous Multi-Agent Investigation Monitor
            </h2>
            <p className="text-xs text-[#64748B]">
              All 7 specialized agents active: Orchestrator, Vision, Context, Matching, Notification, Ownership Verification, and Secure QR Recovery.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <StatusIndicator status={invBadge.status} label={invBadge.label} />
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={() => loadOverview(selectedId)}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Visual Workflow Diagram */}
      <Card
        title="Collaborative Agent Workflow"
        subtitle="Orchestrated execution flow across all seven Findora AI agents from ingestion to QR recovery"
        action={<Badge variant="primary">7-Agent Architecture</Badge>}
      >
        <div className="flex flex-col items-center gap-3 overflow-x-auto py-2 lg:flex-row lg:justify-between">
          {agents.map((agent, index) => {
            const Icon = AGENT_ICONS[agent.id] || Cpu;
            return (
              <React.Fragment key={agent.id}>
                <div className="flex w-full min-w-[130px] flex-col items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center lg:w-auto lg:flex-1">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#6D28D9] shadow-xs">
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-xs font-bold text-[#0F172A]">
                    {agent.name}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#64748B]">{agent.role}</p>
                </div>
                {index < agents.length - 1 && (
                  <ArrowRight className="h-4 w-4 shrink-0 rotate-90 text-slate-400 lg:rotate-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      {/* Active / Recent Investigation Selector */}
      {investigations.length > 0 && selectedInv && (
        <Card
          title={`Investigation ${selectedInv.investigation_id}`}
          subtitle={`Triggered by ${selectedInv.trigger_report_type.toUpperCase()}-${selectedInv.trigger_report_id} (${selectedInv.trigger_report_name || 'Report'})`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedId || ''}
                onChange={(e) => handleSelectInvestigation(e.target.value)}
                aria-label="Select investigation"
                className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
              >
                {investigations.map((inv) => (
                  <option key={inv.investigation_id} value={inv.investigation_id}>
                    {inv.investigation_id} — {inv.trigger_report_type.toUpperCase()}-
                    {inv.trigger_report_id} ({inv.investigation_status})
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                size="sm"
                icon={Download}
                onClick={handleExportCsv}
              >
                Download CSV
              </Button>
              {!isActiveRun && (
                <Button
                  variant="outline"
                  size="sm"
                  icon={RotateCcw}
                  loading={retrying}
                  onClick={handleRetry}
                >
                  Retry
                </Button>
              )}
            </div>
          }
        >
          <div className="grid gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="text-[#64748B]">Status</span>
              <p className="mt-1 font-bold text-[#0F172A]">
                {selectedInv.investigation_status}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="text-[#64748B]">Candidates Evaluated</span>
              <p className="mt-1 font-bold text-[#0F172A]">
                {selectedInv.candidate_count}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="text-[#64748B]">Matches Persisted</span>
              <p className="mt-1 font-bold text-[#0F172A]">
                {selectedInv.match_count}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="text-[#64748B]">Started</span>
              <p className="mt-1 font-semibold text-[#0F172A]">
                {selectedInv.started_at
                  ? new Date(selectedInv.started_at).toLocaleTimeString()
                  : 'Queued'}
              </p>
            </div>
          </div>

          {selectedInv.error_summary && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#EF4444]">
              <strong>Execution Note:</strong> {selectedInv.error_summary}
            </div>
          )}
        </Card>
      )}

      {/* 7 Agent Monitoring Cards */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Agent Status Monitors
          </h3>
          <span className="text-xs text-[#64748B]">
            Derived from actual backend execution logs
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              icon={AGENT_ICONS[agent.id]}
            />
          ))}
        </div>
      </section>

      {/* Real Execution Activity Timeline */}
      <Card
        title="Agent Execution Activity Timeline"
        subtitle={
          selectedInv
            ? `Real chronological logs for ${selectedInv.investigation_id}`
            : 'Real chronological logs from agent_logs table'
        }
      >
        <ActivityTimeline logs={logs} />
      </Card>
    </div>
  );
}
