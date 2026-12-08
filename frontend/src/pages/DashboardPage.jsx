import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Activity,
  Bot,
  CheckCircle2,
  Compass,
  FilePlus2,
  FileSearch,
  PackageCheck,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import StatusIndicator from '../components/StatusIndicator';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import { AGENT_PIPELINE_DEFINITIONS } from '../utils';

export default function DashboardPage() {
  const { health, aiStatus, refreshSystemStatus } = useOutletContext();

  const overviewStats = [
    {
      label: 'Total Lost Reports',
      value: '—',
      note: 'Awaiting data (Phase 3 API)',
      icon: FileSearch,
      tone: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Total Found Reports',
      value: '—',
      note: 'Awaiting data (Phase 3 API)',
      icon: FilePlus2,
      tone: 'text-[#16A34A] bg-emerald-50',
    },
    {
      label: 'AI Matches',
      value: '—',
      note: 'Awaiting data (Phase 4 API)',
      icon: Sparkles,
      tone: 'text-[#6D28D9] bg-violet-50',
    },
    {
      label: 'Recovered Items',
      value: '—',
      note: 'Awaiting data (Phase 5 API)',
      icon: PackageCheck,
      tone: 'text-[#4F46E5] bg-indigo-50',
    },
  ];

  return (
    <div className="space-y-6">
      {health.error && !health.loading && (
        <ErrorState
          title="Backend Health Check Failed"
          message={health.error}
          onRetry={refreshSystemStatus}
        />
      )}

      {/* Welcome Banner */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-7">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">Findora AI Workspace</Badge>
              <StatusIndicator
                status={
                  health.loading
                    ? 'pending'
                    : health.connected
                      ? 'connected'
                      : 'error'
                }
                label={
                  health.loading
                    ? 'Checking Backend...'
                    : health.connected
                      ? `Backend Connected (${health.database})`
                      : 'Backend Unreachable'
                }
              />
              <StatusIndicator
                status={
                  aiStatus.loading
                    ? 'pending'
                    : aiStatus.operational
                      ? 'connected'
                      : aiStatus.status === 'pending'
                        ? 'pending'
                        : 'error'
                }
                label={
                  aiStatus.loading
                    ? 'Checking Gemini...'
                    : aiStatus.operational
                      ? 'Gemini Operational'
                      : aiStatus.status === 'pending'
                        ? 'Gemini Unconfigured'
                        : 'Gemini Unavailable'
                }
              />
            </div>

            <h2 className="mt-3 text-2xl font-bold text-[#0F172A]">
              Welcome to Findora AI
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Your intelligent assistant for finding and recovering lost belongings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link to="/app/report-lost">
              <Button variant="primary" icon={FileSearch}>
                Report Lost Item
              </Button>
            </Link>
            <Link to="/app/report-found">
              <Button variant="outline" icon={FilePlus2}>
                Report Found Item
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              icon={RefreshCw}
              onClick={refreshSystemStatus}
            >
              Refresh API
            </Button>
          </div>
        </div>
      </section>

      {/* Four Overview Cards (Real 0 counts until Phase 3 DB persistence) */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overviewStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#64748B]">
                  {stat.label}
                </span>
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${stat.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-[#0F172A]">
                {stat.value}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">{stat.note}</p>
            </div>
          );
        })}
      </section>

      {/* Charts Section (Empty states until real database statistics exist) */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Recovery Trends"
          subtitle="Database-derived weekly activity (Recharts integration ready)"
          action={<Badge variant="warning">Pending Backend</Badge>}
        >
          <EmptyState
            icon={Activity}
            title="No Real Trend Data Yet"
            description="No report records exist in the database yet. Once Phase 3 report APIs persist lost, found, and recovered items, live trends will render here."
          />
        </Card>

        <Card
          title="Lost vs Found Category Distribution"
          subtitle="Database-derived category counts (Recharts integration ready)"
          action={<Badge variant="warning">Pending Backend</Badge>}
        >
          <EmptyState
            icon={Compass}
            title="No Category Records Yet"
            description="Category charts will populate automatically from actual SQLite database queries once Phase 3 reporting is connected."
          />
        </Card>
      </section>

      {/* Recent Reports & Recent AI Matches */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Recent Reports"
          subtitle="Latest persisted lost and found submissions"
          action={
            <Link
              to="/app/explore"
              className="text-xs font-semibold text-[#6D28D9] hover:underline"
            >
              Explore all
            </Link>
          }
        >
          <EmptyState
            icon={FileSearch}
            title="No Reports Submitted Yet"
            description="Submitted lost and found items will appear here once Phase 3 database APIs are connected."
          />
        </Card>

        <Card
          title="Recent AI Matches"
          subtitle="Cross-item candidates flagged by MatchingAgent"
          action={
            <Link
              to="/app/matches"
              className="text-xs font-semibold text-[#6D28D9] hover:underline"
            >
              Open AI Matches
            </Link>
          }
        >
          <EmptyState
            icon={Sparkles}
            title="No AI Matches Yet"
            description="MatchingAgent has not processed any items yet. Live match results will appear here in Phase 4."
          />
        </Card>
      </section>

      {/* Agent Activity Overview & Quick Actions */}
      <section className="grid gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Multi-Agent Pipeline Overview"
          subtitle="Seven backend agent modules initialized and awaiting investigation"
          action={
            <Link to="/app/investigation">
              <Button variant="outline" size="sm" icon={Activity}>
                Open Monitor
              </Button>
            </Link>
          }
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            {AGENT_PIPELINE_DEFINITIONS.map((agent) => (
              <div
                key={agent.id}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#0F172A]">
                    {agent.name}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B]">
                    {agent.role}
                  </p>
                </div>
                <StatusIndicator status="idle" label="Idle" />
              </div>
            ))}
          </div>
        </Card>

        <Card title="Quick Actions" subtitle="Navigate directly to core workflows">
          <div className="space-y-2.5">
            <Link to="/app/report-lost" className="block">
              <Button
                variant="primary"
                className="w-full justify-start"
                icon={FileSearch}
              >
                Report Lost Item
              </Button>
            </Link>
            <Link to="/app/report-found" className="block">
              <Button
                variant="secondary"
                className="w-full justify-start"
                icon={FilePlus2}
              >
                Report Found Item
              </Button>
            </Link>
            <Link to="/app/explore" className="block">
              <Button
                variant="outline"
                className="w-full justify-start"
                icon={Compass}
              >
                Explore Public Items
              </Button>
            </Link>
            <Link to="/app/detective" className="block">
              <Button
                variant="outline"
                className="w-full justify-start"
                icon={Bot}
              >
                Ask Findora Detective
              </Button>
            </Link>
            <Link to="/app/verification" className="block">
              <Button
                variant="outline"
                className="w-full justify-start"
                icon={CheckCircle2}
              >
                Ownership Verification
              </Button>
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}
