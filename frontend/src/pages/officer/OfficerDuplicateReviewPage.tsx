import { CopyCheck, Eye, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DuplicateReviewPanel } from '@/components/ai';
import { Button, Card, EmptyState, ErrorState, InputField, LoadingSkeleton, StatusBadge } from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { officerService } from '@/services/api';
import type { ApiError, Complaint, DuplicateMatchListResponse } from '@/types';

export function OfficerDuplicateReviewPage() {
  const { backendConfigured } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [duplicates, setDuplicates] = useState<DuplicateMatchListResponse | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDups, setLoadingDups] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const loadDepartmentList = useCallback(async () => {
    if (!backendConfigured) {
      setLoadingList(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Officer duplicate review queries GET /api/v1/complaints/department/{id}/duplicates when FastAPI is running.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoadingList(true);
    setError(null);
    try {
      const res = await officerService.listDepartmentComplaints({ skip: 0, limit: 25 });
      setComplaints(res.items);
      if (res.items.length > 0) {
        const firstId = String(res.items[0].id);
        setSelectedId(firstId);
        const dupRes = await officerService.getDepartmentDuplicates(firstId).catch(() => null);
        setDuplicates(dupRes);
      }
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoadingList(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void loadDepartmentList();
  }, [loadDepartmentList]);

  const inspectComplaintDuplicates = async (cid: string) => {
    if (!cid.trim() || !backendConfigured) return;
    setSelectedId(cid);
    setLoadingDups(true);
    try {
      const res = await officerService.getDepartmentDuplicates(cid);
      setDuplicates(res);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoadingDups(false);
    }
  };

  const handleReview = async (
    matchId: number | string,
    decision: 'confirmed_duplicate' | 'dismissed',
  ) => {
    if (!selectedId) return;
    const updated = await officerService.reviewDepartmentDuplicate(
      selectedId,
      matchId,
      decision,
    );
    setDuplicates((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((m) => (m.id === updated.id ? updated : m)),
          }
        : prev,
    );
  };

  return (
    <div>
      <PageHeader
        title="Officer Duplicate Review (E5 v2.1)"
        description="Inspect Sentence Transformer E5 v2.1 duplicate flags within your department with incident-date conflict safety."
        breadcrumbs={[
          { label: 'Dashboard', to: '/officer/dashboard' },
          { label: 'Duplicate Review' },
        ]}
      />

      {loadingList ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadDepartmentList}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <CopyCheck className="h-4 w-4 text-civic-copper" />
                <h2 className="font-display text-sm font-bold text-civic-text">
                  Inspect Complaint by ID
                </h2>
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <InputField
                    id="officer-dup-id"
                    label="Department Complaint ID"
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                    placeholder="e.g. 43"
                  />
                </div>
                <Button
                  variant="primary"
                  size="md"
                  isLoading={loadingDups}
                  onClick={() => void inspectComplaintDuplicates(selectedId)}
                  leftIcon={<Search className="h-3.5 w-3.5" />}
                >
                  Check
                </Button>
              </div>
            </Card>

            <Card>
              <h2 className="mb-3 font-display text-sm font-bold text-civic-text">
                Recent Department Complaints
              </h2>
              {complaints.length === 0 ? (
                <EmptyState
                  title="No Department Complaints"
                  description="Department complaints will list here for duplicate selection."
                />
              ) : (
                <div className="divide-y divide-civic-border">
                  {complaints.slice(0, 8).map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-2 py-2.5 ${
                        String(c.id) === selectedId ? 'bg-civic-elevated/40 px-2 rounded-lg' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void inspectComplaintDuplicates(String(c.id))}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <p className="font-mono text-[11px] font-bold text-civic-copper-light">
                          {c.tracking_id} (#{c.id})
                        </p>
                        <p className="truncate text-xs font-medium text-civic-text">{c.title}</p>
                      </button>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={c.status} />
                        <Link
                          to={`/officer/complaints/${c.id}`}
                          aria-label={`Open complaint ${c.id}`}
                          className="text-civic-sage hover:text-civic-text"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="lg:col-span-7">
            <DuplicateReviewPanel data={duplicates} onReview={handleReview} />
          </div>
        </div>
      )}
    </div>
  );
}
