import React, { useCallback, useEffect, useState } from 'react';
import { Inbox, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import { adminService } from '../services/adminService';
import { extractApiError } from '../services/api';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAdminStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getStats();
      setStats(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch administrator statistics.'));
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminStats();
  }, [loadAdminStats]);

  if (loading) {
    return <LoadingSpinner label="Loading administrator metrics..." />;
  }

  if (error) {
    return (
      <ErrorState
        title="Administrator Endpoint Error"
        message={error}
        onRetry={loadAdminStats}
      />
    );
  }

  const statCards = [
    { label: 'Total Users', value: stats?.total_users ?? '—' },
    {
      label: 'Total Reports',
      value:
        stats !== null
          ? stats.total_lost_reports + stats.total_found_reports
          : '—',
    },
    { label: 'Total AI Matches', value: stats?.total_matches ?? '—' },
    { label: 'Approved Recoveries', value: stats?.total_recoveries ?? '—' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-3.5 text-xs text-[#0F172A]">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#4F46E5]" />
          <p>
            <strong>Administrator Console:</strong> Authenticated admin metrics
            loaded from SQLite. Claim approvals and QR recovery tokens activate in
            Phase 5.
          </p>
        </div>
        <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadAdminStats}>
          Refresh
        </Button>
      </div>

      {/* Overview Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-medium text-[#64748B]">{stat.label}</p>
            <p className="mt-2 text-2xl font-bold text-[#0F172A]">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pending Ownership Claims */}
        <Card
          className="lg:col-span-2"
          title="Pending Ownership Claims"
          subtitle="VerificationAgent claims awaiting admin decision"
          action={<Badge variant="warning">Pending Phase 5</Badge>}
        >
          <EmptyState
            icon={Inbox}
            title="No Pending Ownership Claims"
            description="Claim verification and approval workflows will appear here in Phase 5."
          />
        </Card>

        {/* Secure Item Collection */}
        <Card
          title="Secure Item Collection"
          subtitle="Single-use handover code & QR pass"
          action={<Badge variant="primary">RecoveryAgent</Badge>}
        >
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center">
            <QrCode className="h-14 w-14 text-slate-400" />
            <p className="mt-3 text-xs font-semibold text-[#0F172A]">
              No Active Collection Token
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
              Single-use collection codes and QR passes are issued by RecoveryAgent
              after claim approval in Phase 5.
            </p>
          </div>
        </Card>
      </div>

      {/* Report Management Table */}
      <Card
        title="Recent Database Reports"
        subtitle="Real lost and found records stored in SQLite"
      >
        {!stats?.recent_reports?.length ? (
          <EmptyState
            icon={Inbox}
            title="No Database Reports Yet"
            description="All real lost and found reports submitted by users will appear in this management table."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">ID</th>
                  <th className="py-2.5 pr-4 font-semibold">Item</th>
                  <th className="py-2.5 pr-4 font-semibold">Type</th>
                  <th className="py-2.5 pr-4 font-semibold">Category</th>
                  <th className="py-2.5 pr-4 font-semibold">Location</th>
                  <th className="py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {stats.recent_reports.map((item) => (
                  <tr key={item.report_key}>
                    <td className="py-3 pr-4 font-mono text-[11px] text-[#64748B]">
                      {item.report_key}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#0F172A]">
                      {item.item_name}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={item.type === 'lost' ? 'warning' : 'success'}>
                        {item.type}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-[#64748B]">{item.category}</td>
                    <td className="py-3 pr-4 text-[#64748B]">{item.location}</td>
                    <td className="py-3">
                      <Badge variant="primary">{item.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
