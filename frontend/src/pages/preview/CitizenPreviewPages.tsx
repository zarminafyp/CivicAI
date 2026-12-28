import {
  ArrowRight,
  Brain,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Eye,
  FilePlus2,
  FileText,
  ImagePlus,
  LocateFixed,
  MapPin,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ComplaintAIPanel } from '@/components/ai';
import { CategoryDistributionChart } from '@/components/charts';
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
  PREVIEW_CATEGORY_ANALYTICS,
  PREVIEW_COMPLAINTS,
  type PreviewComplaintItem,
} from '@/data/previewData';
import { useToast } from '@/hooks';
import { IMAGE_UPLOAD_RULES } from '@/services/api';
import { formatDisplayDate } from '@/utils';

const CITIZEN_PREVIEW_STATS = [
  { label: 'Total Submitted (Demo)', value: 4, icon: ClipboardList, accent: 'text-civic-teal-muted' },
  { label: 'Under Review (Demo)', value: 2, icon: Clock, accent: 'text-civic-champagne' },
  { label: 'In Progress (Demo)', value: 1, icon: Wrench, accent: 'text-civic-teal-muted' },
  { label: 'Resolved (Demo)', value: 1, icon: CheckCircle2, accent: 'text-civic-champagne' },
] as const;

export function CitizenPreviewDashboard() {
  const [inspectItem, setInspectItem] = useState<PreviewComplaintItem | null>(null);

  return (
    <div>
      <PageHeader
        title="Welcome, Ayesha Siddiqui (Preview)"
        description="Illustrative Citizen Portal view showing how submitted complaints, status milestones, and resolution evidence appear after login."
        actions={
          <>
            <Link to="/preview/citizen/tracking">
              <Button variant="outline" leftIcon={<Search className="h-4 w-4" />}>
                Track Sample ID
              </Button>
            </Link>
            <Link to="/preview/citizen/submit-complaint">
              <Button variant="champagne" leftIcon={<FilePlus2 className="h-4 w-4" />}>
                Demo Submission Wizard
              </Button>
            </Link>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {CITIZEN_PREVIEW_STATS.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} interactive padding="sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-civic-muted">
                    {stat.label}
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-extrabold text-civic-text">
                    <AnimatedCounter target={stat.value} />
                  </p>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-civic-border bg-civic-bg-secondary">
                  <Icon className={`h-4.5 w-4.5 ${stat.accent}`} />
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-civic-text">
              Sample Citizen Complaints
            </h2>
            <Link
              to="/preview/citizen/my-complaints"
              className="inline-flex items-center gap-1 text-xs font-semibold text-civic-champagne hover:underline"
            >
              Open Full Table <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-civic-border">
            {PREVIEW_COMPLAINTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setInspectItem(item)}
                className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-civic-elevated/45"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-civic-champagne">
                    {item.tracking_id}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-civic-text">
                    {item.title}
                  </p>
                  <p className="text-xs text-civic-muted">
                    {item.category_name} &bull; Incident {item.incident_date ?? 'N/A'}
                  </p>
                </div>
                <StatusBadge status={item.status} />
              </button>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-civic-text">
              Municipal Volume (Demo)
            </h2>
            <StatusBadge label="Sample Chart" tone="champagne" />
          </div>
          <CategoryDistributionChart data={PREVIEW_CATEGORY_ANALYTICS} />
        </Card>
      </div>

      <Modal
        isOpen={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        title={inspectItem?.title ?? ''}
        description={`Tracking ID: ${inspectItem?.tracking_id ?? ''} (Sample Preview)`}
        size="lg"
      >
        {inspectItem && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={inspectItem.status} />
              <StatusBadge priority={inspectItem.priority} />
              <StatusBadge
                label={`XLM-R Suggested: ${inspectItem.ai_text_analysis.predicted_label}`}
                tone="teal"
              />
            </div>
            <p className="text-sm text-civic-muted">{inspectItem.description}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {inspectItem.demo_photos.map((photo) => (
                <div
                  key={photo.caption}
                  className="overflow-hidden rounded-xl border border-civic-border bg-civic-bg-secondary"
                >
                  <img src={photo.url} alt={photo.caption} className="h-36 w-full object-cover" />
                  <p className="px-3 py-1.5 text-[11px] text-civic-muted">{photo.caption}</p>
                </div>
              ))}
            </div>
            <ComplaintTimeline entries={inspectItem.history} currentStatus={inspectItem.status} />
          </div>
        )}
      </Modal>
    </div>
  );
}

const DEMO_STEPS = [
  { num: 1, title: 'Details', icon: FileText },
  { num: 2, title: 'AI Category', icon: Brain },
  { num: 3, title: 'Location', icon: MapPin },
  { num: 4, title: 'Photos', icon: Camera },
  { num: 5, title: 'Review', icon: ClipboardCheck },
] as const;

export function CitizenPreviewSubmit() {
  const { showToast } = useToast();
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState('Broken streetlight near Park Road intersection');
  const [description, setDescription] = useState(
    'Two LED streetlight poles beside the pedestrian crossing have remained off for 3 nights.',
  );
  const [incidentDate, setIncidentDate] = useState('2026-12-19');
  const [category, setCategory] = useState('5');
  const [address, setAddress] = useState('Park Road Sector G-8, Islamabad');
  const [coords, setCoords] = useState({ lat: 33.6889, lng: 73.0512 });
  const [files, setFiles] = useState<Array<{ name: string; url: string }>>([]);
  const [submittedDemoId, setSubmittedDemoId] = useState<string | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).slice(0, IMAGE_UPLOAD_RULES.maxFiles);
    setFiles(picked.map((f) => ({ name: f.name, url: URL.createObjectURL(f) })));
    e.target.value = '';
  };

  const handleDemoSubmit = () => {
    const demoTracking = `DEMO-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    setSubmittedDemoId(demoTracking);
    showToast({
      title: 'Demonstration Submission Completed',
      description: 'Visual preview only — nothing was transmitted to or saved in FastAPI.',
      tone: 'champagne',
    });
  };

  return (
    <div>
      <PageHeader
        title="Citizen 5-Step Submission Wizard (Preview)"
        description="Interactive walkthrough of multi-step citizen intake, XLM-R suggestion UI, map coordinate pinning, and multi-photo selection."
        breadcrumbs={[
          { label: 'Citizen Preview', to: '/preview/citizen/dashboard' },
          { label: 'Submit Complaint' },
        ]}
      />

      {submittedDemoId ? (
        <Card className="mx-auto max-w-2xl space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 text-civic-teal-muted" />
            <div>
              <StatusBadge label="Visual Preview Only — Not Saved to Backend" tone="burgundy" />
              <h2 className="mt-2 font-display text-xl font-bold text-civic-text">
                Preview Submission Complete
              </h2>
              <p className="mt-1 text-sm text-civic-muted">
                Simulated Preview ID:{' '}
                <code className="font-mono font-bold text-civic-champagne">{submittedDemoId}</code>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              variant="primary"
              onClick={() => {
                setSubmittedDemoId(null);
                setStep(1);
              }}
            >
              Restart Demo Wizard
            </Button>
            <Link to="/citizen/complaints/new">
              <Button variant="outline">Open Real Authenticated Form</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="grid grid-cols-5 gap-2">
              {DEMO_STEPS.map((s) => {
                const Icon = s.icon;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setStep(s.num)}
                    className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-2.5 text-[11px] font-bold transition-colors sm:flex-row sm:justify-center ${
                      step === s.num
                        ? 'border-civic-champagne bg-civic-elevated text-civic-champagne'
                        : step > s.num
                          ? 'border-civic-teal bg-civic-card text-civic-teal-muted'
                          : 'border-civic-border bg-civic-bg-secondary text-civic-muted'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{s.title}</span>
                  </button>
                );
              })}
            </div>

            <Card className="space-y-4">
              {step === 1 && (
                <>
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Step 1: Complaint Details (EN / Urdu / Roman Urdu)
                  </h2>
                  <InputField
                    id="prev-title"
                    label="Complaint Title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  <TextareaField
                    id="prev-desc"
                    label="Narrative Description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                  <InputField
                    id="prev-date"
                    label="Incident Date"
                    type="date"
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                  />
                </>
              )}

              {step === 2 && (
                <>
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Step 2: XLM-RoBERTa Suggested Category Preview
                  </h2>
                  <div className="rounded-xl border border-civic-teal/40 bg-civic-bg-secondary p-4 text-xs">
                    <div className="flex items-center gap-2 text-civic-champagne">
                      <Sparkles className="h-4 w-4" />
                      <span className="font-bold uppercase tracking-wider">
                        AI Suggested Category (Preview Simulation)
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-civic-text">
                      Suggested: Streetlights &rarr; Municipal Lighting Department
                    </p>
                  </div>
                  <SelectField
                    id="prev-cat"
                    label="Confirmed Category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    options={[
                      { value: '1', label: 'Roads' },
                      { value: '2', label: 'Garbage' },
                      { value: '3', label: 'Water' },
                      { value: '4', label: 'Sewerage' },
                      { value: '5', label: 'Streetlights' },
                      { value: '6', label: 'Electricity' },
                      { value: '7', label: 'Public Safety' },
                      { value: '8', label: 'Other' },
                    ]}
                  />
                </>
              )}

              {step === 3 && (
                <>
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-civic-text">
                      Step 3: Location Pinning
                    </h2>
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<LocateFixed className="h-3.5 w-3.5" />}
                      onClick={() =>
                        showToast({
                          title: 'GPS Demo Triggered',
                          description: 'Using sample Islamabad civic coordinates in preview mode.',
                          tone: 'teal',
                        })
                      }
                    >
                      Locate Demo Pin
                    </Button>
                  </div>
                  <InputField
                    id="prev-addr"
                    label="Street Address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                  <CivicMap
                    interactivePicker
                    center={[coords.lat, coords.lng]}
                    selectedPosition={coords}
                    onSelectPosition={(lat, lng) => setCoords({ lat, lng })}
                    heightClassName="h-[240px]"
                  />
                </>
              )}

              {step === 4 && (
                <>
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Step 4: Photographic Evidence ({files.length}/5)
                  </h2>
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-civic-border bg-civic-bg-secondary p-6 text-center hover:border-civic-teal">
                    <ImagePlus className="h-7 w-7 text-civic-teal-muted" />
                    <span className="mt-2 text-xs font-semibold text-civic-text">
                      Select local preview images (kept in browser memory only)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                  {files.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-4">
                      {files.map((f, idx) => (
                        <div
                          key={f.name + idx}
                          className="overflow-hidden rounded-xl border border-civic-border bg-civic-bg-secondary"
                        >
                          <img src={f.url} alt={f.name} className="aspect-square w-full object-cover" />
                          <div className="flex items-center justify-between px-2 py-1 text-[10px]">
                            <span className="truncate">{f.name}</span>
                            <button
                              type="button"
                              onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))}
                              aria-label="Remove preview file"
                              className="cursor-pointer text-civic-champagne"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {step === 5 && (
                <div className="space-y-3 text-xs">
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Step 5: Review Demonstration Summary
                  </h2>
                  <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-4 space-y-2">
                    <p><strong className="text-civic-champagne">Title:</strong> {title}</p>
                    <p><strong className="text-civic-champagne">Date:</strong> {incidentDate}</p>
                    <p><strong className="text-civic-champagne">Address:</strong> {address} ({coords.lat}, {coords.lng})</p>
                    <p><strong className="text-civic-champagne">Images Queued:</strong> {files.length}</p>
                  </div>
                </div>
              )}

              <div className="flex justify-between border-t border-civic-border pt-4">
                <Button
                  variant="outline"
                  disabled={step === 1}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                >
                  Previous
                </Button>
                {step < 5 ? (
                  <Button variant="primary" onClick={() => setStep((s) => Math.min(5, s + 1))}>
                    Next Step
                  </Button>
                ) : (
                  <Button variant="champagne" leftIcon={<Send className="h-4 w-4" />} onClick={handleDemoSubmit}>
                    Simulate Submit (Preview)
                  </Button>
                )}
              </div>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <ComplaintAIPanel context="submission" />
          </div>
        </div>
      )}
    </div>
  );
}

export function CitizenPreviewComplaints() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortAsc, setSortAsc] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = PREVIEW_COMPLAINTS.filter((c) => {
      const matchQ =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.tracking_id.toLowerCase().includes(q) ||
        c.category_name.toLowerCase().includes(q);
      const matchStatus = !statusFilter || c.status === statusFilter;
      return matchQ && matchStatus;
    });
    return [...list].sort((a, b) =>
      sortAsc ? a.id - b.id : b.id - a.id,
    );
  }, [search, sortAsc, statusFilter]);

  const cols: DataTableColumn<PreviewComplaintItem>[] = [
    {
      key: 'id',
      header: 'Tracking ID',
      render: (r) => <span className="font-mono text-xs font-bold text-civic-champagne">{r.tracking_id}</span>,
    },
    {
      key: 'title',
      header: 'Complaint',
      render: (r) => (
        <div>
          <p className="font-semibold text-civic-text">{r.title}</p>
          <p className="text-xs text-civic-muted">{r.address_text}</p>
        </div>
      ),
    },
    {
      key: 'cat',
      header: 'Category',
      render: (r) => <span className="text-xs text-civic-teal-muted">{r.category_name}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'date',
      header: 'Submitted',
      render: (r) => <span className="text-xs text-civic-muted">{formatDisplayDate(r.created_at)}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="My Complaints (Preview)"
        description="Searchable, filterable, and sortable citizen complaint table using sample data."
        actions={
          <Button variant="outline" size="sm" onClick={() => setSortAsc((p) => !p)}>
            Sort Order: {sortAsc ? 'Oldest First' : 'Newest First'}
          </Button>
        }
      />
      <Card className="mb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="prev-search"
            label="Search Sample Complaints"
            placeholder="Title, tracking ID, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <SelectField
            id="prev-status-filt"
            label="Filter Status"
            placeholder="All statuses"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'submitted', label: 'Submitted' },
              { value: 'under_review', label: 'Under Review' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'resolved', label: 'Resolved' },
            ]}
          />
        </div>
      </Card>
      <DataTable columns={cols} data={filtered} rowKey={(r) => String(r.id)} />
    </div>
  );
}

export function CitizenPreviewTracking() {
  const [selectedId, setSelectedId] = useState(PREVIEW_COMPLAINTS[0].tracking_id);
  const current =
    PREVIEW_COMPLAINTS.find((c) => c.tracking_id === selectedId) ?? PREVIEW_COMPLAINTS[0];

  return (
    <div>
      <PageHeader
        title="Animated Complaint Tracking (Preview)"
        description="Switch sample tracking IDs below to preview status progression, XLM-R output, and formal resolution proof."
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {PREVIEW_COMPLAINTS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedId(c.tracking_id)}
            className={`cursor-pointer rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold transition-colors ${
              c.tracking_id === current.tracking_id
                ? 'border-civic-champagne bg-civic-card text-civic-champagne'
                : 'border-civic-border bg-civic-bg-secondary text-civic-muted hover:text-civic-text'
            }`}
          >
            {c.tracking_id}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-civic-champagne">
                  {current.tracking_id}
                </span>
                <StatusBadge status={current.status} />
              </div>
              <StatusBadge priority={current.priority} />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-civic-text">{current.title}</h2>
            <p className="mt-2 text-sm text-civic-muted">{current.description}</p>
            {current.resolution_preview && (
              <div className="mt-4 rounded-xl border border-civic-teal/40 bg-civic-bg-secondary p-4 text-xs">
                <p className="font-bold text-civic-teal-muted">Official Resolution Proof (Sample)</p>
                <p className="mt-1 text-civic-text">{current.resolution_preview.action_taken}</p>
                <p className="mt-1 text-civic-muted">{current.resolution_preview.resolution_notes}</p>
              </div>
            )}
          </Card>
          <ComplaintAIPanel context="citizen" complaint={current as never} />
        </div>
        <div className="lg:col-span-5">
          <Card>
            <h3 className="mb-4 font-display text-base font-bold text-civic-text">
              Lifecycle Timeline
            </h3>
            <ComplaintTimeline entries={current.history} currentStatus={current.status} />
          </Card>
        </div>
      </div>
    </div>
  );
}

export function CitizenPreviewProfile() {
  const { showToast } = useToast();
  const [name, setName] = useState('Ayesha Siddiqui (Demo)');
  const [phone, setPhone] = useState('+92 300 0000000');

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    showToast({
      title: 'Profile Preview Updated',
      description: 'Preview state updated locally (no backend API call).',
      tone: 'teal',
    });
  };

  return (
    <div>
      <PageHeader
        title="Citizen Profile & Preferences (Preview)"
        description="Illustrative Citizen profile card showing personal information layout."
      />
      <Card className="max-w-xl">
        <form onSubmit={handleSave} className="space-y-4">
          <InputField id="prev-prof-name" label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
          <InputField id="prev-prof-email" label="Email" value="ayesha.demo@civicai.local" disabled />
          <InputField id="prev-prof-phone" label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Button type="submit" variant="primary" leftIcon={<Eye className="h-4 w-4" />}>
            Test Save Preview
          </Button>
        </form>
      </Card>
    </div>
  );
}
