import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { matchService } from '../services/matchService';
import { extractApiError, resolveMediaUrl } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function AiMatchesPage() {
  const { addToast } = useToast();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMatch, setSelectedMatch] = useState(null);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await matchService.listMatches();
      setMatches(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load AI matches.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const handleVerifyNotice = (match) => {
    addToast({
      type: 'info',
      title: 'Ownership Verification Activates in Phase 5',
      message: `MATCH-${match.id} is saved and ready. Dynamic confidential verification Q&A and QR recovery will be implemented in Phase 5.`,
    });
  };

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
          {matches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              onViewMatch={setSelectedMatch}
              onVerifyOwnership={handleVerifyNotice}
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
              onClick={() => {
                const m = selectedMatch;
                setSelectedMatch(null);
                if (m) handleVerifyNotice(m);
              }}
            >
              Verify Ownership (Phase 5 Pending)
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
