import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusIndicator from '../components/StatusIndicator';
import { claimService } from '../services/claimService';
import { verificationService } from '../services/verificationService';
import { extractApiError, resolveMediaUrl } from '../services/api';
import { useToast } from '../context/ToastContext';

function formatCountdown(expiresAt) {
  if (!expiresAt) return '—';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const mins = Math.floor(diffMs / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  return `${mins}m ${String(secs).padStart(2, '0')}s remaining`;
}

export default function OwnershipVerificationPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const claimIdParam = searchParams.get('claimId');

  const [claims, setClaims] = useState([]);
  const [claim, setClaim] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [latestResult, setLatestResult] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const loadVerificationContext = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    try {
      const myClaims = await claimService.listMyClaims();
      const rows = Array.isArray(myClaims) ? myClaims : [];
      setClaims(rows);

      const targetId = claimIdParam ? Number(claimIdParam) : rows[0]?.id;
      if (!targetId) {
        setClaim(null);
        setChallenge(null);
        setLoading(false);
        return;
      }

      const detail = await claimService.getClaim(targetId);
      setClaim(detail);

      try {
        const ch = await verificationService.getChallenge(targetId);
        setChallenge(ch);
      } catch (err) {
        if (err?.response?.status === 404) {
          setChallenge(null);
        } else {
          throw err;
        }
      }
    } catch (err) {
      setPageError(extractApiError(err, 'Unable to load ownership verification details.'));
    } finally {
      setLoading(false);
    }
  }, [claimIdParam]);

  useEffect(() => {
    loadVerificationContext();
  }, [loadVerificationContext]);

  // Trigger periodic 1s re-render via tick so expiryText countdown stays fresh.
  const expiryText = tick >= 0 && challenge?.expires_at ? formatCountdown(challenge.expires_at) : null;

  const handleStartChallenge = async () => {
    if (!claim) return;
    setStarting(true);
    setPageError(null);
    try {
      const ch = await verificationService.startChallenge(claim.id);
      setChallenge(ch);
      setAnswers({});
      const refreshed = await claimService.getClaim(claim.id);
      setClaim(refreshed);
      addToast({
        type: 'success',
        title: 'Verification Challenge Ready',
        message: ch.questions?.length
          ? `${ch.questions.length} AI ownership question(s) generated from confidential records.`
          : 'Insufficient private evidence — escalated to human manual review.',
      });
    } catch (err) {
      const msg = extractApiError(err, 'Failed to generate verification questions.');
      setPageError(msg);
      addToast({ type: 'error', title: 'Verification Unavailable', message: msg });
    } finally {
      setStarting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!challenge || !claim) return;

    const nextErrors = {};
    challenge.questions.forEach((q) => {
      if (!answers[q.question_id]?.trim()) {
        nextErrors[q.question_id] = 'Please provide an answer.';
      }
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setPageError(null);
    try {
      const payload = challenge.questions.map((q) => ({
        question_id: q.question_id,
        answer: answers[q.question_id].trim(),
      }));
      const res = await verificationService.submitAnswers(claim.id, payload);
      setLatestResult(res);
      addToast({
        type: res.verification_status === 'passed' ? 'success' : 'info',
        title: `Verification Evaluated (${Number(res.verification_score ?? 0).toFixed(1)}%)`,
        message: res.verification_summary,
      });
      await loadVerificationContext();
    } catch (err) {
      const msg = extractApiError(err, 'Verification submission failed.');
      setPageError(msg);
      addToast({ type: 'error', title: 'Submission Failed', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReview = async () => {
    if (!claim) return;
    try {
      const updated = await claimService.requestManualReview(claim.id, 'Claimant requested human review.');
      setClaim(updated);
      addToast({
        type: 'info',
        title: 'Escalated to Human Review',
        message: `CLAIM-${claim.id} is now awaiting finder or administrator review.`,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', message: extractApiError(err) });
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading ownership verification challenge..." />;
  }

  if (pageError && !claim) {
    return (
      <ErrorState
        title="Verification Error"
        message={pageError}
        onRetry={loadVerificationContext}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Claim Selector if multiple claims */}
      {claims.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Active Claim:</span>
            {claims.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSearchParams({ claimId: String(c.id) })}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  claim?.id === c.id
                    ? 'bg-violet-50 text-[#6D28D9] border border-violet-200'
                    : 'bg-[#F8FAFC] text-[#64748B] hover:bg-slate-100'
                }`}
              >
                {c.claim_key} • {c.found_item?.item_name}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadVerificationContext}>
            Refresh
          </Button>
        </div>
      )}

      {!claim ? (
        <Card title="Ownership Verification" subtitle="Dynamic confidential Q&A powered by VerificationAgent">
          <EmptyState
            icon={Lock}
            title="No Active Ownership Claim"
            description="Open AI Matches and click Verify Ownership on a matched item to initiate an ownership claim and confidential verification challenge."
            action={
              <Link to="/app/matches">
                <Button variant="primary" size="sm">
                  Go to AI Matches
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          {pageError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {pageError}
            </div>
          )}

          {/* Claim & Matched Item Summary */}
          <Card
            title={`${claim.claim_key} — Ownership Verification`}
            subtitle={`MATCH-${claim.match_id} • VerificationAgent confidential challenge`}
            action={
              <div className="flex items-center gap-2">
                <Badge variant="primary">{claim.claim_status}</Badge>
                <StatusIndicator status={claim.verification_status} label={claim.verification_status} />
              </div>
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { label: 'Your Lost Report', item: claim.lost_item, badge: 'warning' },
                { label: 'Matched Found Report', item: claim.found_item, badge: 'success' },
              ].map((entry) => (
                <div
                  key={entry.label}
                  className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
                >
                  {entry.item?.image_url && (
                    <img
                      src={resolveMediaUrl(entry.item.image_url)}
                      alt={entry.item.item_name}
                      className="h-14 w-14 rounded-lg object-cover border border-[#E2E8F0]"
                    />
                  )}
                  <div className="min-w-0">
                    <Badge variant={entry.badge}>{entry.item?.report_key}</Badge>
                    <p className="mt-1 truncate font-semibold text-[#0F172A]">
                      {entry.item?.item_name}
                    </p>
                    <p className="text-[#64748B]">{entry.item?.location}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-[#0F172A]">
              <p>
                <strong>Verification Rules:</strong> Questions are generated dynamically from non-public item details. Expected answers are never exposed to the browser, and even a high score awaits explicit human approval before QR recovery is enabled.
              </p>
            </div>
          </Card>

          {/* Latest Evaluation Banner */}
          {(latestResult || claim.verification_summary) && (
            <Card
              title="Latest Verification Result"
              subtitle={`Attempts used: ${claim.attempt_count} / ${claim.max_attempts}`}
              action={
                claim.verification_score !== null && claim.verification_score !== undefined && (
                  <Badge variant={claim.verification_score >= 80 ? 'success' : claim.verification_score >= 50 ? 'warning' : 'danger'}>
                    Score: {Number(claim.verification_score).toFixed(1)}%
                  </Badge>
                )
              }
            >
              <p className="text-xs leading-relaxed text-[#0F172A]">
                {latestResult?.verification_summary || claim.verification_summary}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {['approved', 'recovery_ready', 'recovered'].includes(claim.claim_status) && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={QrCode}
                    onClick={() => navigate(`/app/recovery?claimId=${claim.id}`)}
                  >
                    Open Recovery QR Pass
                  </Button>
                )}
                {claim.claim_status === 'verification_failed' && (
                  <Button variant="outline" size="sm" onClick={handleRequestReview}>
                    Request Manual Human Review
                  </Button>
                )}
                <Link to="/app/claims">
                  <Button variant="outline" size="sm">
                    View All Claims
                  </Button>
                </Link>
              </div>
            </Card>
          )}

          {/* Active Challenge Form or Generate Prompt */}
          {!['approved', 'recovery_ready', 'recovered', 'rejected', 'cancelled'].includes(claim.claim_status) && (
            <Card
              title="Confidential Verification Questions"
              subtitle={
                challenge
                  ? `Challenge ${challenge.challenge_id} • Remaining Attempts: ${challenge.remaining_attempts} / ${challenge.max_attempts}`
                  : 'Generate dynamic questions from hidden confidential evidence'
              }
              action={
                expiryText && (
                  <Badge variant={expiryText === 'Expired' ? 'danger' : 'primary'}>
                    <Clock className="mr-1 inline h-3 w-3" />
                    {expiryText}
                  </Badge>
                )
              }
            >
              {!challenge || challenge.verification_status === 'expired' ? (
                <div className="space-y-4 text-center py-4">
                  <p className="text-xs text-[#64748B]">
                    {challenge?.verification_status === 'expired'
                      ? 'Your previous challenge expired. Start a fresh challenge if attempts remain.'
                      : 'Click below to have VerificationAgent inspect private item traits and generate personalized ownership questions.'}
                  </p>
                  <Button
                    variant="primary"
                    icon={ShieldCheck}
                    loading={starting}
                    disabled={claim.attempt_count >= claim.max_attempts}
                    onClick={handleStartChallenge}
                  >
                    {challenge?.verification_status === 'expired'
                      ? 'Generate New Verification Challenge'
                      : 'Start Verification Challenge'}
                  </Button>
                </div>
              ) : challenge.verification_status === 'manual_review_required' ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                  <p>
                    Insufficient confidential item evidence was available for automated AI questioning. Your claim has been routed directly to the finder or administrator for manual human review.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  {challenge.questions.map((q, idx) => (
                    <div key={q.question_id} className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        {idx + 1}. {q.question_text}
                      </label>
                      <textarea
                        rows={2}
                        value={answers[q.question_id] || ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.question_id]: e.target.value,
                          }))
                        }
                        placeholder="Describe your answer carefully..."
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#6D28D9]"
                      />
                      {errors[q.question_id] && (
                        <p className="text-xs text-[#EF4444]">{errors[q.question_id]}</p>
                      )}
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <span className="text-xs text-[#64748B]">
                      Remaining attempts: <strong>{challenge.remaining_attempts}</strong> of {challenge.max_attempts}
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      icon={ShieldCheck}
                      loading={submitting}
                      disabled={challenge.remaining_attempts <= 0 || expiryText === 'Expired'}
                    >
                      Submit Answers for AI Evaluation
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
