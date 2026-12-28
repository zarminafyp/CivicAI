import { AlertTriangle, Check, CopyCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, EmptyState, StatusBadge } from '@/components/common';
import type { ApiError, DuplicateMatchListResponse } from '@/types';
import { formatDisplayDate } from '@/utils';

interface DuplicateReviewPanelProps {
  data: DuplicateMatchListResponse | null;
  onReview: (
    matchId: number | string,
    decision: 'confirmed_duplicate' | 'dismissed',
  ) => Promise<void>;
}

export function DuplicateReviewPanel({ data, onReview }: DuplicateReviewPanelProps) {
  const [busyId, setBusyId] = useState<string | number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleDecision = async (
    matchId: number | string,
    decision: 'confirmed_duplicate' | 'dismissed',
  ) => {
    setBusyId(matchId);
    setFeedback(null);
    try {
      await onReview(matchId, decision);
      setFeedback(
        decision === 'confirmed_duplicate'
          ? 'Marked as confirmed duplicate (no automatic merging occurs).'
          : 'Duplicate suggestion dismissed.',
      );
    } catch (err) {
      setFeedback((err as ApiError)?.message || 'Unable to save review decision.');
    } finally {
      setBusyId(null);
    }
  };

  if (!data || data.items.length === 0) {
    return (
      <Card>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CopyCheck className="h-4.5 w-4.5 text-civic-sage" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-civic-text">
              E5 v2.1 Duplicate Review
            </h2>
          </div>
          <StatusBadge label="No Flagged Matches" tone="sage" />
        </div>
        <EmptyState
          title="No Semantic Duplicate Suggestions"
          description="Sentence Transformer E5 v2.1 evaluates semantic overlap and incident_date conflicts. Suggestions appear here only when flagged for human review."
        />
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <CopyCheck className="h-4.5 w-4.5 text-civic-copper" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-bold text-civic-text">
              E5 v2.1 Semantic Duplicate Suggestions ({data.total})
            </h2>
            <p className="text-[11px] text-civic-muted">
              Advisory flags only &mdash; confirming never merges or deletes complaints automatically.
            </p>
          </div>
        </div>
        <StatusBadge label="Human Review Required" tone="copper" />
      </div>

      {feedback && (
        <p className="rounded-xl border border-civic-border bg-civic-bg-secondary px-3.5 py-2.5 text-xs text-civic-sage">
          {feedback}
        </p>
      )}

      <div className="space-y-3">
        {data.items.map((match) => (
          <div
            key={match.id}
            className="rounded-xl border border-civic-border bg-civic-bg-secondary p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-civic-copper-light">
                  {match.matched_complaint?.tracking_id ?? `Complaint #${match.matched_complaint_id}`}
                </span>
                <StatusBadge duplicateStatus={match.review_status} />
                <span className="rounded-md border border-civic-border bg-civic-card px-2 py-0.5 font-mono text-[11px] font-semibold text-civic-sage">
                  Cosine {match.similarity_score.toFixed(4)} ({(match.similarity_score * 100).toFixed(1)}% &ge; 0.51 threshold)
                </span>
              </div>
              <span className="text-[11px] text-civic-muted">
                Flagged {formatDisplayDate(match.created_at)}
              </span>
            </div>

            {match.matched_complaint && (
              <div className="mt-2.5">
                <p className="text-sm font-semibold text-civic-text">
                  {match.matched_complaint.title}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-civic-muted">
                  {match.matched_complaint.description}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-civic-muted">
                  <span>
                    Candidate Incident Date:{' '}
                    <strong className="font-mono text-civic-text">
                      {match.matched_complaint.incident_date ?? 'Unspecified'}
                    </strong>
                  </span>
                  <span>
                    Source Incident Date:{' '}
                    <strong className="font-mono text-civic-text">
                      {data.incident_date ?? 'Unspecified'}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            {match.date_assessment && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-civic-border bg-civic-card px-3 py-2 text-[11px] text-civic-muted">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-civic-copper" />
                <div>
                  <span className="font-semibold text-civic-text">Date Safety: </span>
                  <code className="font-mono text-civic-sage">
                    {match.date_assessment.date_safety_decision}
                  </code>
                  {match.date_assessment.date_uncertain &&
                    ' (Missing incident_date requires human verification)'}
                </div>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="copper"
                size="sm"
                disabled={match.review_status === 'confirmed_duplicate'}
                isLoading={busyId === match.id}
                onClick={() => handleDecision(match.id, 'confirmed_duplicate')}
                leftIcon={<Check className="h-3.5 w-3.5" />}
              >
                Confirm Duplicate
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={match.review_status === 'dismissed'}
                isLoading={busyId === match.id}
                onClick={() => handleDecision(match.id, 'dismissed')}
                leftIcon={<X className="h-3.5 w-3.5" />}
              >
                Dismiss Suggestion
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
