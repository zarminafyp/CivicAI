import {
  CheckCircle2,
  ClipboardList,
  Clock,
  CopyCheck,
  Eye,
  MapPin,
  Wrench,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { ComplaintAIPanel, DuplicateReviewPanel } from '@/components/ai';
import {
  AnimatedCounter,
  Button,
  Card,
  DataTable,
  type DataTableColumn,
  InputField,
  Modal,
  SelectField,
  StatusBadge,
  TextareaField,
} from '@/components/common';
import { CivicMap } from '@/components/maps';
import { ComplaintTimeline, PageHeader } from '@/components/portal';
import {
  PREVIEW_COMPLAINTS,
  PREVIEW_DUPLICATES,
  type PreviewComplaintItem,
} from '@/data/previewData';
import { useToast } from '@/hooks';
import type { DuplicateMatchListResponse } from '@/types';
import { formatDisplayDate } from '@/utils';

export function OfficerPreviewDashboard() {
  const [selected, setSelected] = useState<PreviewComplaintItem | null>(PREVIEW_COMPLAINTS[0]);
  const { showToast } = useToast();
  const [actionTaken, setActionTaken] = useState('');
  const [notes, setNotes] = useState('');

  const handleDemoResolve = (e: FormEvent) => {
    e.preventDefault();
    showToast({
      title: 'Resolution Preview Recorded',
      description: 'Formal resolution form demonstrated (not written to PostgreSQL).',
      tone: 'champagne',
    });
    setActionTaken('');
    setNotes('');
  };

  return (
    <div>
      <PageHeader
        title="Officer Operations Overview (Preview)"
        description="Illustrative Sewerage & Sanitation Department queue with photo viewer, E5 duplicate comparison, map coordinates, and resolution workflow."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Assigned Cases (Demo)', value: 4, icon: ClipboardList },
          { label: 'Pending Review (Demo)', value: 2, icon: Clock },
          { label: 'In Progress (Demo)', value: 1, icon: Wrench },
          { label: 'Resolved (Demo)', value: 1, icon: CheckCircle2 },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} interactive padding="sm">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-civic-muted">
                    {stat.label}
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-extrabold text-civic-text">
                    <AnimatedCounter target={stat.value} />
                  </p>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-civic-border bg-civic-bg-secondary text-civic-teal-muted">
                  <Icon className="h-4.5 w-4.5" />
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {selected && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Card>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
                <div>
                  <span className="font-mono text-xs font-bold text-civic-champagne">
                    {selected.tracking_id}
                  </span>
                  <h2 className="mt-0.5 font-display text-base font-bold text-civic-text">
                    {selected.title}
                  </h2>
                </div>
                <StatusBadge status={selected.status} />
              </div>
              <p className="text-xs leading-relaxed text-civic-muted sm:text-sm">
                {selected.description}
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {selected.demo_photos.map((p) => (
                  <div
                    key={p.caption}
                    className="overflow-hidden rounded-xl border border-civic-border bg-civic-bg-secondary"
                  >
                    <img src={p.url} alt={p.caption} className="h-32 w-full object-cover" />
                    <p className="px-2.5 py-1.5 text-[11px] text-civic-muted">{p.caption}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <CivicMap
                  center={[selected.latitude, selected.longitude]}
                  points={[
                    {
                      id: selected.id,
                      tracking_id: selected.tracking_id,
                      title: selected.title,
                      category_name: selected.category_name,
                      status: selected.status,
                      priority: selected.priority,
                      latitude: selected.latitude,
                      longitude: selected.longitude,
                      is_demo: true,
                    },
                  ]}
                  heightClassName="h-[200px]"
                />
              </div>
            </Card>

            <ComplaintAIPanel context="officer" complaint={selected as never} />
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Card>
              <h3 className="mb-3 font-display text-sm font-bold text-civic-text">
                Switch Inspected Case (Sample)
              </h3>
              <div className="space-y-2">
                {PREVIEW_COMPLAINTS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelected(c)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                      c.id === selected.id
                        ? 'border-civic-champagne bg-civic-elevated text-civic-text'
                        : 'border-civic-border bg-civic-bg-secondary text-civic-muted hover:text-civic-text'
                    }`}
                  >
                    <span className="truncate font-semibold">{c.title}</span>
                    <StatusBadge status={c.status} />
                  </button>
                ))}
              </div>
            </Card>

            <Card>
              <h3 className="mb-3 font-display text-sm font-bold text-civic-text">
                Formal Resolution Preview
              </h3>
              <form onSubmit={handleDemoResolve} className="space-y-3">
                <InputField
                  id="off-prev-action"
                  label="Action Taken"
                  placeholder="Cleared obstruction and flushed line"
                  value={actionTaken}
                  onChange={(e) => setActionTaken(e.target.value)}
                />
                <TextareaField
                  id="off-prev-notes"
                  label="Resolution Notes"
                  placeholder="Describe field confirmation..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
                <Button type="submit" variant="champagne" size="sm">
                  Simulate Resolution Record
                </Button>
              </form>
            </Card>

            <Card>
              <h3 className="mb-3 font-display text-sm font-bold text-civic-text">
                Case Timeline
              </h3>
              <ComplaintTimeline entries={selected.history} currentStatus={selected.status} />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

export function OfficerPreviewQueue({
  title,
  filterStatus,
}: {
  title: string;
  filterStatus?: string;
}) {
  const [inspect, setInspect] = useState<PreviewComplaintItem | null>(null);

  const items = filterStatus
    ? PREVIEW_COMPLAINTS.filter((c) =>
        filterStatus === 'pending'
          ? c.status === 'submitted' || c.status === 'under_review'
          : c.status === filterStatus,
      )
    : PREVIEW_COMPLAINTS;

  const cols: DataTableColumn<PreviewComplaintItem>[] = [
    {
      key: 'tracking',
      header: 'Tracking ID',
      render: (r) => <span className="font-mono text-xs font-bold text-civic-champagne">{r.tracking_id}</span>,
    },
    {
      key: 'title',
      header: 'Case',
      render: (r) => (
        <div>
          <p className="font-semibold text-civic-text">{r.title}</p>
          <p className="text-xs text-civic-muted">{r.address_text}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (r) => <StatusBadge priority={r.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'date',
      header: 'Logged',
      render: (r) => <span className="text-xs text-civic-muted">{formatDisplayDate(r.created_at)}</span>,
    },
    {
      key: 'act',
      header: '',
      render: (r) => (
        <Button variant="outline" size="sm" onClick={() => setInspect(r)} leftIcon={<Eye className="h-3.5 w-3.5" />}>
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title={`${title} (Preview)`} description="Sample department queue demonstration." />
      <DataTable columns={cols} data={items} rowKey={(r) => String(r.id)} />

      <Modal
        isOpen={Boolean(inspect)}
        onClose={() => setInspect(null)}
        title={inspect?.title ?? ''}
        description={inspect?.tracking_id}
        size="lg"
      >
        {inspect && (
          <div className="space-y-4">
            <p className="text-sm text-civic-muted">{inspect.description}</p>
            <p className="flex items-center gap-1.5 text-xs text-civic-teal-muted">
              <MapPin className="h-4 w-4" /> {inspect.address_text} ({inspect.latitude}, {inspect.longitude})
            </p>
            <ComplaintAIPanel context="officer" complaint={inspect as never} />
          </div>
        )}
      </Modal>
    </div>
  );
}

export function OfficerPreviewDuplicateReview() {
  const { showToast } = useToast();
  const [dupState, setDupState] = useState<DuplicateMatchListResponse>({
    complaint_id: 101,
    incident_date: '2026-12-18',
    total: PREVIEW_DUPLICATES.length,
    items: PREVIEW_DUPLICATES,
  });

  const handleReview = async (
    matchId: number | string,
    decision: 'confirmed_duplicate' | 'dismissed',
  ) => {
    setDupState((prev) => ({
      ...prev,
      items: prev.items.map((m) =>
        m.id === matchId ? { ...m, review_status: decision } : m,
      ),
    }));
    showToast({
      title: `Demo Review: ${decision.replace('_', ' ')}`,
      description: 'Updated preview comparison card locally without merging.',
      tone: 'champagne',
    });
  };

  return (
    <div>
      <PageHeader
        title="Officer Duplicate Review — E5 v2.1 (Preview)"
        description="Demonstrates multilingual EN/Urdu similarity matching and incident_date conflict protection."
        actions={<StatusBadge label="Never Auto-Merges" tone="burgundy" icon-left={<CopyCheck />} />}
      />
      <DuplicateReviewPanel data={dupState} onReview={handleReview} />
    </div>
  );
}

export function OfficerPreviewProfile() {
  const { showToast } = useToast();
  return (
    <div>
      <PageHeader title="Officer Profile (Preview)" description="Sample field officer profile context." />
      <Card className="max-w-lg space-y-4">
        <InputField id="off-p-name" label="Officer Name" defaultValue="Engr. Tariq Mahmood (Demo)" />
        <InputField id="off-p-dept" label="Department" value="Sewerage & Sanitation Department (SAN)" disabled />
        <Button
          variant="primary"
          onClick={() =>
            showToast({ title: 'Preview Saved', description: 'Sample state updated locally.', tone: 'teal' })
          }
        >
          Save Demo Profile
        </Button>
      </Card>
    </div>
  );
}

export function OfficerPreviewSettings() {
  const { showToast } = useToast();
  const [notifMode, setNotifMode] = useState('instant');
  return (
    <div>
      <PageHeader title="Officer Workspace Settings (Preview)" description="Sample notification preferences." />
      <Card className="max-w-lg space-y-4">
        <SelectField
          id="off-set-notif"
          label="Assignment Alert Frequency"
          value={notifMode}
          onChange={(e) => setNotifMode(e.target.value)}
          options={[
            { value: 'instant', label: 'Immediate In-App Alerts' },
            { value: 'digest', label: 'Daily Summary Digest' },
          ]}
        />
        <Button
          variant="champagne"
          onClick={() =>
            showToast({ title: 'Settings Demo Applied', description: 'No backend endpoint modified.', tone: 'champagne' })
          }
        >
          Save Preview Preferences
        </Button>
      </Card>
    </div>
  );
}
