import { CalendarClock, CheckCircle2, CopyCheck, Eye, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Pagination,
  SelectField,
  StatusBadge,
} from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService } from '@/services/api';
import type {
  ApiError,
  DuplicateReviewStatus,
  GlobalDuplicateQueueItem,
} from '@/types';
import { formatConfidence, formatDisplayDateTime } from '@/utils';

export function AdminDuplicateReviewPage() {
  const { backendConfigured } = useAuth();
  const [items, setItems] = useState<GlobalDuplicateQueueItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 15;

  const [reviewStatus, setReviewStatus] = useState<DuplicateReviewStatus | ''>('flagged');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateUncertainFilter, setDateUncertainFilter] = useState<'all' | 'true' | 'false'>('all');
  const requestSeqRef = useRef(0);

  const [deptOptions, setDeptOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [catOptions, setCatOptions] = useState<Array<{ value: string; label: string }>>([]);

  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<number | string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!backendConfigured) return;
    Promise.all([
      adminService.listDepartments().catch(() => []),
      adminService.listCategories().catch(() => []),
    ]).then(([depts, cats]) => {
      setDeptOptions(depts.map((d) => ({ value: String(d.id), label: `${d.name} (${d.code})` })));
      setCatOptions(cats.map((c) => ({ value: String(c.id), label: c.name })));
    });
  }, [backendConfigured]);

  const loadQueue = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'System-wide duplicate queue requires an active FastAPI backend (GET /api/v1/admin/duplicates).',
        isBackendUnavailable: true,
      });
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.listGlobalDuplicates({
        review_status: reviewStatus || undefined,
        department_id: departmentFilter || undefined,
        category_id: categoryFilter || undefined,
        date_uncertain:
          dateUncertainFilter === 'all' ? undefined : dateUncertainFilter === 'true',
        skip: (page - 1) * limit,
        limit,
      });
      if (seq !== requestSeqRef.current) return;
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err as ApiError);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [
    backendConfigured,
    categoryFilter,
    dateUncertainFilter,
    departmentFilter,
    page,
    reviewStatus,
  ]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleReview = async (
    item: GlobalDuplicateQueueItem,
    decision: 'confirmed_duplicate' | 'dismissed',
  ) => {
    setReviewingId(item.id);
    try {
      const updated = await adminService.reviewDuplicateMatch(item.complaint_id, item.id, decision);
      setItems((prev) =>
        prev.map((m) =>
          String(m.id) === String(updated.id)
            ? {
                ...m,
                review_status: updated.review_status,
                reviewed_by_id: updated.reviewed_by_id,
                reviewed_at: updated.reviewed_at,
              }
            : m,
        ),
      );
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="System-Wide Duplicate Oversight (E5 v2.1)"
        description="Paginated global duplicate review queue from GET /api/v1/admin/duplicates. Human review is mandatory — records are never merged automatically."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Duplicate Review' },
        ]}
      />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField
            id="dup-review-status"
            label="Review Status"
            placeholder="All statuses"
            value={reviewStatus}
            onChange={(e) => {
              setPage(1);
              setReviewStatus(e.target.value as DuplicateReviewStatus | '');
            }}
            options={[
              { value: 'flagged', label: 'Flagged (Pending Review)' },
              { value: 'confirmed_duplicate', label: 'Confirmed Duplicate' },
              { value: 'dismissed', label: 'Dismissed' },
            ]}
          />
          <SelectField
            id="dup-dept-filter"
            label="Department"
            placeholder="All departments"
            value={departmentFilter}
            onChange={(e) => {
              setPage(1);
              setDepartmentFilter(e.target.value);
            }}
            options={deptOptions}
          />
          <SelectField
            id="dup-cat-filter"
            label="Category"
            placeholder="All categories"
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
            options={catOptions}
          />
          <SelectField
            id="dup-date-uncertain"
            label="Incident Date Safety"
            value={dateUncertainFilter}
            onChange={(e) => {
              setPage(1);
              setDateUncertainFilter(e.target.value as 'all' | 'true' | 'false');
            }}
            options={[
              { value: 'all', label: 'All matches' },
              { value: 'true', label: 'Uncertain / Missing date only' },
              { value: 'false', label: 'Dated matches only' },
            ]}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-civic-muted">
            Showing <strong className="text-civic-text">{items.length}</strong> of{' '}
            <strong className="text-civic-text">{total}</strong> duplicate candidates
          </span>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => {
              setReviewStatus('flagged');
              setDepartmentFilter('');
              setCategoryFilter('');
              setDateUncertainFilter('all');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {loading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadQueue}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CopyCheck className="h-5 w-5" />}
          title="No Duplicate Candidates Matched"
          description="No candidate pairs matched the active filters in GET /api/v1/admin/duplicates."
        />
      ) : (
        <div className="space-y-4">
          {items.map((match) => {
            const assessment = match.date_assessment;
            const requiresReview = assessment?.requires_human_review ?? false;
            return (
              <Card key={match.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge duplicateStatus={match.review_status} />
                    <span className="font-mono text-xs font-bold text-civic-copper-light">
                      Cosine {match.similarity_score.toFixed(4)} ({formatConfidence(match.similarity_score)} &ge; 0.51 threshold)
                    </span>
                    <code className="text-[11px] text-civic-muted">{match.model_name}</code>
                  </div>
                  <span className="text-[11px] text-civic-muted">
                    Flagged {formatDisplayDateTime(match.created_at)}
                  </span>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-civic-sage">
                        Source: {match.complaint_tracking_id ?? `#${match.complaint_id}`}
                      </span>
                      <Link
                        to={`/admin/complaints/${match.complaint_id}`}
                        className="inline-flex items-center gap-1 text-civic-copper-light hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Link>
                    </div>
                    <p className="mt-1 font-semibold text-civic-text">
                      {match.complaint_title ?? `Complaint #${match.complaint_id}`}
                    </p>
                    <p className="mt-1 text-civic-muted">
                      Incident Date:{' '}
                      <strong className="text-civic-text">
                        {match.complaint_incident_date ??
                          assessment?.source_incident_date ??
                          'Missing (Review Required)'}
                      </strong>
                    </p>
                  </div>

                  <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-civic-sage">
                        Candidate:{' '}
                        {match.matched_complaint_tracking_id ?? `#${match.matched_complaint_id}`}
                      </span>
                      <Link
                        to={`/admin/complaints/${match.matched_complaint_id}`}
                        className="inline-flex items-center gap-1 text-civic-copper-light hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Link>
                    </div>
                    <p className="mt-1 font-semibold text-civic-text">
                      {match.matched_complaint_title ?? `Complaint #${match.matched_complaint_id}`}
                    </p>
                    <p className="mt-1 text-civic-muted">
                      Incident Date:{' '}
                      <strong className="text-civic-text">
                        {match.matched_complaint_incident_date ??
                          assessment?.matched_incident_date ??
                          'Missing (Review Required)'}
                      </strong>
                    </p>
                  </div>
                </div>

                {assessment && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-civic-border bg-civic-surface px-3.5 py-2.5 text-xs">
                    {requiresReview ? (
                      <ShieldAlert className="h-4 w-4 text-civic-copper" />
                    ) : (
                      <CalendarClock className="h-4 w-4 text-civic-sage" />
                    )}
                    <span className="text-civic-text">
                      Date safety: <strong>{assessment.date_safety_decision}</strong>
                    </span>
                    {assessment.date_uncertain && (
                      <StatusBadge label="Missing Incident Date — Mandatory Review" tone="copper" />
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-civic-muted">
                    Safety Guarantee: Reviewing a duplicate candidate never deletes or auto-merges complaint records.
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={
                        reviewingId === match.id || match.review_status === 'confirmed_duplicate'
                      }
                      isLoading={reviewingId === match.id}
                      onClick={() => void handleReview(match, 'confirmed_duplicate')}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    >
                      Confirm Duplicate
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={reviewingId === match.id || match.review_status === 'dismissed'}
                      onClick={() => void handleReview(match, 'dismissed')}
                      leftIcon={<XCircle className="h-3.5 w-3.5" />}
                    >
                      Dismiss Match
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}

          <Pagination
            currentPage={page}
            totalItems={total}
            pageSize={limit}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
