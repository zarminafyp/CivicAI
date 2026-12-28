import { Cpu, Info, Sparkles } from 'lucide-react';
import { StatusBadge } from '@/components/common';
import type { Complaint } from '@/types';

interface ComplaintAIPanelProps {
  context?: 'submission' | 'citizen' | 'officer' | 'admin';
  complaint?: Complaint;
}

export function ComplaintAIPanel({ context = 'officer', complaint }: ComplaintAIPanelProps) {
  const ai = complaint?.ai_text_analysis;
  const hasRealClassification =
    Boolean(ai) && ai?.status === 'completed' && ai?.is_placeholder === false;
  const isCitizenView = context === 'citizen' || context === 'submission';
  const threshold = ai?.threshold_applied ?? 0.6;
  const isAboveThreshold =
    typeof ai?.above_threshold === 'boolean'
      ? ai.above_threshold
      : typeof ai?.confidence_score === 'number'
        ? ai.confidence_score >= threshold
        : false;
  const categoryDiffersFromAI =
    Boolean(ai?.predicted_label) &&
    Boolean(complaint?.category?.name) &&
    ai?.predicted_label !== complaint?.category?.name;

  return (
    <div className="rounded-2xl border border-civic-border bg-civic-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-civic-accent/40 bg-civic-accent/15 text-civic-sage">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-display text-sm font-bold text-civic-text">
              {isCitizenView ? 'Automated Intake & Routing' : 'AI Advisory Intelligence'}
            </h3>
            <p className="text-[11px] text-civic-muted">
              {isCitizenView
                ? 'Assists with issue categorization and department coordination'
                : 'Integrated classification & model readiness status'}
            </p>
          </div>
        </div>
        <StatusBadge
          label={
            hasRealClassification
              ? isCitizenView
                ? 'Analysis Complete'
                : 'XLM-R Active'
              : isCitizenView
                ? 'Assisted Intake'
                : 'Advisory Pipeline'
          }
          tone={hasRealClassification ? 'success' : 'accent'}
        />
      </div>

      {hasRealClassification && ai ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-civic-accent/40 bg-civic-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-civic-sage">
                <Sparkles className="h-3.5 w-3.5 text-civic-copper" aria-hidden="true" />
                {isCitizenView ? 'Identified Issue Category' : 'AI Suggested Category (Advisory)'}
              </span>
              {!isCitizenView && typeof ai.confidence_score === 'number' && (
                <span className="font-mono text-xs font-bold text-civic-copper-light">
                  {(ai.confidence_score * 100).toFixed(1)}% score
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="font-display text-base font-bold text-civic-text">
                {ai.predicted_label ?? 'Routed for Authorized Review'}
              </p>
              {!isCitizenView && (
                <StatusBadge
                  label={
                    isAboveThreshold
                      ? `Above ${(threshold * 100).toFixed(0)}% Threshold`
                      : `Low Confidence (< ${(threshold * 100).toFixed(0)}%)`
                  }
                  tone={isAboveThreshold ? 'success' : 'copper'}
                />
              )}
            </div>
            {!isCitizenView && (
              <div className="mt-1.5 space-y-1 text-[11px] text-civic-muted">
                <p>
                  Model: <code className="text-civic-sage">{ai.model_name}</code>
                  {typeof ai.inference_ms === 'number' ? ` (${ai.inference_ms.toFixed(1)} ms)` : ''}
                </p>
                {complaint?.department?.name && (
                  <p>
                    Routed Department:{' '}
                    <strong className="text-civic-text">{complaint.department.name}</strong>
                    {categoryDiffersFromAI ? ' (Human selection differs from AI)' : ''}
                  </p>
                )}
                <p className="text-[10px] leading-snug text-civic-muted/90">
                  {isAboveThreshold
                    ? 'Stored in ai_analyses & ai_suggested_category_id. Citizen category is never auto-overwritten; Admins can confirm or correct department routing in Governance Controls.'
                    : 'Confidence is below threshold: ai_suggested_category_id is withheld and citizen-selected category is preserved for human triage.'}
                </p>
              </div>
            )}
          </div>

          {!isCitizenView && ai.top_probabilities && ai.top_probabilities.length > 0 && (
            <div className="space-y-1.5">
              {ai.top_probabilities.slice(0, 3).map((prob) => (
                <div key={prob.label} className="space-y-1">
                  <div className="flex justify-between text-[11px] text-civic-muted">
                    <span>{prob.label}</span>
                    <span className="font-mono">{(prob.probability * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-civic-bg-secondary">
                    <div
                      className="h-full rounded-full bg-civic-accent"
                      style={{ width: `${Math.min(100, Math.max(4, prob.probability * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 text-xs leading-relaxed text-civic-muted">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-civic-copper" aria-hidden="true" />
            <p>
              {context === 'submission'
                ? 'You do not need to pick a department. After submission, our system analyses your complaint details and automatically routes it to the appropriate municipal department.'
                : isCitizenView
                  ? 'Department routing and automated complaint review update here as soon as the server completes intake processing.'
                  : ai?.status === 'failed'
                    ? `Classification did not complete (${ai.error_message ?? 'inference error'}). Routing continues via confirmed category or admin review.`
                    : 'Text classification runs after complaint creation. XGBoost priority and YOLO pothole/garbage detection remain awaiting model integration.'}
            </p>
          </div>
        </div>
      )}

      {!isCitizenView && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-civic-border bg-civic-bg-secondary px-3 py-2 text-[11px]">
            <span className="min-w-0 font-semibold text-civic-text">Text Classifier (XLM-R)</span>
            <StatusBadge label="Integrated" tone="success" />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-civic-border bg-civic-bg-secondary px-3 py-2 text-[11px]">
            <span className="min-w-0 font-semibold text-civic-text">Duplicate Check (E5 v2.1)</span>
            <StatusBadge label="Integrated" tone="success" />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-civic-border bg-civic-bg-secondary px-3 py-2 text-[11px]">
            <span className="min-w-0 font-semibold text-civic-text">XGBoost Priority</span>
            <StatusBadge label="Awaiting Model" tone="copper" />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-civic-border bg-civic-bg-secondary px-3 py-2 text-[11px]">
            <span className="min-w-0 font-semibold text-civic-text">YOLO (Pothole / Garbage)</span>
            <StatusBadge label="Awaiting Model" tone="copper" />
          </div>
        </div>
      )}
    </div>
  );
}
