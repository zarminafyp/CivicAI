import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ImagePlus,
  MapPin,
  MessageSquarePlus,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ComplaintAIPanel,
  DepartmentWorkflowTracker,
  PriorityIntelligenceCard,
  YoloImageAnalysisCard,
} from '@/components/ai';
import {
  Button,
  Card,
  ErrorState,
  LoadingSkeleton,
  ProtectedImage,
  SelectField,
  StatusBadge,
  TextareaField,
} from '@/components/common';
import { ComplaintTimeline, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { complaintService, IMAGE_UPLOAD_RULES, validateComplaintImages } from '@/services/api';
import type {
  ApiError,
  Complaint,
  ComplaintHistoryEntry,
  FeedbackRecord,
  ResolutionImage,
  ResolutionRecord,
} from '@/types';
import { formatDisplayDateTime } from '@/utils';

export function CitizenComplaintDetailPage() {
  const { id = '' } = useParams();
  const { backendConfigured } = useAuth();

  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [history, setHistory] = useState<ComplaintHistoryEntry[]>([]);
  const [resolutions, setResolutions] = useState<ResolutionRecord[]>([]);
  const [resolutionImages, setResolutionImages] = useState<ResolutionImage[]>([]);
  const [existingFeedback, setExistingFeedback] = useState<FeedbackRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [rating, setRating] = useState('5');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [reopening, setReopening] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Complaint details, status updates, and resolution photos load once connected to an active CivicAI server.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [data, hist, resList, fbList] = await Promise.all([
        complaintService.getMyComplaintById(id),
        complaintService.getMyComplaintHistory(id).catch(() => []),
        complaintService.listResolutions(id).catch(() => []),
        complaintService.listMyFeedback(id).catch(() => []),
      ]);
      setComplaint(data);
      setHistory(hist);
      setResolutions(resList);
      setExistingFeedback(fbList);

      if (resList.length > 0) {
        const latestRes = resList[resList.length - 1];
        if (latestRes.evidence_images && latestRes.evidence_images.length > 0) {
          setResolutionImages(latestRes.evidence_images);
        } else {
          const resImgs = await complaintService
            .listResolutionImages(id, latestRes.id)
            .catch(() => []);
          setResolutionImages(resImgs);
        }
      } else {
        setResolutionImages([]);
      }
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured, id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setSubmittingFeedback(true);
    setFeedbackMsg(null);
    try {
      const created = await complaintService.submitFeedback(complaint.id, {
        rating: Number(rating),
        comments: feedbackComment.trim() || undefined,
      });
      setExistingFeedback((prev) => [...prev, created]);
      setFeedbackMsg('Thank you — feedback recorded.');
      setFeedbackComment('');
    } catch (err) {
      const apiErr = err as ApiError;
      setFeedbackMsg(apiErr.message || 'Unable to submit feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleAdditionalPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!complaint || chosen.length === 0) return;

    const existingCount = complaint.images?.length ?? 0;
    const validationErr = validateComplaintImages(chosen, existingCount);
    if (validationErr) {
      setPhotoMsg(validationErr);
      return;
    }

    setUploadingPhoto(true);
    setPhotoMsg(null);
    try {
      const uploadRes = await complaintService.uploadComplaintImages(complaint.id, chosen);
      setPhotoMsg(`Uploaded ${uploadRes.uploaded_count} additional photo(s) (total: ${uploadRes.total_images}).`);
      void loadDetail();
    } catch (err) {
      setPhotoMsg((err as ApiError).message || 'Unable to upload additional photos.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleReopen = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    if (reopenReason.trim().length < 5) {
      setReopenError('Reopen reason must be at least 5 characters.');
      return;
    }
    setReopenError(null);
    setReopening(true);
    try {
      const updated = await complaintService.reopenComplaint(complaint.id, reopenReason.trim());
      setComplaint(updated);
      setReopenReason('');
      void loadDetail();
    } catch (err) {
      setReopenError((err as ApiError).message || 'Unable to reopen complaint.');
    } finally {
      setReopening(false);
    }
  };

  const latestResolution = resolutions.length > 0 ? resolutions[resolutions.length - 1] : null;

  return (
    <div>
      <PageHeader
        title={complaint ? complaint.title : `Complaint #${id}`}
        description="Complete complaint summary, automatic department routing status, priority assessment, and live tracking timeline."
        breadcrumbs={[
          { label: 'Dashboard', to: '/citizen/dashboard' },
          { label: 'My Complaints', to: '/citizen/complaints' },
          { label: complaint?.tracking_id ?? id },
        ]}
        actions={
          <Link to="/citizen/complaints">
            <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back to List
            </Button>
          </Link>
        }
      />

      {loading ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadDetail}
        />
      ) : complaint ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-civic-border pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-civic-copper-light">
                    {complaint.tracking_id}
                  </span>
                  <StatusBadge status={complaint.status} />
                  <StatusBadge priority={complaint.final_priority} />
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-civic-muted">
                  <Calendar className="h-3.5 w-3.5" />
                  Submitted {formatDisplayDateTime(complaint.created_at)}
                </span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-civic-text">
                {complaint.description}
              </p>

              <div className="mt-5 grid gap-4 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs sm:grid-cols-3">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-civic-copper" />
                  <div>
                    <p className="font-semibold text-civic-text">Location</p>
                    <p className="text-civic-muted">
                      {complaint.address_text ?? `${complaint.latitude}, ${complaint.longitude}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-civic-sage" />
                  <div>
                    <p className="font-semibold text-civic-text">Department Assignment</p>
                    <p className="text-civic-muted">
                      {complaint.department?.name ?? 'Processing'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-civic-sage" />
                  <div>
                    <p className="font-semibold text-civic-text">Assigned Officer</p>
                    <p className="text-civic-muted">
                      {complaint.assigned_officer?.full_name ?? 'Pending assignment'}
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            <DepartmentWorkflowTracker complaint={complaint} audience="citizen" />

            <PriorityIntelligenceCard complaint={complaint} audience="citizen" />

            <ComplaintAIPanel context="citizen" complaint={complaint} />

            <YoloImageAnalysisCard complaint={complaint} audience="citizen" />

            {(complaint.images?.length ?? 0) < IMAGE_UPLOAD_RULES.maxFiles &&
              !['resolved', 'closed', 'rejected_by_officer'].includes(complaint.status) && (
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-civic-text">
                        Add Supporting Evidence ({complaint.images?.length ?? 0}/
                        {IMAGE_UPLOAD_RULES.maxFiles})
                      </h3>
                      <p className="text-xs text-civic-muted">
                        Attach additional site photos via POST /api/v1/complaints/{'{id}'}/images.
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-civic-accent bg-civic-accent/15 px-3.5 py-2 text-xs font-semibold text-civic-text hover:bg-civic-accent/25">
                      <ImagePlus className="h-4 w-4 text-civic-copper" />
                      <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photos'}</span>
                      <input
                        type="file"
                        accept=".jpeg,.jpg,.png,.webp,image/jpeg,image/png,image/webp"
                        multiple
                        disabled={uploadingPhoto}
                        onChange={handleAdditionalPhotoUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {photoMsg && (
                    <p className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3 text-xs text-civic-sage">
                      {photoMsg}
                    </p>
                  )}
                </Card>
              )}

            {/* Resolution Summary, Proof, Feedback & Reopen */}
            {(complaint.status === 'resolved' || complaint.status === 'closed') && (
              <Card>
                <div className="flex items-center gap-2 text-civic-sage">
                  <CheckCircle2 className="h-5 w-5" />
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Official Resolution Details
                  </h2>
                </div>

                {latestResolution ? (
                  <div className="mt-3 space-y-2 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs sm:text-sm">
                    <p className="text-civic-text">
                      <strong className="text-civic-sage">Action Taken:</strong>{' '}
                      {latestResolution.action_taken}
                    </p>
                    <p className="text-civic-muted">{latestResolution.resolution_notes}</p>
                    <p className="text-[11px] text-civic-muted/80">
                      Resolved {formatDisplayDateTime(latestResolution.resolved_at)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-civic-muted">
                    Resolution record finalized.
                  </p>
                )}

                {resolutionImages.length > 0 && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {resolutionImages.map((img) => (
                      <ProtectedImage
                        key={img.id}
                        protectedUrl={img.download_url}
                        alt={img.original_filename}
                        className="aspect-[4/3] w-full rounded-xl border border-civic-border"
                      />
                    ))}
                  </div>
                )}

                {existingFeedback.length > 0 ? (
                  <div className="mt-5 rounded-xl border border-civic-accent/40 bg-civic-surface p-4 text-xs">
                    <p className="font-bold text-civic-sage">
                      Submitted Rating: {existingFeedback[0].rating} / 5
                    </p>
                    {existingFeedback[0].comments && (
                      <p className="mt-1 text-civic-text">{existingFeedback[0].comments}</p>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleFeedbackSubmit}
                    className="mt-5 space-y-3 border-t border-civic-border pt-5"
                  >
                    <h3 className="flex items-center gap-2 text-sm font-bold text-civic-text">
                      <MessageSquarePlus className="h-4 w-4 text-civic-copper" />
                      Submit Citizen Feedback
                    </h3>
                    {feedbackMsg && (
                      <p className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3 text-xs text-civic-sage">
                        {feedbackMsg}
                      </p>
                    )}
                    <SelectField
                      id="feedback-rating"
                      label="Service Rating"
                      value={rating}
                      onChange={(e) => setRating(e.target.value)}
                      options={[
                        { value: '5', label: '5 - Excellent Resolution' },
                        { value: '4', label: '4 - Good' },
                        { value: '3', label: '3 - Satisfactory' },
                        { value: '2', label: '2 - Needs Improvement' },
                        { value: '1', label: '1 - Unresolved / Poor' },
                      ]}
                    />
                    <TextareaField
                      id="feedback-comment"
                      label="Comments (Optional)"
                      placeholder="Share your feedback..."
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                    />
                    <Button type="submit" variant="primary" isLoading={submittingFeedback}>
                      Submit Feedback
                    </Button>
                  </form>
                )}

                {complaint.status === 'resolved' && (
                  <form
                    onSubmit={handleReopen}
                    className="mt-5 space-y-3 border-t border-civic-border pt-5"
                  >
                    <h3 className="flex items-center gap-2 text-sm font-bold text-civic-copper-light">
                      <RotateCcw className="h-4 w-4" />
                      Reopen Complaint
                    </h3>
                    <TextareaField
                      id="reopen-reason"
                      label="Reason for Reopening (Min. 5 characters)"
                      required
                      placeholder="Explain why the issue requires further action..."
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      error={reopenError ?? undefined}
                      rows={3}
                    />
                    <Button type="submit" variant="copper" isLoading={reopening}>
                      Request Reopen
                    </Button>
                  </form>
                )}
              </Card>
            )}
          </div>

          <div className="lg:col-span-4">
            <Card>
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Complaint Status Timeline
              </h2>
              <ComplaintTimeline
                entries={history}
                currentStatus={complaint.status}
                complaint={complaint}
                hasFeedback={existingFeedback.length > 0}
              />
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
