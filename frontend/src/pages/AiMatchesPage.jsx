import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RefreshCw, Scale, Sparkles } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import MatchCard from '../components/MatchCard';
import Modal from '../components/Modal';
import { MATCH_SCORING_WEIGHTS } from '../utils';
import { claimService } from '../services/claimService';
import { matchService } from '../services/matchService';
import { extractApiError, resolveMediaUrl } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function AiMatchesPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [matches, setMatches] = useState([]);
  const [myClaims, setMyClaims] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [sortBy, setSortBy] = useState('score_desc');
  const [loading, setLoading] = useState(true);
  const [claimingMatchId, setClaimingMatchId] = useState(null);
  const [error, setError] = useState(null);
  const [selectedMatch, setSelectedMatch] = useState(null);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, claimsData] = await Promise.all([
        matchService.listMatches(),
        claimService.listMyClaims().catch(() => []),
      ]);
      setMatches(Array.isArray(data) ? data : []);
      setMyClaims(Array.isArray(claimsData) ? claimsData : []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load AI matches.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const handleVerifyOwnership = async (match) => {
    if (match.status === 'Recovered') {
      addToast({ type: 'info', title: 'Already Recovered', message: 'This matched item has already been recovered.' });
      return;
    }
    const existing = myClaims.find(
      (c) =>
        c.match_id === match.id &&
        !['rejected', 'cancelled', 'expired', 'recovered'].includes(c.claim_status)
    );
    if (existing) {
      navigate(`/app/verification?claimId=${existing.id}`);
      return;
    }

    setClaimingMatchId(match.id);
    try {
      const created = await claimService.createClaim(match.id);
      addToast({
        type: 'success',
        title: `Ownership Claim Created (${created.claim_key})`,
        message: 'Opening confidential verification challenge...',
      });
      navigate(`/app/verification?claimId=${created.id}`);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Unable to Initiate Claim',
        message: extractApiError(err, 'Only the lost-item owner can claim this match.'),
      });
    } finally {
      setClaimingMatchId(null);
    }
  };

  const filteredMatches = useMemo(() => {
    const filtered = matches.filter((m) => {
      if (categoryFilter && m.lost_item?.category !== categoryFilter && m.found_item?.category !== categoryFilter) {
        return false;
      }
      if (classFilter && !(m.match_classification || '').toLowerCase().includes(classFilter)) {
        return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'score_asc') return Number(a.overall_score) - Number(b.overall_score);
      if (sortBy === 'newest') return new Date(b.created_at) - new Date(a.created_at);
      return Number(b.overall_score) - Number(a.overall_score);
    });
  }, [matches, categoryFilter, classFilter, sortBy]);

  return (
    <div className="space-y-6">
      {/* Scoring Architecture Design */}
      <Card
        title="Explainable AI Match Scoring"
        subtitle="Real multi-agent weighted similarity (weights redistribute proportionally when an image is unavailable)"
        action={
          <div className="flex items-center gap-2">
            <Badge variant="primary">40 / 30 / 20 / 10 Model</Badge>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadMatches}>
              Refresh
            </Button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MATCH_SCORING_WEIGHTS.map((axis) => (
            <div
              key={axis.key}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">
                  {axis.label}
                </span>
                <span className="text-sm font-bold text-[#6D28D9]">
                  {axis.weight}%
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${axis.weight}%`, backgroundColor: axis.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner label="Loading AI potential matches from SQLite..." />
      ) : error ? (
        <ErrorState
          title="Could Not Load AI Matches"
          message={error}
          onRetry={loadMatches}
        />
      ) : matches.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No Potential Matches Yet"
          description="No potential matches yet. Submit a lost or found item to begin an investigation."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Link to="/app/report-lost">
                <Button variant="primary" size="sm">
                  Report Lost Item
                </Button>
              </Link>
              <Link to="/app/report-found">
                <Button variant="outline" size="sm">
                  Report Found Item
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter matches by classification"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#0F172A]"
              >
                <option value="">All Classifications</option>
                <option value="strong">Strong Potential Match</option>
                <option value="possible">Possible Match</option>
              </select>
              <select
                aria-label="Filter matches by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#0F172A]"
              >
                <option value="">All Categories</option>
                {Array.from(new Set(matches.map((m) => m.lost_item?.category).filter(Boolean))).map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <select
                aria-label="Sort matches"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#0F172A]"
              >
                <option value="score_desc">Highest Similarity</option>
                <option value="score_asc">Lowest Similarity</option>
                <option value="newest">Most Recent</option>
              </select>
            </div>
            <span className="text-[#64748B]">
              Showing {filteredMatches.length} of {matches.length} • Heuristic similarity estimates, not proof of ownership
            </span>
          </div>

          {filteredMatches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              onViewMatch={setSelectedMatch}
              onVerifyOwnership={handleVerifyOwnership}
            />
          ))}
        </div>
      )}

      {/* Side-by-Side Comparison Modal */}
      <Modal
        isOpen={Boolean(selectedMatch)}
        onClose={() => setSelectedMatch(null)}
        title="Side-by-Side Match Comparison"
        subtitle={
          selectedMatch
            ? `MATCH-${selectedMatch.id} • Overall ${Number(selectedMatch.overall_score).toFixed(1)}% (${selectedMatch.match_classification})`
            : ''
        }
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setSelectedMatch(null)}>
              Close
            </Button>
            <Button
              variant="primary"
              icon={Scale}
              loading={claimingMatchId === selectedMatch?.id}
              onClick={() => {
                const m = selectedMatch;
                setSelectedMatch(null);
                if (m) handleVerifyOwnership(m);
              }}
            >
              Verify Ownership
            </Button>
          </>
        }
      >
        {selectedMatch && (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              {[
                { label: 'Lost Report', item: selectedMatch.lost_item, tone: 'warning', box: 'border-amber-200 bg-amber-50/40' },
                { label: 'Found Report', item: selectedMatch.found_item, tone: 'success', box: 'border-emerald-200 bg-emerald-50/40' },
              ].map((col) => (
                <div key={col.label} className={`space-y-2.5 rounded-xl border p-4 text-xs ${col.box}`}>
                  <Badge variant={col.tone}>{col.item.report_key}</Badge>
                  {col.item.image_url && (
                    <img
                      src={resolveMediaUrl(col.item.image_url)}
                      alt={col.item.item_name}
                      className="h-36 w-full rounded-lg object-cover border border-[#E2E8F0]"
                    />
                  )}
                  <h4 className="text-sm font-bold text-[#0F172A]">
                    {col.item.item_name}
                  </h4>
                  <p className="text-[#64748B]">{col.item.description}</p>
                  <p>
                    <strong>Location:</strong> {col.item.location}
                  </p>
                  <p>
                    <strong>Date/Time:</strong> {col.item.event_date} {col.item.event_time}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
              <p className="text-[#0F172A]">
                <strong>Explanation:</strong> {selectedMatch.explanation}
              </p>
              {selectedMatch.matching_evidence?.length > 0 && (
                <p className="text-emerald-800">
                  <strong>Matching Evidence:</strong>{' '}
                  {selectedMatch.matching_evidence.join('; ')}
                </p>
              )}
              {selectedMatch.conflicting_evidence?.length > 0 && (
                <p className="text-red-700">
                  <strong>Conflicting Evidence:</strong>{' '}
                  {selectedMatch.conflicting_evidence.join('; ')}
                </p>
              )}
              {selectedMatch.missing_evidence?.length > 0 && (
                <p className="text-amber-800">
                  <strong>Missing Information:</strong>{' '}
                  {selectedMatch.missing_evidence.join('; ')}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
