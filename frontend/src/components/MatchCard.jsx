import React from 'react';
import { ArrowLeftRight, Package, ShieldCheck, Eye } from 'lucide-react';
import Badge from './Badge';
import Button from './Button';
import { MATCH_SCORING_WEIGHTS } from '../utils/constants';

export default function MatchCard({ match, onViewMatch, onVerifyOwnership }) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex items-center gap-2">
          <Badge variant="primary">{match.id}</Badge>
          <Badge variant="warning">{match.status}</Badge>
        </div>
        <div className="text-right">
          <span className="text-xs font-medium text-[#64748B]">Overall Similarity</span>
          <p className="text-lg font-bold text-[#0F172A]">
            {match.overallScore !== null ? `${match.overallScore}%` : 'Pending Backend'}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-center">
        {[
          { label: 'Lost Report', item: match.lostItem, tone: 'warning' },
          null,
          { label: 'Found Report', item: match.foundItem, tone: 'success' },
        ].map((entry, idx) =>
          entry === null ? (
            <div key={idx} className="hidden justify-center md:flex">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-50 text-[#6D28D9]">
                <ArrowLeftRight className="h-4 w-4" />
              </div>
            </div>
          ) : (
            <div
              key={entry.label}
              className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
            >
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E2E8F0]">
                {entry.item.imageUrl ? (
                  <img
                    src={entry.item.imageUrl}
                    alt={entry.item.name}
                    className="h-full w-full rounded-xl object-cover"
                  />
                ) : (
                  <Package className="h-6 w-6 text-slate-400" />
                )}
              </div>
              <div className="min-w-0">
                <Badge variant={entry.tone}>{entry.label}</Badge>
                <p className="mt-1 truncate text-sm font-semibold text-[#0F172A]">
                  {entry.item.name}
                </p>
                <p className="truncate text-xs text-[#64748B]">{entry.item.location}</p>
              </div>
            </div>
          )
        )}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {MATCH_SCORING_WEIGHTS.map((axis) => {
          const detail = match.weights?.[axis.key];
          return (
            <div
              key={axis.key}
              className="rounded-xl border border-[#E2E8F0] bg-white p-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#0F172A]">{axis.label}</span>
                <span className="font-semibold text-[#6D28D9]">
                  Weight {axis.weight}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full"
                  style={{ width: '0%', backgroundColor: axis.color }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B]">
                {detail?.note || 'Pending MatchingAgent'}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
        <p className="text-xs leading-relaxed text-[#0F172A]">
          <span className="font-semibold text-[#4F46E5]">AI Matching Explanation: </span>
          {match.explanation}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-[#64748B]">
          Similarity scores never verify ownership automatically.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={Eye}
            onClick={() => onViewMatch?.(match)}
          >
            View Match
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={ShieldCheck}
            onClick={() => onVerifyOwnership?.(match)}
          >
            Verify Ownership
          </Button>
        </div>
      </div>
    </div>
  );
}
