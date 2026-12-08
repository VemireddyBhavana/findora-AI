import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Inbox,
  QrCode,
  RefreshCw,
  Scale,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import Modal from '../components/Modal';
import { claimService } from '../services/claimService';
import { extractApiError, resolveMediaUrl } from '../services/api';
import { useToast } from '../context/ToastContext';

const STATUS_BADGE = {
  pending_verification: 'warning',
  verification_in_progress: 'primary',
  verification_passed: 'success',
  verification_failed: 'danger',
  awaiting_review: 'warning',
  approved: 'success',
  recovery_ready: 'success',
  recovered: 'primary',
  rejected: 'danger',
  cancelled: 'neutral',
  expired: 'neutral',
};

export default function ClaimsPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [tab, setTab] = useState('mine'); // mine | review
  const [myClaims, setMyClaims] = useState([]);
  const [reviewClaims, setReviewClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionId, setActionId] = useState(null);

  const loadClaims = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mine, review] = await Promise.all([
        claimService.listMyClaims(),
        claimService.listReviewClaims(),
      ]);
      setMyClaims(Array.isArray(mine) ? mine : []);
      setReviewClaims(Array.isArray(review) ? review : []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load ownership claims.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  const handleApprove = async (claim) => {
    setActionId(claim.id);
    try {
      await claimService.approveClaim(claim.id, 'Approved after human verification review.');
      addToast({
        type: 'success',
        title: `Approved ${claim.claim_key}`,
        message: 'Claimant can now generate a single-use recovery QR code.',
      });
      await loadClaims();
    } catch (err) {
      addToast({ type: 'error', title: 'Approval Failed', message: extractApiError(err) });
    } finally {
      setActionId(null);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget || rejectReason.trim().length < 4) return;
    setActionId(rejectTarget.id);
    try {
      await claimService.rejectClaim(rejectTarget.id, rejectReason.trim());
      addToast({
        type: 'info',
        title: `Rejected ${rejectTarget.claim_key}`,
        message: 'Rejection recorded and claimant notified.',
      });
      setRejectTarget(null);
      setRejectReason('');
      await loadClaims();
    } catch (err) {
      addToast({ type: 'error', title: 'Rejection Failed', message: extractApiError(err) });
    } finally {
      setActionId(null);
    }
  };

  const handleCancel = async (claim) => {
    setActionId(claim.id);
    try {
      await claimService.cancelClaim(claim.id);
      addToast({ type: 'info', title: `${claim.claim_key} Cancelled`, message: 'Claim closed cleanly.' });
      await loadClaims();
    } catch (err) {
      addToast({ type: 'error', title: 'Cancel Failed', message: extractApiError(err) });
    } finally {
      setActionId(null);
    }
  };

  const activeRows = tab === 'mine' ? myClaims : reviewClaims;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === 'mine'
                ? 'bg-violet-50 text-[#6D28D9] border border-violet-200'
                : 'text-[#64748B] hover:bg-slate-50'
            }`}
          >
            My Claims ({myClaims.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('review')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === 'review'
                ? 'bg-violet-50 text-[#6D28D9] border border-violet-200'
                : 'text-[#64748B] hover:bg-slate-50'
            }`}
          >
            Finder / Admin Review Queue ({reviewClaims.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/app/recovery">
            <Button variant="outline" size="sm" icon={QrCode}>
              Recovery & Scanner
            </Button>
          </Link>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadClaims}>
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading ownership claims..." />
      ) : error ? (
        <ErrorState title="Claims Load Error" message={error} onRetry={loadClaims} />
      ) : activeRows.length === 0 ? (
        <Card>
          <EmptyState
            icon={tab === 'mine' ? Scale : Inbox}
            title={tab === 'mine' ? 'No Claims Submitted Yet' : 'No Claims to Review'}
            description={
              tab === 'mine'
                ? 'Open AI Matches and click Verify Ownership on a match to begin.'
                : 'When claimants submit verification challenges for items you found, they will appear here for your human decision.'
            }
            action={
              tab === 'mine' ? (
                <Link to="/app/matches">
                  <Button variant="primary" size="sm">
                    Browse AI Matches
                  </Button>
                </Link>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {activeRows.map((claim) => (
            <Card
              key={claim.id}
              title={`${claim.claim_key} — ${claim.found_item?.item_name}`}
              subtitle={`MATCH-${claim.match_id} • Match Score: ${claim.match_score ? `${claim.match_score.toFixed(1)}%` : 'N/A'}`}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={STATUS_BADGE[claim.claim_status] || 'neutral'}>
                    {claim.claim_status}
                  </Badge>
                  {claim.verification_score !== null && claim.verification_score !== undefined && (
                    <Badge variant={claim.verification_score >= 80 ? 'success' : 'warning'}>
                      AI Check: {Number(claim.verification_score).toFixed(1)}%
                    </Badge>
                  )}
                </div>
              }
            >
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  {claim.found_item?.image_url && (
                    <img
                      src={resolveMediaUrl(claim.found_item.image_url)}
                      alt={claim.found_item.item_name}
                      className="h-14 w-14 rounded-lg object-cover border border-[#E2E8F0]"
                    />
                  )}
                  <div className="space-y-1">
                    <p className="text-[#0F172A]">
                      <strong>Lost:</strong> {claim.lost_item?.report_key} ({claim.lost_item?.item_name}) •{' '}
                      <strong>Found:</strong> {claim.found_item?.report_key}
                    </p>
                    <p className="text-[#64748B]">
                      Verification: <strong>{claim.verification_status}</strong> • Attempts: {claim.attempt_count}/{claim.max_attempts}
                      {claim.claimant_name ? ` • Claimant: ${claim.claimant_name}` : ''}
                      {claim.claimant_email ? ` (${claim.claimant_email})` : ''}
                    </p>
                    {claim.storage_location && (
                      <p className="text-emerald-800">
                        <strong>Custody / Collection Point:</strong> {claim.storage_location}
                      </p>
                    )}
                  </div>
                </div>

                {claim.verification_summary && (
                  <p className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-[#0F172A]">
                    <strong>AI Verification Summary:</strong> {claim.verification_summary}
                  </p>
                )}

                {claim.rejection_reason && (
                  <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700">
                    <strong>Rejection Reason:</strong> {claim.rejection_reason}
                  </p>
                )}

                {tab === 'review' && claim.conflicting_evidence?.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                    <strong>Conflicting Evidence Flagged:</strong>{' '}
                    {claim.conflicting_evidence.join(' • ')}
                  </div>
                )}

                {tab === 'review' && claim.submitted_attempts?.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="font-semibold text-[#0F172A]">Latest Submitted Verification Answers:</p>
                    {claim.submitted_attempts[claim.submitted_attempts.length - 1].answers?.map((ans) => (
                      <div key={ans.question_id} className="rounded-lg bg-white p-2 border border-[#E2E8F0]">
                        <span className="font-mono text-[11px] font-semibold text-[#6D28D9]">{ans.question_id}:</span>{' '}
                        <span className="text-[#0F172A]">{ans.answer}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  {tab === 'mine' && (
                    <>
                      {!['approved', 'recovery_ready', 'recovered', 'rejected', 'cancelled'].includes(claim.claim_status) && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            icon={ShieldCheck}
                            onClick={() => navigate(`/app/verification?claimId=${claim.id}`)}
                          >
                            Continue Verification
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            loading={actionId === claim.id}
                            onClick={() => handleCancel(claim)}
                          >
                            Cancel Claim
                          </Button>
                        </>
                      )}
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
                    </>
                  )}

                  {tab === 'review' && (
                    <>
                      {['verification_passed', 'awaiting_review'].includes(claim.claim_status) && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={CheckCircle2}
                          loading={actionId === claim.id}
                          onClick={() => handleApprove(claim)}
                        >
                          Approve Claim
                        </Button>
                      )}
                      {!['recovered', 'rejected', 'cancelled'].includes(claim.claim_status) && (
                        <Button
                          variant="outline"
                          size="sm"
                          icon={XCircle}
                          onClick={() => {
                            setRejectTarget(claim);
                            setRejectReason('');
                          }}
                        >
                          Reject Claim
                        </Button>
                      )}
                      {['approved', 'recovery_ready'].includes(claim.claim_status) && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={QrCode}
                          onClick={() => navigate('/app/recovery')}
                        >
                          Validate Handover QR
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reject Reason Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.claim_key || ''}`}
        subtitle="Provide a clear human reason for rejecting this ownership claim."
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <textarea
            rows={3}
            required
            minLength={4}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejection (e.g., hidden sticker and serial trait did not match)..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#6D28D9]"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={actionId === rejectTarget?.id}
              disabled={rejectReason.trim().length < 4}
            >
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
