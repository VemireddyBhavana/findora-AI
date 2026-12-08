import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Scale, Sparkles } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import MatchCard from '../components/MatchCard';
import Modal from '../components/Modal';
import { MATCH_SCORING_WEIGHTS } from '../utils';

export default function AiMatchesPage() {
  const navigate = useNavigate();
  const [selectedMatch, setSelectedMatch] = useState(null);

  // Real matches will load from GET /api/matches in Phase 4; zero dummy matches.
  const matches = [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <p>
            <strong>AI Matching Integration Pending (Phase 4):</strong> Similarity
            scores are computed server-side by <code>MatchingAgent</code> and weights
            are adjusted when images are absent. Similarity scores never establish
            verified ownership.
          </p>
        </div>
        <Badge variant="warning">Pending AI</Badge>
      </div>

      {/* Scoring Architecture Design */}
      <Card
        title="Explainable Match Scoring Design"
        subtitle="Server-side weight allocation (re-normalized automatically when an item image is absent)"
        action={<Badge variant="primary">40 / 30 / 20 / 10 Model</Badge>}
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

      {matches.length === 0 ? (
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
              onVerifyOwnership={() => navigate('/app/verification')}
            />
          ))}
        </div>
      )}

      {/* Side-by-Side Comparison Modal (ready for Phase 4 real match payloads) */}
      <Modal
        isOpen={Boolean(selectedMatch)}
        onClose={() => setSelectedMatch(null)}
        title="Side-by-Side Match Comparison"
        subtitle={selectedMatch ? `Match Reference: ${selectedMatch.id}` : ''}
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
                setSelectedMatch(null);
                navigate('/app/verification');
              }}
            >
              Proceed to Verification
            </Button>
          </>
        }
      >
        {selectedMatch && (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-xs">
                <Badge variant="warning">Lost Report</Badge>
                <h4 className="text-sm font-bold text-[#0F172A]">
                  {selectedMatch.lostItem.name}
                </h4>
                <p className="text-[#64748B]">{selectedMatch.lostItem.description}</p>
              </div>
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
                <Badge variant="success">Found Report</Badge>
                <h4 className="text-sm font-bold text-[#0F172A]">
                  {selectedMatch.foundItem.name}
                </h4>
                <p className="text-[#64748B]">{selectedMatch.foundItem.description}</p>
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
              {selectedMatch.explanation}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
