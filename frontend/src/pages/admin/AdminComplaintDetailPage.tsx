import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  RotateCcw,
  ShieldAlert,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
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
import { ComplaintTimeline, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService, analyticsService, complaintService } from '@/services/api';
import type {
  AdminFeedbackItem,
  ApiError,
  AuthUser,
  Complaint,
  ComplaintAssignmentRecord,
  ComplaintHistoryEntry,
  ComplaintPriority,
  ComplaintStatus,
  Department,
  DuplicateMatchListResponse,
  OfficerAnalyticsItem,
  ResolutionRecord,
} from '@/types';
import {
  evaluateOfficerCandidates,
  formatDisplayDateTime,
  MAX_ACTIVE_COMPLAINTS_PER_OFFICER,
} from '@/utils';

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const ADMIN_STATUS_OPTIONS = [
  { value: 'under_review', label: 'Under Review' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'closed', label: 'Closed' },
  { value: 'reopened', label: 'Reopened' },
  { value: 'rejected_by_officer', label: 'Rejected by Officer' },
];

export function AdminComplaintDetailPage() {
  const { id = '' } = useParams();
  const { backendConfigured } = useAuth();

  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [history, setHistory] = useState<ComplaintHistoryEntry[]>([]);
  const [assignments, setAssignments] = useState<ComplaintAssignmentRecord[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateMatchListResponse | null>(null);
  const [resolutions, setResolutions] = useState<ResolutionRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<AdminFeedbackItem[]>([]);
  const [officers, setOfficers] = useState<AuthUser[]>([]);
  const [officerAnalytics, setOfficerAnalytics] = useState<OfficerAnalyticsItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [deptReason, setDeptReason] = useState('');
  const [selectedOfficerId, setSelectedOfficerId] = useState('');
  const [officerReason, setOfficerReason] = useState('');
  const [adminNextStatus, setAdminNextStatus] = useState<Exclude<ComplaintStatus, 'resolved'>>('under_review');
  const [statusRemarks, setStatusRemarks] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [overridePriority, setOverridePriority] = useState<ComplaintPriority>('high');
  const [overrideReason, setOverrideReason] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRejectedByOfficer = complaint?.status === 'rejected_by_officer';
  const isClosedOrResolved =
    complaint?.status === 'resolved' || complaint?.status === 'closed';
  const isRoutingLocked = Boolean(isRejectedByOfficer || isClosedOrResolved);
  const requiresAiDeptReason = Boolean(
    complaint && (complaint.ai_text_analysis?.above_threshold === false || !complaint.department_id),
  );
  const isSameDeptSelected = Boolean(
    complaint?.department_id &&
      selectedDeptId &&
      String(complaint.department_id) === String(selectedDeptId),
  );

  const availableAdminStatusOptions = useMemo(() => {
    if (!complaint) return ADMIN_STATUS_OPTIONS;
    if (complaint.status === 'rejected_by_officer') {
      return ADMIN_STATUS_OPTIONS.filter((opt) => opt.value === 'reopened');
    }
    if (complaint.status === 'closed') {
      return [];
    }
    if (complaint.status === 'resolved') {
      return ADMIN_STATUS_OPTIONS.filter(
        (opt) => opt.value === 'closed' || opt.value === 'reopened',
      );
    }
    return ADMIN_STATUS_OPTIONS.filter((opt) => opt.value !== 'reopened');
  }, [complaint]);

  useEffect(() => {
    if (
      availableAdminStatusOptions.length > 0 &&
      !availableAdminStatusOptions.some((opt) => opt.value === adminNextStatus)
    ) {
      setAdminNextStatus(
        availableAdminStatusOptions[0].value as Exclude<ComplaintStatus, 'resolved'>,
      );
    }
  }, [adminNextStatus, availableAdminStatusOptions]);

  const loadAuditDetail = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Admin governance overrides, assignment history, and duplicate reviews require an active FastAPI backend.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [detail, hist, assignList, dupList, resList, fbList, deptList] = await Promise.all([
        adminService.getComplaintAuditDetail(id),
        adminService.getComplaintHistory(id).catch(() => []),
        adminService.getComplaintAssignments(id).catch(() => []),
        adminService.getComplaintDuplicates(id).catch(() => null),
        complaintService.listResolutions(id).catch(() => []),
        adminService.getComplaintFeedback(id).catch(() => []),
        adminService.listDepartments({ is_active: true }).catch(() => []),
      ]);
      setComplaint(detail);
      setHistory(hist);
      setAssignments(assignList);
      setDuplicates(dupList);
      setResolutions(resList);
      setFeedbackList(fbList);
      setDepartments(deptList);
      setSelectedDeptId(detail.department_id ? String(detail.department_id) : '');
      setSelectedOfficerId(detail.assigned_officer_id ? String(detail.assigned_officer_id) : '');
      setOverridePriority(detail.final_priority ?? 'medium');

      const [offList, offStats] = await Promise.all([
        adminService
          .listOfficers({
            department_id: detail.department_id ?? undefined,
            is_active: true,
          })
          .catch(() => []),
        analyticsService
          .getOfficerAnalytics({
            department_id: detail.department_id ? Number(detail.department_id) : undefined,
            skip: 0,
            limit: 100,
          })
          .then((res) => res.items)
          .catch(() => []),
      ]);
      setOfficers(offList);
      setOfficerAnalytics(offStats);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured, id]);

  useEffect(() => {
    void loadAuditDetail();
  }, [loadAuditDetail]);

  const handleReopenRejected = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint || !isRejectedByOfficer) return;
    if (reopenReason.trim().length < 5) {
      setActionMessage(
        'Please provide a governance review reason (at least 5 characters) before reopening this rejected complaint.',
      );
      return;
    }
    setSubmitting(true);
    setActionMessage(null);
    try {
      const updated = await adminService.updateComplaintStatus(
        complaint.id,
        'reopened',
        reopenReason.trim(),
      );
      setComplaint(updated);
      setReopenReason('');
      setSelectedOfficerId('');
      setActionMessage(
        'Rejected complaint reopened for governance review. Previous officer detached — please confirm or reassign department and dispatch an eligible officer.',
      );
      void loadAuditDetail();
    } catch (err) {
      setActionMessage((err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReassignDept = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint || !selectedDeptId) return;
    if (isRoutingLocked) {
      setActionMessage(
        isRejectedByOfficer
          ? 'Department routing is locked while status is rejected_by_officer. Reopen the complaint above first.'
          : `Department routing is locked while status is ${complaint.status}.`,
      );
      return;
    }

    const trimmedReason = deptReason.trim();
    if ((isSameDeptSelected || requiresAiDeptReason) && trimmedReason.length < 5) {
      setActionMessage(
        'A mandatory audit reason (min. 5 characters) is required when confirming an AI-suggested department or reviewing a flagged classification.',
      );
      return;
    }

    setSubmitting(true);
    setActionMessage(null);
    try {
      const updated =
        isSameDeptSelected || trimmedReason.length >= 5
          ? await adminService.reviewDepartment(complaint.id, selectedDeptId, trimmedReason)
          : await adminService.reassignDepartment(
              complaint.id,
              selectedDeptId,
              trimmedReason || undefined,
            );
      setComplaint(updated);
      setDeptReason('');
      setActionMessage(
        isSameDeptSelected
          ? 'Department confirmation and AI review audit note recorded.'
          : 'Department updated, audit history recorded, and eligible officers refreshed.',
      );
      void loadAuditDetail();
    } catch (err) {
      setActionMessage((err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  };

  const officerCandidates = useMemo(() => {
    if (!complaint) return [];
    return evaluateOfficerCandidates(complaint, officers, officerAnalytics);
  }, [complaint, officers, officerAnalytics]);

  const eligibleCandidates = useMemo(
    () => officerCandidates.filter((candidate) => candidate.isEligible),
    [officerCandidates],
  );

  const handleAssignOfficer = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint || !selectedOfficerId) return;
    if (isRoutingLocked) {
      setActionMessage(
        isRejectedByOfficer
          ? 'Officer assignment is locked while status is rejected_by_officer. Reopen the complaint first.'
          : `Officer assignment is locked while status is ${complaint.status}.`,
      );
      return;
    }
    const chosen = officerCandidates.find(
      (candidate) => String(candidate.officer.id) === selectedOfficerId,
    );
    if (!chosen || !chosen.isEligible) {
      setActionMessage(
        chosen?.ineligibleReason ??
          `Officer is ineligible for assignment (department, region, or ${MAX_ACTIVE_COMPLAINTS_PER_OFFICER}-complaint limit).`,
      );
      return;
    }

    setSubmitting(true);
    setActionMessage(null);
    try {
      const updated = await adminService.assignOfficer(
        complaint.id,
        selectedOfficerId,
        officerReason.trim() || undefined,
        chosen.activeCount,
      );
      setComplaint(updated);
      setOfficerReason('');
      setActionMessage(
        `Officer ${chosen.officer.full_name} assigned (${chosen.activeCount + 1}/${chosen.maxCapacity} active load).`,
      );
      void loadAuditDetail();
    } catch (err) {
      setActionMessage((err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminStatusUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setSubmitting(true);
    setActionMessage(null);
    try {
      const updated = await adminService.updateComplaintStatus(
        complaint.id,
        adminNextStatus,
        statusRemarks.trim() || undefined,
      );
      setComplaint(updated);
      setStatusRemarks('');
      setActionMessage(`Status updated to "${updated.status}" via PATCH /admin/complaints/{id}/status.`);
      void loadAuditDetail();
    } catch (err) {
      setActionMessage((err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePriorityOverride = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    if (overrideReason.trim().length < 5) {
      setActionMessage('A mandatory reason (min 5 characters) is required to override priority.');
      return;
    }
    setSubmitting(true);
    setActionMessage(null);
    try {
      const updated = await adminService.overridePriority(complaint.id, {
        priority: overridePriority,
        reason: overrideReason.trim(),
      });
      setComplaint(updated);
      setOverrideReason('');
      setActionMessage('Priority overridden via PATCH /admin/complaints/{id}/priority.');
      void loadAuditDetail();
    } catch (err) {
      setActionMessage((err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDuplicateReview = async (
    matchId: number | string,
    decision: 'confirmed_duplicate' | 'dismissed',
  ) => {
    if (!complaint) return;
    const updated = await adminService.reviewDuplicateMatch(complaint.id, matchId, decision);
    setDuplicates((prev) =>
      prev
        ? { ...prev, items: prev.items.map((m) => (m.id === updated.id ? updated : m)) }
        : prev,
    );
  };

  return (
    <div>
      <PageHeader
        title={complaint ? complaint.title : `Audit Case #${id}`}
        description="Full governance inspection: department routing, active officer assignment, priority overrides, and E5 duplicate review."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Complaints', to: '/admin/complaints' },
          { label: complaint?.tracking_id ?? id },
        ]}
        actions={
          <Link to="/admin/complaints">
            <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              All Complaints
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
          onRetry={loadAuditDetail}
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
                  {complaint.is_priority_overridden && (
                    <StatusBadge label="Admin Priority Override" tone="copper" />
                  )}
                </div>
                <span className="text-xs text-civic-muted">
                  Submitted {formatDisplayDateTime(complaint.created_at)}
                </span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-civic-text">
                {complaint.description}
              </p>

              <div className="mt-5 grid gap-4 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="font-semibold text-civic-text">Citizen ID</p>
                  <p className="font-mono text-civic-muted">#{complaint.citizen_id}</p>
                </div>
                <div className="flex items-start gap-1.5">
                  <Building2 className="mt-0.5 h-3.5 w-3.5 text-civic-sage" />
                  <div>
                    <p className="font-semibold text-civic-text">Department</p>
                    <p className="text-civic-muted">
                      {complaint.department?.name ?? 'Unassigned'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-1.5">
                  <UserCheck className="mt-0.5 h-3.5 w-3.5 text-civic-copper" />
                  <div>
                    <p className="font-semibold text-civic-text">Assigned Officer</p>
                    <p className="text-civic-muted">
                      {complaint.assigned_officer?.full_name ?? 'Unassigned'}
                    </p>
                  </div>
                </div>
              </div>

              {complaint.priority_override_reason && (
                <p className="mt-3 rounded-xl border border-civic-copper/35 bg-civic-copper/10 px-3.5 py-2 text-xs text-civic-copper-light">
                  <strong>Override Reason:</strong> {complaint.priority_override_reason}
                </p>
              )}
            </Card>

            <DepartmentWorkflowTracker complaint={complaint} audience="admin" />

            <PriorityIntelligenceCard complaint={complaint} audience="admin" />

            <ComplaintAIPanel context="admin" complaint={complaint} />

            <DuplicateReviewPanel data={duplicates} onReview={handleDuplicateReview} />

            <YoloImageAnalysisCard complaint={complaint} audience="admin" />

            {resolutions.length > 0 && (
              <Card className="space-y-4">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Formal Resolutions &amp; Evidence ({resolutions.length})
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
                          {res.officer?.full_name ?? `Officer #${res.officer_id}`} &bull;{' '}
                          {formatDisplayDateTime(res.resolved_at)}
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

            {feedbackList.length > 0 && (
              <Card className="space-y-3">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Citizen Feedback ({feedbackList.length})
                </h2>
                {feedbackList.map((fb) => (
                  <div
                    key={fb.id}
                    className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-civic-copper-light">
                        Rating: {fb.rating} / 5
                      </span>
                      <span className="text-civic-muted">
                        {fb.citizen_name ?? `Citizen #${fb.citizen_id}`} &bull;{' '}
                        {formatDisplayDateTime(fb.created_at)}
                      </span>
                    </div>
                    {fb.comments && <p className="mt-1.5 text-civic-text">{fb.comments}</p>}
                  </div>
                ))}
              </Card>
            )}

            {/* Governance Actions */}
            <Card className="space-y-5">
              <div className="flex items-center gap-2 border-b border-civic-border pb-3">
                <UserCog className="h-5 w-5 text-civic-sage" />
                <h2 className="font-display text-base font-bold text-civic-text">
                  Governance Controls
                </h2>
              </div>

              {actionMessage && (
                <p className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3 text-xs text-civic-sage">
                  {actionMessage}
                </p>
              )}

              {isRejectedByOfficer && (
                <form
                  onSubmit={handleReopenRejected}
                  className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-50/90 p-4 text-xs text-[#18241F] backdrop-blur-sm"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      <p className="font-bold text-amber-950">
                        Rejected by Officer — Reopen Required Before Reassignment
                      </p>
                      <p className="mt-1 text-[#4A5A53]">
                        An officer rejected this complaint, placing it in{' '}
                        <span className="font-mono font-semibold text-amber-950">
                          rejected_by_officer
                        </span>
                        . Direct department edits and officer dispatch are locked for audit safety.
                        Reopen it below with your governance reason to detach the rejecting officer,
                        correct or confirm the department, and assign a new officer.
                      </p>
                    </div>
                  </div>
                  <TextareaField
                    id="admin-reopen-rejected-reason"
                    label="Governance Reopen Reason (Min. 5 characters)"
                    required
                    rows={2}
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Explain why this rejected complaint is being reopened and how it should be re-routed..."
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={submitting}
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  >
                    Reopen Rejected Complaint for Review
                  </Button>
                </form>
              )}

              {isClosedOrResolved && (
                <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3 text-xs text-civic-muted">
                  Department routing and officer assignment controls are locked because this complaint is currently{' '}
                  <span className="font-mono font-semibold text-civic-text">{complaint.status}</span>.
                </div>
              )}

              {(complaint.ai_text_analysis?.above_threshold === false || !complaint.department_id) && (
                <div className="rounded-xl border border-[#B42334]/35 bg-[#FEECEE] p-3 text-xs text-[#18241F]">
                  <p className="font-semibold text-[#991B2B]">
                    AI Department Review Required
                  </p>
                  <p className="mt-1 text-[#5C665F]">
                    {!complaint.department_id
                      ? 'No department is currently assigned. Confirm or assign the responsible department before allocating an officer.'
                      : `AI classification (${complaint.ai_text_analysis?.predicted_label ?? 'Uncertain'}${typeof complaint.ai_text_analysis?.confidence_score === 'number' ? ` at ${Math.round(complaint.ai_text_analysis.confidence_score * 100)}%` : ''}) scored below the confidence threshold. Verify the recommended department below and record a mandatory audit reason.`}
                  </p>
                </div>
              )}

              <div className="grid gap-5 md:grid-cols-2">
                <form
                  onSubmit={handleReassignDept}
                  className={`space-y-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 ${isRoutingLocked ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-civic-muted">
                    <span>
                      AI Category:{' '}
                      <strong className="text-civic-text">
                        {complaint.ai_text_analysis?.predicted_label ??
                          complaint.category?.name ??
                          'Pending'}
                      </strong>
                    </span>
                    {typeof complaint.ai_text_analysis?.confidence_score === 'number' && (
                      <span className="font-mono font-semibold text-[#123B32]">
                        {Math.round(complaint.ai_text_analysis.confidence_score * 100)}% conf.
                      </span>
                    )}
                  </div>
                  <SelectField
                    id="admin-dept-select"
                    label="Confirm / Reassign Department"
                    placeholder="Select department..."
                    value={selectedDeptId}
                    disabled={isRoutingLocked}
                    onChange={(e) => setSelectedDeptId(e.target.value)}
                    options={departments.map((d) => ({
                      value: String(d.id),
                      label: `${d.name} (${d.code})`,
                    }))}
                  />
                  <InputField
                    id="admin-dept-reason"
                    label={
                      isSameDeptSelected || requiresAiDeptReason
                        ? 'Audit Reason (Min. 5 characters required)'
                        : 'Reason / Correction Note'
                    }
                    value={deptReason}
                    disabled={isRoutingLocked}
                    onChange={(e) => setDeptReason(e.target.value)}
                    placeholder="Audit reason for department confirmation or correction"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    isLoading={submitting}
                    disabled={isRoutingLocked || !selectedDeptId}
                  >
                    {isSameDeptSelected ? 'Confirm Current Department' : 'Reassign Department'}
                  </Button>
                </form>

                <form
                  onSubmit={handleAssignOfficer}
                  className={`space-y-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 ${isRoutingLocked ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-civic-muted">
                    <span>
                      Eligible Officers:{' '}
                      <strong className="text-civic-sage">
                        {eligibleCandidates.length}
                      </strong>{' '}
                      of {officerCandidates.length}
                    </span>
                    <span className="font-mono font-semibold text-[#123B32]">
                      Cap: {MAX_ACTIVE_COMPLAINTS_PER_OFFICER} active
                    </span>
                  </div>

                  {officerCandidates.length > 0 && (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {officerCandidates.map((candidate) => (
                        <div
                          key={candidate.officer.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-civic-border/70 bg-civic-surface px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-civic-text">
                              #{candidate.officer.id} &bull; {candidate.officer.full_name}
                            </p>
                            <p className="truncate text-[11px] text-civic-muted">
                              {candidate.departmentName} &bull; {candidate.regionLabel}
                              {candidate.distanceKm !== null
                                ? ` (${candidate.distanceKm.toFixed(1)} km)`
                                : ''}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <span
                              className={
                                candidate.isFull
                                  ? 'inline-block rounded border border-[#B42334]/40 bg-[#FEECEE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#991B2B]'
                                  : 'inline-block rounded border border-[#16866A]/35 bg-[#DFEAE0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#123B32]'
                              }
                            >
                              {candidate.isFull
                                ? `FULL (${candidate.activeCount}/${candidate.maxCapacity})`
                                : `${candidate.activeCount}/${candidate.maxCapacity} (${candidate.remainingCapacity} left)`}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {eligibleCandidates.length === 0 && (
                    <p className="rounded-lg border border-civic-copper/35 bg-civic-copper/10 p-2.5 text-xs text-civic-copper-light">
                      No eligible nearby officers (&lt; {MAX_ACTIVE_COMPLAINTS_PER_OFFICER} active complaints) are available for this department. Keep in Admin pending-assignment queue, update department, or check Officer Management.
                    </p>
                  )}

                  <SelectField
                    id="admin-officer-select"
                    label="Select Eligible Nearby Officer"
                    placeholder={
                      isRoutingLocked
                        ? 'Locked until reopened / active'
                        : eligibleCandidates.length > 0
                          ? 'Select eligible officer...'
                          : 'No eligible officer (< 20 active) available'
                    }
                    value={selectedOfficerId}
                    onChange={(e) => setSelectedOfficerId(e.target.value)}
                    disabled={isRoutingLocked || eligibleCandidates.length === 0}
                    options={eligibleCandidates.map((candidate) => ({
                      value: String(candidate.officer.id),
                      label: `#${candidate.officer.id} ${candidate.officer.full_name} — ${candidate.activeCount}/${candidate.maxCapacity} active (${candidate.remainingCapacity} slots)`,
                    }))}
                  />
                  <InputField
                    id="admin-officer-reason"
                    label="Assignment Note (Optional)"
                    value={officerReason}
                    disabled={isRoutingLocked}
                    onChange={(e) => setOfficerReason(e.target.value)}
                    placeholder="Dispatch instruction"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={submitting}
                    disabled={isRoutingLocked || eligibleCandidates.length === 0 || !selectedOfficerId}
                  >
                    Confirm & Assign Officer
                  </Button>
                </form>
              </div>

              <form onSubmit={handleAdminStatusUpdate} className="space-y-3 border-t border-civic-border pt-4">
                <div className="text-sm font-bold text-civic-sage">
                  Admin Status Transition (Excludes Direct Resolved)
                </div>
                {availableAdminStatusOptions.length === 0 ? (
                  <p className="text-xs text-civic-muted">
                    No further status transitions are available from{' '}
                    <span className="font-mono font-semibold text-civic-text">{complaint.status}</span>.
                  </p>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <SelectField
                        id="admin-status-select"
                        label="Target Status"
                        value={adminNextStatus}
                        onChange={(e) =>
                          setAdminNextStatus(e.target.value as Exclude<ComplaintStatus, 'resolved'>)
                        }
                        options={availableAdminStatusOptions}
                      />
                      <InputField
                        id="admin-status-remarks"
                        label={
                          adminNextStatus === 'rejected_by_officer' || isRejectedByOfficer
                            ? 'Remarks (Min. 5 chars required)'
                            : 'Remarks (Optional)'
                        }
                        value={statusRemarks}
                        onChange={(e) => setStatusRemarks(e.target.value)}
                        placeholder="Governance note..."
                      />
                    </div>
                    <Button type="submit" variant="outline" size="sm" isLoading={submitting}>
                      Update Status
                    </Button>
                  </>
                )}
              </form>

              <form onSubmit={handlePriorityOverride} className="space-y-3 border-t border-civic-border pt-4">
                <div className="flex items-center gap-2 text-sm font-bold text-civic-copper-light">
                  <ShieldAlert className="h-4 w-4" />
                  Priority Override (Mandatory Audit Reason)
                </div>
                <SelectField
                  id="admin-priority-select"
                  label="Target Priority"
                  value={overridePriority}
                  onChange={(e) => setOverridePriority(e.target.value as ComplaintPriority)}
                  options={PRIORITY_OPTIONS}
                />
                <TextareaField
                  id="admin-override-reason"
                  label="Override Justification (Min. 5 characters)"
                  required
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  rows={2}
                />
                <Button type="submit" variant="copper" size="sm" isLoading={submitting}>
                  Apply Priority Override
                </Button>
              </form>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-4">
            <Card>
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Full Audit History
              </h2>
              <ComplaintTimeline entries={history} currentStatus={complaint.status} />
            </Card>

            {assignments.length > 0 && (
              <Card>
                <h2 className="mb-3 font-display text-base font-bold text-civic-text">
                  Assignment Log
                </h2>
                <div className="space-y-2.5 text-xs">
                  {assignments.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3"
                    >
                      <p className="font-semibold text-civic-text">
                        {a.department?.name ?? `Dept #${a.department_id}`} &rarr;{' '}
                        {a.officer?.full_name ?? 'Unassigned'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-civic-muted">
                        {formatDisplayDateTime(a.assigned_at)}
                        {a.is_current ? ' • Current' : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
