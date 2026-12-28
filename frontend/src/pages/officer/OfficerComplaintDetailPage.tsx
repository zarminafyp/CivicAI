import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Save,
  Trash2,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ComplaintAIPanel,
  DepartmentWorkflowTracker,
  DuplicateReviewPanel,
  PriorityIntelligenceCard,
  YoloImageAnalysisCard,
} from '@/components/ai';
import {
  Button,
  Card,
  ErrorState,
  InputField,
  LoadingSkeleton,
  ProtectedImage,
  SelectField,
  StatusBadge,
  TextareaField,
} from '@/components/common';
import { CivicMap } from '@/components/maps';
import { ComplaintTimeline, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import {
  complaintService,
  IMAGE_UPLOAD_RULES,
  officerService,
  validateComplaintImages,
} from '@/services/api';
import type {
  ApiError,
  Complaint,
  ComplaintHistoryEntry,
  ComplaintStatus,
  DuplicateMatchListResponse,
  ResolutionRecord,
} from '@/types';
import { formatDisplayDateTime, formatFileSize } from '@/utils';

const getAvailableStatusOptions = (
  currentStatus?: ComplaintStatus,
): Array<{ value: Exclude<ComplaintStatus, 'resolved'>; label: string }> => {
  switch (currentStatus) {
    case 'assigned':
      return [
        { value: 'under_review', label: 'Accept & Review (Under Review)' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'rejected_by_officer', label: 'Rejected by Officer' },
      ];
    case 'under_review':
      return [
        { value: 'in_progress', label: 'In Progress' },
        { value: 'rejected_by_officer', label: 'Rejected by Officer' },
      ];
    case 'in_progress':
      return [{ value: 'rejected_by_officer', label: 'Rejected by Officer' }];
    case 'reopened':
      return [
        { value: 'under_review', label: 'Accept & Review (Under Review)' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'rejected_by_officer', label: 'Rejected by Officer' },
      ];
    default:
      return [
        { value: 'under_review', label: 'Accept & Review (Under Review)' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'rejected_by_officer', label: 'Rejected by Officer' },
      ];
  }
};

export function OfficerComplaintDetailPage() {
  const { id = '' } = useParams();
  const { user, backendConfigured } = useAuth();

  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [history, setHistory] = useState<ComplaintHistoryEntry[]>([]);
  const [resolutions, setResolutions] = useState<ResolutionRecord[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateMatchListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [nextStatus, setNextStatus] = useState<Exclude<ComplaintStatus, 'resolved'>>('under_review');
  const [remarks, setRemarks] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [actionTaken, setActionTaken] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolveFeedback, setResolveFeedback] = useState<string | null>(null);
  const [pendingEvidenceResolutionId, setPendingEvidenceResolutionId] = useState<
    number | string | null
  >(null);

  const loadComplaint = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Officer investigation, E5 duplicate review, and formal resolution require an active FastAPI backend.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const detail = await officerService
        .getAssignedComplaintDetail(id)
        .catch(() => officerService.getDepartmentComplaintDetail(id));
      const [hist, dups, resList] = await Promise.all([
        officerService.getDepartmentHistory(id).catch(() => []),
        officerService.getDepartmentDuplicates(id).catch(() => null),
        complaintService.listResolutions(id).catch(() => []),
      ]);
      setComplaint(detail);
      setHistory(hist);
      setDuplicates(dups);
      setResolutions(resList);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured, id]);

  useEffect(() => {
    void loadComplaint();
  }, [loadComplaint]);

  const availableStatusOptions = getAvailableStatusOptions(complaint?.status);
  const canFormallyResolve = Boolean(
    complaint && ['in_progress', 'reopened'].includes(complaint.status),
  );

  useEffect(() => {
    if (!complaint) return;
    const validOptions = getAvailableStatusOptions(complaint.status);
    if (validOptions.length > 0 && !validOptions.some((opt) => opt.value === nextStatus)) {
      setNextStatus(validOptions[0].value);
    }
  }, [complaint, nextStatus]);

  const handleStatusUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setStatusFeedback(null);
    setStatusError(null);

    const trimmedRemarks = remarks.trim();
    if (nextStatus === 'rejected_by_officer' && trimmedRemarks.length < 5) {
      setStatusError(
        'Investigation remarks (at least 5 characters) are required when rejecting a complaint.',
      );
      return;
    }

    setUpdatingStatus(true);
    try {
      const updated = await officerService.updateComplaintStatus(complaint.id, {
        status: nextStatus,
        remarks: trimmedRemarks || undefined,
        expected_current_status: complaint.status,
      });
      setComplaint(updated);
      setRemarks('');
      setStatusFeedback(`Operational status updated to "${updated.status.replace(/_/g, ' ')}".`);
      void loadComplaint();
    } catch (err) {
      setStatusError((err as ApiError).message || 'Unable to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAcknowledgeComplaint = async () => {
    if (!complaint) return;
    setUpdatingStatus(true);
    setStatusFeedback(null);
    setStatusError(null);
    try {
      const updated = await officerService.updateComplaintStatus(complaint.id, {
        status: 'under_review',
        remarks: 'Officer acknowledged assignment and started complaint inspection.',
        expected_current_status: complaint.status,
      });
      setComplaint(updated);
      setStatusFeedback('Complaint acknowledged and moved to Under Review.');
      void loadComplaint();
    } catch (err) {
      setStatusError((err as ApiError).message || 'Unable to acknowledge complaint.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleEvidenceSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setEvidenceError(null);
    const chosen = Array.from(e.target.files ?? []);
    if (chosen.length === 0) return;

    const combined = [...evidenceFiles, ...chosen];
    const err = validateComplaintImages(combined);
    if (err) {
      setEvidenceError(err);
      e.target.value = '';
      return;
    }
    setEvidenceFiles(combined);
    e.target.value = '';
  };

  const handleFormalResolution = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint) return;

    if (pendingEvidenceResolutionId && evidenceFiles.length > 0) {
      setResolving(true);
      setResolveFeedback(null);
      try {
        await officerService.uploadResolutionEvidence(
          complaint.id,
          pendingEvidenceResolutionId,
          evidenceFiles,
        );
        setPendingEvidenceResolutionId(null);
        setEvidenceFiles([]);
        setResolveFeedback('Resolution proof uploaded and linked to resolution record.');
        void loadComplaint();
      } catch (uploadErr) {
        setResolveFeedback(
          (uploadErr as ApiError).message ||
            'Evidence upload failed again. Retry uploading proof without re-resolving the complaint.',
        );
      } finally {
        setResolving(false);
      }
      return;
    }

    if (actionTaken.trim().length < 5 || resolutionNotes.trim().length < 10) {
      setResolveFeedback('Provide both action taken (>= 5 chars) and detailed resolution notes (>= 10 chars).');
      return;
    }

    setResolving(true);
    setResolveFeedback(null);
    let createdResolutionId: number | string | null = null;
    try {
      const resolutionRecord = await officerService.resolveComplaint(complaint.id, {
        action_taken: actionTaken.trim(),
        resolution_notes: resolutionNotes.trim(),
      });
      createdResolutionId = resolutionRecord.id;

      if (evidenceFiles.length > 0) {
        try {
          await officerService.uploadResolutionEvidence(
            complaint.id,
            resolutionRecord.id,
            evidenceFiles,
          );
          setEvidenceFiles([]);
        } catch (uploadErr) {
          setPendingEvidenceResolutionId(resolutionRecord.id);
          setActionTaken('');
          setResolutionNotes('');
          setResolveFeedback(
            `Formal resolution was saved (#${resolutionRecord.id}), but proof image upload failed: ${(uploadErr as ApiError).message}. Retry uploading proof below.`,
          );
          void loadComplaint();
          return;
        }
      }

      setPendingEvidenceResolutionId(null);
      setActionTaken('');
      setResolutionNotes('');
      setEvidenceFiles([]);
      setResolveFeedback('Complaint formally resolved via POST /complaints/assigned/{id}/resolve.');
      void loadComplaint();
    } catch (err) {
      if (!createdResolutionId) {
        setResolveFeedback((err as ApiError).message || 'Formal resolution failed.');
      }
    } finally {
      setResolving(false);
    }
  };

  const handleDuplicateReview = async (
    matchId: number | string,
    decision: 'confirmed_duplicate' | 'dismissed',
  ) => {
    if (!complaint) return;
    const updated = await officerService.reviewDepartmentDuplicate(
      complaint.id,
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

  const isAssignedToMe =
    Boolean(complaint && user) &&
    String(complaint?.assigned_officer_id) === String(user?.id);
  const isTerminalStatus = Boolean(
    complaint && ['resolved', 'closed', 'rejected_by_officer'].includes(complaint.status),
  );

  return (
    <div>
      <PageHeader
        title={complaint ? complaint.title : `Officer Case #${id}`}
        description="Inspect citizen photos, map coordinates, XLM-R classification, E5 duplicates, and submit formal resolution."
        breadcrumbs={[
          { label: 'Dashboard', to: '/officer/dashboard' },
          { label: 'Assigned', to: '/officer/assigned-complaints' },
          { label: complaint?.tracking_id ?? id },
        ]}
        actions={
          <Link to="/officer/assigned-complaints">
            <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back to Queue
            </Button>
          </Link>
        }
      />

      {loading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadComplaint}
        />
      ) : complaint ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-civic-copper-light">
                    {complaint.tracking_id}
                  </span>
                  <StatusBadge status={complaint.status} />
                  <StatusBadge priority={complaint.final_priority} />
                </div>
                <span className="text-xs text-civic-muted">
                  Submitted {formatDisplayDateTime(complaint.created_at)}
                </span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-civic-text">
                {complaint.description}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-civic-muted">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-civic-copper" />
                  {complaint.address_text ?? `${complaint.latitude}, ${complaint.longitude}`}
                </span>
                {complaint.incident_date && (
                  <span>Incident Date: {complaint.incident_date}</span>
                )}
              </div>

              <div className="mt-4">
                <CivicMap
                  center={[complaint.latitude, complaint.longitude]}
                  points={[
                    {
                      id: complaint.id,
                      tracking_id: complaint.tracking_id,
                      title: complaint.title,
                      category_name: complaint.category?.name ?? `#${complaint.category_id}`,
                      status: complaint.status,
                      priority: complaint.final_priority ?? 'medium',
                      latitude: complaint.latitude,
                      longitude: complaint.longitude,
                    },
                  ]}
                  heightClassName="h-[220px]"
                />
              </div>
            </Card>

            <DepartmentWorkflowTracker complaint={complaint} audience="officer" />

            <PriorityIntelligenceCard complaint={complaint} audience="officer" />

            <YoloImageAnalysisCard complaint={complaint} audience="officer" />

            <ComplaintAIPanel context="officer" complaint={complaint} />

            <DuplicateReviewPanel data={duplicates} onReview={handleDuplicateReview} />

            {/* Operational Status & Resolution (only when assigned to this officer) */}
            {resolutions.length > 0 && (
              <Card className="space-y-4">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Recorded Formal Resolutions ({resolutions.length})
                </h2>
                <div className="space-y-3">
                  {resolutions.map((res) => (
                    <div
                      key={res.id}
                      className="space-y-2 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-civic-sage">
                          {res.action_taken}
                        </span>
                        <span className="text-[11px] text-civic-muted">
                          Resolved {formatDisplayDateTime(res.resolved_at)}
                        </span>
                      </div>
                      <p className="text-civic-text">{res.resolution_notes}</p>
                      {res.evidence_images && res.evidence_images.length > 0 && (
                        <div className="grid gap-2.5 pt-2 sm:grid-cols-3">
                          {res.evidence_images.map((img) => (
                            <ProtectedImage
                              key={img.id}
                              protectedUrl={img.download_url}
                              alt={img.original_filename}
                              className="aspect-[4/3] w-full rounded-xl border border-civic-border"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {isAssignedToMe && !isTerminalStatus ? (
              <>
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-civic-text">
                        Update Investigation Status
                      </h2>
                      <p className="mt-1 text-xs text-civic-muted">
                        Generic status updates exclude &ldquo;resolved&rdquo;. Formal resolution must use the Resolution form below.
                      </p>
                    </div>
                    {complaint.status === 'assigned' && (
                      <Button
                        type="button"
                        variant="copper"
                        size="sm"
                        isLoading={updatingStatus}
                        onClick={handleAcknowledgeComplaint}
                      >
                        Accept &amp; Acknowledge Case
                      </Button>
                    )}
                  </div>

                  <form onSubmit={handleStatusUpdate} className="mt-4 space-y-4">
                    {statusFeedback && (
                      <p className="rounded-xl border border-civic-accent/40 bg-[#EFF6F0] p-3 text-xs font-medium text-[#123B32]">
                        {statusFeedback}
                      </p>
                    )}
                    {statusError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-[#B42334]/35 bg-[#FEECEE] p-3 text-xs text-[#991B2B]"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{statusError}</span>
                      </div>
                    )}
                    <SelectField
                      id="officer-next-status"
                      label="Operational Status"
                      options={availableStatusOptions}
                      value={nextStatus}
                      onChange={(e) =>
                        setNextStatus(e.target.value as Exclude<ComplaintStatus, 'resolved'>)
                      }
                    />
                    <TextareaField
                      id="officer-remarks"
                      label={
                        nextStatus === 'rejected_by_officer'
                          ? 'Investigation Remarks (Required for Rejection)'
                          : 'Investigation Remarks (Optional)'
                      }
                      required={nextStatus === 'rejected_by_officer'}
                      placeholder={
                        nextStatus === 'rejected_by_officer'
                          ? 'Explain why this complaint is being rejected (min 5 characters)...'
                          : 'Document site visit observations or field dispatch notes...'
                      }
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      rows={3}
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      isLoading={updatingStatus}
                      leftIcon={<Save className="h-4 w-4" />}
                    >
                      Save Status Update
                    </Button>
                  </form>
                </Card>

                <Card>
                  <div className="flex items-center gap-2 border-b border-civic-border pb-3.5">
                    <CheckCircle2 className="h-5 w-5 text-civic-sage" />
                    <div>
                      <h2 className="font-display text-base font-bold text-civic-text">
                        Submit Formal Resolution &amp; Evidence
                      </h2>
                      <p className="text-xs text-civic-muted">
                        Creates a formal Resolution record via POST /api/v1/complaints/assigned/{'{id}'}/resolve.
                      </p>
                    </div>
                  </div>

                  {!canFormallyResolve && !pendingEvidenceResolutionId && (
                    <div className="mt-4 rounded-xl border border-[#D4A451]/45 bg-[#FEF7E6] p-3 text-xs text-[#7A5310]">
                      Move this complaint to <strong>In Progress</strong> using the status form above before submitting a formal resolution.
                    </div>
                  )}

                  <form onSubmit={handleFormalResolution} className="mt-4 space-y-4">
                    {resolveFeedback && (
                      <div className="flex items-start gap-2 rounded-xl border border-civic-border bg-civic-bg-secondary p-3 text-xs text-civic-sage">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{resolveFeedback}</span>
                      </div>
                    )}

                    {!pendingEvidenceResolutionId && (
                      <>
                        <InputField
                          id="action-taken"
                          label="Action Taken"
                          required
                          placeholder="e.g. Cleared blocked manhole line and replaced cover slab"
                          value={actionTaken}
                          onChange={(e) => setActionTaken(e.target.value)}
                        />

                        <TextareaField
                          id="resolution-notes"
                          label="Resolution Notes"
                          required
                          placeholder="Summarize field verification and completion confirmation..."
                          value={resolutionNotes}
                          onChange={(e) => setResolutionNotes(e.target.value)}
                          rows={4}
                        />
                      </>
                    )}

                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-civic-text">
                          Resolution Proof Images ({evidenceFiles.length}/{IMAGE_UPLOAD_RULES.maxFiles})
                        </span>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-civic-accent bg-civic-accent/15 px-3 py-1.5 text-xs font-semibold text-civic-text hover:bg-civic-accent/25">
                          <ImagePlus className="h-3.5 w-3.5" />
                          Attach Proof
                          <input
                            type="file"
                            accept=".jpeg,.jpg,.png,.webp,image/jpeg,image/png,image/webp"
                            multiple
                            onChange={handleEvidenceSelect}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      {evidenceError && <p className="text-xs text-[#B42334]">{evidenceError}</p>}

                      {evidenceFiles.length > 0 && (
                        <ul className="space-y-1.5 text-xs">
                          {evidenceFiles.map((file, idx) => (
                            <li
                              key={`${file.name}-${idx}`}
                              className="flex items-center justify-between rounded-lg border border-civic-border bg-civic-bg-secondary px-3 py-2"
                            >
                              <span className="truncate text-civic-text">
                                {file.name} ({formatFileSize(file.size)})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEvidenceFiles((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="Remove proof file"
                                className="cursor-pointer text-[#B42334]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <Button
                      type="submit"
                      variant="copper"
                      size="lg"
                      isLoading={resolving}
                      disabled={!canFormallyResolve && !pendingEvidenceResolutionId}
                    >
                      {pendingEvidenceResolutionId
                        ? 'Retry Evidence Upload'
                        : 'Finalize Formal Resolution'}
                    </Button>
                  </form>
                </Card>
              </>
            ) : (
              <Card>
                <p className="text-xs text-civic-muted">
                  {isTerminalStatus
                    ? `Complaint is currently "${complaint.status}". No further operational status transitions are allowed unless reopened.`
                    : 'Operational updates and resolution submission are enabled once this complaint is assigned to your account.'}
                </p>
              </Card>
            )}
          </div>

          <div className="lg:col-span-4">
            <Card>
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Status Audit History
              </h2>
              <ComplaintTimeline entries={history} currentStatus={complaint.status} />
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
