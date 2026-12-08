import React, { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Activity,
  Bot,
  CheckCircle2,
  Compass,
  FilePlus2,
  FileSearch,
  Package,
  PackageCheck,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import StatusIndicator from '../components/StatusIndicator';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import { SkeletonCard } from '../components/LoadingSpinner';
import { agentService } from '../services/agentService';
import { dashboardService } from '../services/dashboardService';
import { extractApiError, resolveMediaUrl } from '../services/api';

export default function DashboardPage() {
  const { health, aiStatus, refreshSystemStatus, refreshUnreadCount } =
    useOutletContext();
  const [stats, setStats] = useState(null);
  const [agents, setAgents] = useState([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(null);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      const [data, agentRows] = await Promise.all([
        dashboardService.getStats(),
        agentService.getAgentsOverview().catch(() => []),
      ]);
      setStats(data);
      setAgents(Array.isArray(agentRows) ? agentRows : []);
    } catch (err) {
      setStatsError(extractApiError(err, 'Unable to load dashboard statistics.'));
      setStats(null);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleRefreshAll = () => {
    refreshSystemStatus();
    refreshUnreadCount?.();
    loadStats();
  };

  const overviewStats = [
    {
      label: 'Total Lost Reports',
      value: stats ? stats.total_lost_reports : '—',
      note: stats ? 'Verified SQLite count' : 'Unavailable',
      icon: FileSearch,
      tone: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Total Found Reports',
      value: stats ? stats.total_found_reports : '—',
      note: stats ? 'Verified SQLite count' : 'Unavailable',
      icon: FilePlus2,
      tone: 'text-[#16A34A] bg-emerald-50',
    },
    {
      label: 'AI Matches',
      value: stats ? stats.total_ai_matches : '—',
      note: stats
        ? `${stats.active_investigations} active • ${stats.completed_investigations} completed inv.`
        : 'Unavailable',
      icon: Sparkles,
      tone: 'text-[#6D28D9] bg-violet-50',
    },
    {
      label: 'Recovered Items',
      value: stats ? stats.total_recovered_items : '—',
      note: stats
        ? `${stats.active_claims ?? 0} active claims • ${stats.pending_review_claims ?? 0} awaiting review`
        : 'Unavailable',
      icon: PackageCheck,
      tone: 'text-[#4F46E5] bg-indigo-50',
    },
  ];

  return (
    <div className="space-y-6">
      {(health.error || statsError) && !loadingStats && (
        <ErrorState
          title="Backend Data Request Failed"
          message={statsError || health.error}
          onRetry={handleRefreshAll}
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
              onClick={handleRefreshAll}
            >
              Refresh
            </Button>
          </div>
        </div>
      </section>

      {/* Four Overview Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loadingStats
          ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
          : overviewStats.map((stat) => {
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

      {/* Charts Section (Database-derived) */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Report & Recovery Activity"
          subtitle="Derived from actual lost and found report dates in SQLite"
        >
          {!stats?.activity_over_time?.length ? (
            <EmptyState
              icon={Activity}
              title="No Activity Data Yet"
              description="Submit a lost or found item report to see database-derived activity trends."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.activity_over_time}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="lost"
                    name="Lost"
                    stroke="#F59E0B"
                    fill="#FEF3C7"
                  />
                  <Area
                    type="monotone"
                    dataKey="found"
                    name="Found"
                    stroke="#4F46E5"
                    fill="#E0E7FF"
                  />
                  <Area
                    type="monotone"
                    dataKey="recovered"
                    name="Recovered"
                    stroke="#16A34A"
                    fill="#DCFCE7"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          title="Lost vs Found Category Distribution"
          subtitle="Real category counts aggregated from SQLite"
        >
          {!stats?.category_distribution?.length ? (
            <EmptyState
              icon={Compass}
              title="No Category Records Yet"
              description="Category distribution will appear as soon as lost or found items are reported."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.category_distribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="lost" name="Lost" fill="#6D28D9" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="found" name="Found" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </section>

      {/* Investigation, Match Score & Agent Execution Analytics */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Match Similarity & Investigation Status"
          subtitle="Real distributions computed from SQLite matches & investigations"
          action={
            <Badge variant="primary">
              Recovery Rate:{' '}
              {stats?.recovery_rate !== null && stats?.recovery_rate !== undefined
                ? `${stats.recovery_rate}% (${stats.completed_recoveries}/${stats.total_claims} claims)`
                : 'N/A (0 claims)'}
            </Badge>
          }
        >
          {!stats?.match_score_distribution?.length && !stats?.investigation_status_distribution?.length ? (
            <EmptyState
              icon={Sparkles}
              title="No Match or Investigation Analytics Yet"
              description="Submit reports to trigger investigations and populate real match score bands."
            />
          ) : (
            <div className="h-64 w-full" role="img" aria-label="Match score and investigation distribution chart">
              <p className="sr-only">
                Match score and investigation distribution summary:{' '}
                {(stats.match_score_distribution?.length
                  ? stats.match_score_distribution.map((b) => `${b.bucket}: ${b.count}`)
                  : stats.investigation_status_distribution.map((x) => `${x.status}: ${x.count}`)
                ).join(', ')}
              </p>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    stats.match_score_distribution?.length
                      ? stats.match_score_distribution
                      : stats.investigation_status_distribution.map((x) => ({
                          bucket: x.status,
                          count: x.count,
                        }))
                  }
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Records" fill="#6D28D9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          title="AI Agent Execution Telemetry"
          subtitle="Completed vs failed runs per agent from persisted AgentLog rows"
        >
          {!stats?.agent_execution_stats?.length ? (
            <EmptyState
              icon={Bot}
              title="No Agent Execution Telemetry Yet"
              description="Real agent run counts and durations appear after the first investigation."
            />
          ) : (
            <div className="h-64 w-full" role="img" aria-label="AI agent execution telemetry chart">
              <p className="sr-only">
                AI agent runs summary:{' '}
                {stats.agent_execution_stats
                  .map((a) => `${a.agent_name} completed ${a.completed_runs} failed ${a.failed_runs}`)
                  .join(', ')}
              </p>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.agent_execution_stats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="agent_name" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="completed_runs" name="Completed" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="failed_runs" name="Failed" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </section>

      {/* Recent Reports & Recent AI Activity */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Recent Public Reports"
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
          {!stats?.recent_reports?.length ? (
            <EmptyState
              icon={FileSearch}
              title="No Reports Submitted Yet"
              description="Submitted lost and found items will appear here immediately after saving."
            />
          ) : (
            <div className="space-y-3">
              {stats.recent_reports.map((item) => {
                const imgSrc = resolveMediaUrl(item.image_url);
                return (
                  <div
                    key={item.report_key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={item.item_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-5 w-5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant={item.type === 'lost' ? 'warning' : 'success'}>
                            {item.type === 'lost' ? 'Lost' : 'Found'}
                          </Badge>
                          <span className="text-[11px] text-[#64748B]">
                            {item.category}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-semibold text-[#0F172A]">
                          {item.item_name}
                        </p>
                        <p className="truncate text-xs text-[#64748B]">
                          {item.location}
                        </p>
                      </div>
                    </div>
                    <Badge variant="primary">{item.status}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          title="Recent AI Investigation Activity"
          subtitle={
            stats
              ? `Active: ${stats.active_investigations} • Completed: ${stats.completed_investigations} • Issues/Failed: ${stats.failed_investigations}`
              : 'Autonomous multi-agent execution events'
          }
          action={
            <Link
              to="/app/investigation"
              className="text-xs font-semibold text-[#6D28D9] hover:underline"
            >
              Open Monitor
            </Link>
          }
        >
          {!stats?.recent_ai_activity?.length ? (
            <EmptyState
              icon={Sparkles}
              title="No AI Activity Yet"
              description="Submit a lost or found report to automatically trigger Orchestrator, Vision, Context, Matching, and Notification agents."
            />
          ) : (
            <div className="space-y-2.5">
              {stats.recent_ai_activity.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F172A]">
                      {log.agent_name} — <span className="text-[#4F46E5]">{log.action}</span>
                    </p>
                    {log.output_summary && (
                      <p className="mt-0.5 truncate text-[#64748B]">
                        {log.output_summary}
                      </p>
                    )}
                  </div>
                  <StatusIndicator status={log.status} label={log.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>

      {/* Agent Activity Overview & Quick Actions */}
      <section className="grid gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Multi-Agent Pipeline Overview"
          subtitle="Real status derived from agent execution logs"
          action={
            <Link to="/app/investigation">
              <Button variant="outline" size="sm" icon={Activity}>
                Open Monitor
              </Button>
            </Link>
          }
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#0F172A]">
                    {agent.name}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B]">
                    {agent.latest_action}
                  </p>
                </div>
                <StatusIndicator
                  status={
                    agent.status === 'pending_implementation'
                      ? 'pending'
                      : agent.status
                  }
                  label={
                    agent.status === 'pending_implementation'
                      ? 'Phase 5'
                      : agent.status
                  }
                />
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
            <Link to="/app/matches" className="block">
              <Button
                variant="outline"
                className="w-full justify-start"
                icon={Sparkles}
              >
                Inspect AI Matches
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
