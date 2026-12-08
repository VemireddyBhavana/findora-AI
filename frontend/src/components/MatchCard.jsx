import React from 'react';
import { ArrowLeftRight, Calendar, Eye, MapPin, Package, ShieldCheck } from 'lucide-react';
import Badge from './Badge';
import Button from './Button';
import { MATCH_SCORING_WEIGHTS } from '../utils/constants';
import { resolveMediaUrl } from '../services/api';

function getClassificationBadge(classification) {
  if (!classification) return 'neutral';
  const lower = classification.toLowerCase();
  if (lower.includes('strong')) return 'success';
  if (lower.includes('possible')) return 'warning';
  return 'neutral';
}

export default function MatchCard({ match, onViewMatch, onVerifyOwnership }) {
  const lost = match.lost_item;
  const found = match.found_item;

  const axisScoreMap = {
    image: match.image_similarity,
    description: match.description_similarity,
    location: match.location_similarity,
    time: match.time_similarity,
  };

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary">MATCH-{match.id}</Badge>
          <Badge variant={getClassificationBadge(match.match_classification)}>
            {match.match_classification}
          </Badge>
          {match.investigation_status && (
            <Badge variant="neutral">Investigation: {match.investigation_status}</Badge>
          )}
        </div>
        <div className="text-right">
          <span className="text-xs font-medium text-[#64748B]">Overall Similarity</span>
          <p className="text-xl font-bold text-[#0F172A]">
            {Number(match.overall_score).toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Lost vs Found Side-by-Side Preview */}
      <div className="mt-5 grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-center">
        {[
          { label: 'Lost Report', item: lost, tone: 'warning' },
          null,
          { label: 'Found Report', item: found, tone: 'success' },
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
              className="flex items-center gap-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
            >
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                {entry.item?.image_url ? (
                  <img
                    src={resolveMediaUrl(entry.item.image_url)}
                    alt={entry.item.item_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Package className="h-6 w-6 text-slate-400" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Badge variant={entry.tone}>{entry.item?.report_key}</Badge>
                  <span className="text-[11px] text-[#64748B]">{entry.item?.category}</span>
                </div>
                <p className="mt-1 truncate text-sm font-semibold text-[#0F172A]">
                  {entry.item?.item_name}
                </p>
                <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 text-[#6D28D9]" />
                    {entry.item?.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-[#4F46E5]" />
                    {entry.item?.event_date}
                  </span>
                </div>
              </div>
            </div>
          )
        )}
      </div>

      {/* Individual Score Breakdown */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {MATCH_SCORING_WEIGHTS.map((axis) => {
          const score = axisScoreMap[axis.key];
          const hasScore = score !== null && score !== undefined;
          return (
            <div
              key={axis.key}
              className="rounded-xl border border-[#E2E8F0] bg-white p-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#0F172A]">{axis.label}</span>
                <span className="font-bold text-[#6D28D9]">
                  {hasScore ? `${Number(score).toFixed(1)}%` : 'N/A'}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${hasScore ? Math.min(100, Math.max(0, score)) : 0}%`,
                    backgroundColor: axis.color,
                  }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B]">
                {hasScore ? `Weight: ${axis.weight}%` : 'Missing — weight redistributed'}
              </p>
            </div>
          );
        })}
      </div>

      {/* Explanation & Evidence */}
      <div className="mt-4 space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 text-xs">
        <p className="leading-relaxed text-[#0F172A]">
          <span className="font-semibold text-[#4F46E5]">AI Matching Explanation: </span>
          {match.explanation}
        </p>
        {match.matching_evidence?.length > 0 && (
          <p className="text-[11px] text-emerald-800">
            <strong>Matching:</strong> {match.matching_evidence.join(' • ')}
          </p>
        )}
        {match.conflicting_evidence?.length > 0 && (
          <p className="text-[11px] text-red-700">
            <strong>Conflicting:</strong> {match.conflicting_evidence.join(' • ')}
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-[#64748B]">
          Created {new Date(match.created_at).toLocaleString()} • Model:{' '}
          {match.analysis_model || 'gemini'} • Similarity is not proof of ownership.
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
            {match.status === 'Recovered'
              ? 'Recovered'
              : 'Verify Ownership'}
          </Button>
        </div>
      </div>
    </div>
  );
}
