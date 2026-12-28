import { ArrowRight, Building2, MapPin, Search } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ComplaintAIPanel,
  DepartmentWorkflowTracker,
  PriorityIntelligenceCard,
} from '@/components/ai';
import { Button, Card, ErrorState, InputField, StatusBadge } from '@/components/common';
import { ComplaintTimeline, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { complaintService } from '@/services/api';
import type { ApiError, Complaint, ComplaintHistoryEntry } from '@/types';
import { formatDisplayDateTime } from '@/utils';

export function TrackComplaintPage() {
  const { backendConfigured } = useAuth();
  const [trackingId, setTrackingId] = useState('');
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [history, setHistory] = useState<ComplaintHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = trackingId.trim();
    if (!cleaned) return;

    if (!backendConfigured) {
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message: 'Complaint tracking requires an active connection to the CivicAI server.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    setComplaint(null);
    try {
      const found = await complaintService.trackByTrackingId(cleaned);
      setComplaint(found);
      const hist = await complaintService.getMyComplaintHistory(found.id).catch(() => []);
      setHistory(hist);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Track Complaint"
        description="Look up any complaint under your Citizen account using its complaint reference ID."
        breadcrumbs={[
          { label: 'Dashboard', to: '/citizen/dashboard' },
          { label: 'Track Complaint' },
        ]}
      />

      <Card className="mb-6 max-w-2xl">
        <form onSubmit={handleTrack} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <InputField
              id="tracking-id-input"
              label="Tracking ID"
              placeholder="e.g. SCMS-2026-8F4A21C9"
              required
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="copper"
            isLoading={loading}
            leftIcon={<Search className="h-4 w-4" />}
          >
            Track Complaint
          </Button>
        </form>
      </Card>

      {error && (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
        />
      )}

      {complaint && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-civic-copper-light">
                    {complaint.tracking_id}
                  </span>
                  <StatusBadge status={complaint.status} />
                  <StatusBadge priority={complaint.final_priority} />
                </div>
                <span className="text-xs text-civic-muted">
                  Submitted {formatDisplayDateTime(complaint.created_at)}
                </span>
              </div>

              <h2 className="mt-4 font-display text-lg font-bold text-civic-text">
                {complaint.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-civic-muted">
                {complaint.description}
              </p>

              <div className="mt-5 grid gap-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2">
                  <Building2 className="mt-0.5 h-4 w-4 text-civic-sage" />
                  <div>
                    <p className="font-semibold text-civic-text">Department Assignment</p>
                    <p className="text-civic-muted">
                      {complaint.department?.name ?? 'Processing'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 text-civic-copper" />
                  <div>
                    <p className="font-semibold text-civic-text">Location</p>
                    <p className="text-civic-muted">
                      {complaint.address_text ?? `${complaint.latitude}, ${complaint.longitude}`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <Link to={`/citizen/complaints/${complaint.id}`}>
                  <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                    Open Full Details &amp; Photos
                  </Button>
                </Link>
              </div>
            </Card>

            <DepartmentWorkflowTracker complaint={complaint} audience="citizen" />

            <PriorityIntelligenceCard complaint={complaint} audience="citizen" />

            <ComplaintAIPanel context="citizen" complaint={complaint} />
          </div>

          <div className="lg:col-span-5">
            <Card>
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Complaint Status Timeline
              </h2>
              <ComplaintTimeline
                entries={history}
                currentStatus={complaint.status}
                complaint={complaint}
              />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
