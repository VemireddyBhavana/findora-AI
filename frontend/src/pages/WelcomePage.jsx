import React from 'react';
import {
  Activity,
  Cpu,
  Database,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import StatusCard from '../components/StatusCard';
import { useSystemStatus } from '../hooks/useSystemStatus';
import { API_BASE_URL } from '../services/api';

const PLANNED_AGENTS = [
  'Orchestrator Agent',
  'Vision Agent',
  'Context Agent',
  'Matching Agent',
  'Verification Agent',
  'Notification Agent',
  'Recovery Agent',
];

export default function WelcomePage() {
  const { health, aiStatus, refresh } = useSystemStatus();

  const backendState = health.loading
    ? 'loading'
    : health.connected
      ? 'connected'
      : 'error';

  const backendLabel = health.loading
    ? 'Checking'
    : health.connected
      ? 'Connected'
      : 'Unreachable';

  const aiState = aiStatus.loading
    ? 'loading'
    : aiStatus.operational
      ? 'connected'
      : aiStatus.status === 'pending'
        ? 'pending'
        : 'error';

  const aiLabel = aiStatus.loading
    ? 'Checking'
    : aiStatus.operational
      ? 'Operational'
      : aiStatus.status === 'pending'
        ? 'Pending Setup'
        : 'Unavailable';

  return (
    <div className="space-y-10">
      <section className="rounded-3xl border border-indigo-100 bg-white p-8 shadow-sm sm:p-12">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/70 px-3.5 py-1 text-xs font-semibold text-indigo-700">
            <SearchCheck className="h-3.5 w-3.5" />
            The Lost &amp; Found Detective
          </div>

          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Findora{' '}
            <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
              AI
            </span>
          </h1>

          <p className="mt-3 text-xl font-semibold text-indigo-700">
            &ldquo;You lose it. AI finds it.&rdquo;
          </p>

          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Autonomous AI-Powered Lost &amp; Found Platform.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={refresh}
              disabled={health.loading || aiStatus.loading}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  health.loading || aiStatus.loading ? 'animate-spin' : ''
                }`}
              />
              Re-check System Status
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-600">
              <ShieldCheck className="h-4 w-4 text-violet-600" />
              API Endpoint: {API_BASE_URL}
            </span>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Live System Diagnostics
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <StatusCard
            title="Frontend Client"
            meta="React + Vite + Tailwind CSS"
            statusLabel="Connected"
            state="connected"
            icon={Globe}
            detail="Frontend UI is running and configured with centralized Axios API routing."
          />

          <StatusCard
            title="Backend &amp; SQLite"
            meta={`GET ${API_BASE_URL}/api/health`}
            statusLabel={backendLabel}
            state={backendState}
            icon={Database}
            detail={
              health.loading
                ? 'Verifying FastAPI server and SQLite database connectivity...'
                : health.connected
                  ? `Service "${health.service}" is healthy with database "${health.database}".`
                  : health.error || 'Backend health check failed.'
            }
          />

          <StatusCard
            title="Gemini AI Engine"
            meta="google-genai SDK"
            statusLabel={aiLabel}
            state={aiState}
            icon={Cpu}
            detail={aiStatus.message}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Activity className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Multi-Agent Architecture Foundation
          </h2>
        </div>
        <p className="mt-1.5 text-sm text-slate-600">
          Seven specialized agent interfaces initialized on the backend for upcoming
          autonomous matching, verification, and recovery workflows.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {PLANNED_AGENTS.map((agent) => (
            <span
              key={agent}
              className="rounded-lg border border-violet-200/80 bg-violet-50/70 px-3 py-1.5 text-xs font-medium text-violet-800"
            >
              {agent}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
