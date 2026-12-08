import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Lock, ShieldCheck } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Input from '../components/Input';
import EmptyState from '../components/EmptyState';
import StatusIndicator from '../components/StatusIndicator';
import { useToast } from '../context/ToastContext';

export default function OwnershipVerificationPage() {
  const { addToast } = useToast();

  // Dynamic challenge will load from GET /api/verification/:matchId in Phase 5.
  const activeChallenge = null;
  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!activeChallenge) return;

    const nextErrors = {};
    activeChallenge.questions.forEach((q) => {
      if (!answers[q.id]?.trim()) {
        nextErrors[q.id] = 'Answer is required.';
      }
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    addToast({
      type: 'warning',
      title: 'Verification Backend Pending (Phase 5)',
      message:
        'Ownership evaluation must be performed by VerificationAgent on the backend.',
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <p>
            <strong>Verification Engine Pending (Phase 5):</strong> Confidential
            ownership questions are generated dynamically by{' '}
            <code>VerificationAgent</code> from hidden found-item traits. Correct
            answers are never exposed to the browser, and ownership is never
            approved by frontend logic.
          </p>
        </div>
      </div>

      <Card
        title="Potential Match Verification"
        subtitle="Secure anti-fraud ownership challenge"
        action={<StatusIndicator status="pending" label="Pending Backend / AI" />}
      >
        {!activeChallenge ? (
          <EmptyState
            icon={Lock}
            title="No Active Verification Challenge"
            description="Select a detected AI match once Phase 4/5 matching and VerificationAgent endpoints are implemented to receive dynamic confidential ownership questions."
            action={
              <Link to="/app/matches">
                <Button variant="outline" size="sm">
                  Go to AI Matches
                </Button>
              </Link>
            }
          />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Match: {activeChallenge.matchId}</span>
              <Badge variant="primary">
                Remaining Attempts: {activeChallenge.remainingAttempts}
              </Badge>
            </div>

            {activeChallenge.questions.map((q, idx) => (
              <Input
                key={q.id}
                label={`${idx + 1}. ${q.prompt}`}
                name={q.id}
                value={answers[q.id] || ''}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
                error={errors[q.id]}
                required
              />
            ))}

            <div className="flex justify-end">
              <Button type="submit" variant="primary" icon={ShieldCheck}>
                Submit Verification
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
