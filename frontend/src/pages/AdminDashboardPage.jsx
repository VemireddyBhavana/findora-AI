import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Inbox, QrCode, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import { adminService } from '../services/adminService';
import { claimService } from '../services/claimService';
import { extractApiError } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function AdminDashboardPage() {
  const { addToast } = useToast();
  const [stats, setStats] = useState(null);
  const [reviewClaims, setReviewClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAdminStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, claims] = await Promise.all([
        adminService.getStats(),
        claimService.listReviewClaims().catch(() => []),
      ]);
      setStats(data);
      setReviewClaims(Array.isArray(claims) ? claims : []);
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
    { label: 'Active Claims / Reviews', value: stats ? `${stats.active_claims} (${stats.pending_review_claims} review)` : '—' },
    { label: 'Completed Recoveries', value: stats?.completed_recoveries ?? '—' },
  ];

  const handleQuickApprove = async (claim) => {
    try {
      await claimService.approveClaim(claim.id, 'Approved by administrator.');
      addToast({ type: 'success', title: `Approved ${claim.claim_key}`, message: 'Claim approved for QR recovery.' });
      await loadAdminStats();
    } catch (err) {
      addToast({ type: 'error', title: 'Approval Failed', message: extractApiError(err) });
    }
  };

  const handleQuickReject = async (claim) => {
    try {
      await claimService.rejectClaim(claim.id, 'Rejected during administrator review.');
      addToast({ type: 'info', title: `Rejected ${claim.claim_key}`, message: 'Claim rejected.' });
      await loadAdminStats();
    } catch (err) {
      addToast({ type: 'error', title: 'Reject Failed', message: extractApiError(err) });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-3.5 text-xs text-[#0F172A]">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#4F46E5]" />
          <p>
            <strong>Administrator Console:</strong> Real SQLite statistics, claim review actions, and secure QR recovery management active.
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
          title="Ownership Claim Review Queue"
          subtitle="Live VerificationAgent assessments awaiting human authorization"
          action={<Badge variant="primary">{reviewClaims.length} Claim(s)</Badge>}
        >
          {reviewClaims.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No Pending Ownership Claims"
              description="Submitted ownership verification claims requiring human decision will appear here."
            />
          ) : (
            <div className="space-y-3">
              {reviewClaims.slice(0, 6).map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="primary">{c.claim_key}</Badge>
                      <Badge variant={c.claim_status === 'approved' ? 'success' : 'warning'}>{c.claim_status}</Badge>
                      {c.verification_score !== null && c.verification_score !== undefined && (
                        <span className="font-semibold text-[#0F172A]">
                          Score: {Number(c.verification_score).toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-semibold text-[#0F172A]">
                      {c.found_item?.item_name} — Claimant: {c.claimant_name || `#${c.claimant_id}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {['verification_passed', 'awaiting_review'].includes(c.claim_status) && (
                      <Button variant="primary" size="sm" icon={CheckCircle2} onClick={() => handleQuickApprove(c)}>
                        Approve
                      </Button>
                    )}
                    {!['recovered', 'rejected', 'cancelled'].includes(c.claim_status) && (
                      <Button variant="outline" size="sm" icon={XCircle} onClick={() => handleQuickReject(c)}>
                        Reject
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <div className="pt-1">
                <Link to="/app/claims" className="text-xs font-semibold text-[#6D28D9] hover:underline">
                  Open Full Ownership Claims Review Workspace →
                </Link>
              </div>
            </div>
          )}
        </Card>

        {/* Secure Item Collection */}
        <Card
          title="Secure Item Collection"
          subtitle="Single-use handover code & QR pass"
          action={<Badge variant="success">RecoveryAgent Live</Badge>}
        >
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center">
            <QrCode className="h-14 w-14 text-[#6D28D9]" />
            <p className="mt-3 text-xs font-semibold text-[#0F172A]">
              {stats?.approved_claims ?? 0} Approved Claim(s) Ready
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
              Validate claimant single-use recovery QR codes and confirm physical handovers securely.
            </p>
            <Link to="/app/recovery" className="mt-4">
              <Button variant="primary" size="sm" icon={QrCode}>
                Open Handover Scanner
              </Button>
            </Link>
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
