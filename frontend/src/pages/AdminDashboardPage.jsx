import React from 'react';
import { Inbox, QrCode, ShieldAlert } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import EmptyState from '../components/EmptyState';

export default function AdminDashboardPage() {
  // Real claims, collection codes, and reports will load from Phase 3/5 admin endpoints.
  const pendingClaims = [];
  const reports = [];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 text-xs text-amber-950">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <p>
            <strong>Pending Backend Authorization (Phase 3/5):</strong> Admin
            access control, ownership claim approvals, single-use collection codes,
            and QR verification must be validated strictly by the backend. No
            frontend-only approvals or fake codes are generated here.
          </p>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Pending Claims', value: '—', note: 'Awaiting data (Phase 5 API)' },
          { label: 'Awaiting Collection', value: '—', note: 'Awaiting data (RecoveryAgent)' },
          { label: 'Approved Recoveries', value: '—', note: 'Awaiting data (Phase 5 API)' },
          { label: 'Total Reports', value: '—', note: 'Awaiting data (Phase 3 API)' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-medium text-[#64748B]">{stat.label}</p>
            <p className="mt-2 text-2xl font-bold text-[#0F172A]">{stat.value}</p>
            <p className="mt-1 text-[11px] text-[#64748B]">{stat.note}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pending Ownership Claims */}
        <Card
          className="lg:col-span-2"
          title="Pending Ownership Claims"
          subtitle="Claims awaiting admin verification review"
          action={<Badge variant="warning">Pending Backend</Badge>}
        >
          {pendingClaims.length === 0 && (
            <EmptyState
              icon={Inbox}
              title="No Pending Ownership Claims"
              description="Verified claim submissions and VerificationAgent assessments will appear here for authorized administrator approval or rejection in Phase 5."
            />
          )}
        </Card>

        {/* Secure Item Collection & QR Code Display Area */}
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
              Single-use collection codes and QR codes are issued exclusively by
              RecoveryAgent after backend claim approval in Phase 5.
            </p>
          </div>
        </Card>
      </div>

      {/* Report Management Table */}
      <Card
        title="Report Management"
        subtitle="Persisted lost and found reports from SQLite"
        action={<Badge variant="warning">Pending Backend</Badge>}
      >
        {reports.length === 0 && (
          <EmptyState
            icon={Inbox}
            title="No Database Reports Yet"
            description="All real lost and found reports will appear in this table once Phase 3 database persistence is active."
          />
        )}
      </Card>
    </div>
  );
}
