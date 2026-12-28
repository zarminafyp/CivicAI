import {
  AlertOctagon,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  CopyCheck,
  Cpu,
  MapPin,
  ShieldAlert,
  Star,
  Users,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { PLANNED_AI_CAPABILITIES, DuplicateReviewPanel, PlannedAIModuleCard } from '@/components/ai';
import {
  CategoryDistributionChart,
  ComplaintTrendsChart,
  DepartmentPerformanceChart,
  PriorityDistributionChart,
} from '@/components/charts';
import {
  AnimatedCounter,
  Button,
  Card,
  DataTable,
  type DataTableColumn,
  InputField,
  SelectField,
  StatusBadge,
} from '@/components/common';
import { CivicMap } from '@/components/maps';
import { PageHeader } from '@/components/portal';
import {
  PREVIEW_CATEGORY_ANALYTICS,
  PREVIEW_COMPLAINTS,
  PREVIEW_DEPARTMENTS_ANALYTICS,
  PREVIEW_DUPLICATES,
  PREVIEW_GEO_POINTS,
  PREVIEW_HOTSPOTS,
  PREVIEW_PRIORITY_COUNTS,
  PREVIEW_TRENDS,
  PREVIEW_USERS,
  type PreviewComplaintItem,
} from '@/data/previewData';
import { useToast } from '@/hooks';
import type { DuplicateMatchListResponse } from '@/types';
import { formatDisplayDate } from '@/utils';

export function AdminPreviewDashboard() {
  return (
    <div>
      <PageHeader
        title="Admin Governance Overview (Preview)"
        description="Complete visual layout of executive KPIs, complaint lifecycle charts, department SLA analytics, and spatial markers."
        actions={<StatusBadge label="Sample Demonstration Metrics" tone="burgundy" dot />}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total Complaints (Demo)', value: 1460, icon: ClipboardList },
          { label: 'Pending Review (Demo)', value: 214, icon: Clock },
          { label: 'In Progress (Demo)', value: 162, icon: Wrench },
          { label: 'Resolved (Demo)', value: 1084, icon: CheckCircle2 },
          { label: 'Overdue SLA (Demo)', value: 72, icon: AlertOctagon },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} interactive padding="sm">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-civic-muted">
                    {kpi.label}
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-extrabold text-civic-text">
                    <AnimatedCounter target={kpi.value} />
                  </p>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-civic-border bg-civic-bg-secondary text-civic-champagne">
                  <Icon className="h-4.5 w-4.5" />
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <h2 className="mb-4 font-display text-base font-bold text-civic-text">
            Submitted vs. Resolved Trends (Demo)
          </h2>
          <ComplaintTrendsChart data={PREVIEW_TRENDS} />
        </Card>
        <Card className="lg:col-span-5">
          <h2 className="mb-4 font-display text-base font-bold text-civic-text">
            Final Priority Distribution (Demo)
          </h2>
          <PriorityDistributionChart data={PREVIEW_PRIORITY_COUNTS} />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <h2 className="mb-4 font-display text-base font-bold text-civic-text">
            Department Throughput (Demo)
          </h2>
          <DepartmentPerformanceChart data={PREVIEW_DEPARTMENTS_ANALYTICS} />
        </Card>
        <Card className="lg:col-span-6">
          <h2 className="mb-4 font-display text-base font-bold text-civic-text">
            Category Volume (Demo)
          </h2>
          <CategoryDistributionChart data={PREVIEW_CATEGORY_ANALYTICS} />
        </Card>
      </div>
    </div>
  );
}

export function AdminPreviewComplaints() {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PREVIEW_COMPLAINTS.filter((c) => {
      const matchQ =
        !q || c.title.toLowerCase().includes(q) || c.tracking_id.toLowerCase().includes(q);
      const matchDept = !deptFilter || c.department_code === deptFilter;
      return matchQ && matchDept;
    });
  }, [deptFilter, search]);

  const cols: DataTableColumn<PreviewComplaintItem>[] = [
    {
      key: 'ref',
      header: 'Tracking ID',
      render: (r) => <span className="font-mono text-xs font-bold text-civic-champagne">{r.tracking_id}</span>,
    },
    {
      key: 'title',
      header: 'Complaint & Citizen',
      render: (r) => (
        <div>
          <p className="font-semibold text-civic-text">{r.title}</p>
          <p className="text-xs text-civic-muted">{r.citizen_name} &bull; {r.department_name}</p>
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
      header: 'Incident Date',
      render: (r) => <span className="font-mono text-xs text-civic-muted">{r.incident_date ?? 'N/A'}</span>,
    },
  ];

  return (
    <div>
      <PageHeader title="All Complaints (Admin Preview)" description="Sample cross-department complaint directory." />
      <Card className="mb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField id="adm-prev-q" label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title or tracking ID..." />
          <SelectField
            id="adm-prev-d"
            label="Department Code"
            placeholder="All departments"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            options={[
              { value: 'SAN', label: 'SAN — Sewerage' },
              { value: 'PWD', label: 'PWD — Roads' },
              { value: 'WAT', label: 'WAT — Water' },
              { value: 'LIT', label: 'LIT — Streetlights' },
            ]}
          />
        </div>
      </Card>
      <DataTable columns={cols} data={filtered} rowKey={(r) => String(r.id)} />
    </div>
  );
}

export function AdminPreviewUsers() {
  const { showToast } = useToast();
  const [roleFilter, setRoleFilter] = useState('');
  const [users, setUsers] = useState(PREVIEW_USERS);

  const visible = roleFilter ? users.filter((u) => u.role === roleFilter) : users;

  return (
    <div>
      <PageHeader
        title="User Management (Preview)"
        description="Illustrative Citizen, Officer, and Admin account directory."
        actions={<StatusBadge label={`${users.length} Sample Accounts`} tone="teal" />}
      />
      <Card className="mb-5 max-w-xs">
        <SelectField
          id="adm-u-role"
          label="Role Filter"
          placeholder="All roles"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          options={[
            { value: 'citizen', label: 'Citizen' },
            { value: 'officer', label: 'Officer' },
            { value: 'admin', label: 'Admin' },
          ]}
        />
      </Card>
      <DataTable
        rowKey={(u) => String(u.id)}
        data={visible}
        columns={[
          {
            key: 'name',
            header: 'User',
            render: (u) => (
              <div>
                <p className="font-semibold text-civic-text">{u.full_name}</p>
                <p className="text-xs text-civic-muted">{u.email}</p>
              </div>
            ),
          },
          { key: 'role', header: 'Role', render: (u) => <StatusBadge role={u.role} /> },
          { key: 'dept', header: 'Department', render: (u) => <span className="text-xs text-civic-muted">{u.department}</span> },
          {
            key: 'status',
            header: 'Status',
            render: (u) => (
              <StatusBadge label={u.is_active ? 'Active' : 'Disabled'} tone={u.is_active ? 'success' : 'neutral'} />
            ),
          },
          {
            key: 'toggle',
            header: 'Demo Toggle',
            render: (u) => (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setUsers((prev) =>
                    prev.map((x) => (x.id === u.id ? { ...x, is_active: !x.is_active } : x)),
                  );
                  showToast({
                    title: 'User Status Toggled (Preview)',
                    description: `${u.full_name} preview status updated locally.`,
                    tone: 'teal',
                  });
                }}
              >
                {u.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}

export function AdminPreviewOfficers() {
  const officers = PREVIEW_USERS.filter((u) => u.role === 'officer');
  return (
    <div>
      <PageHeader title="Officer Management (Preview)" description="Sample field officer roster and department assignments." />
      <div className="grid gap-4 md:grid-cols-3">
        {officers.map((off) => (
          <Card key={off.id} interactive>
            <div className="flex items-start justify-between">
              <Users className="h-5 w-5 text-civic-teal-muted" />
              <StatusBadge label={off.is_active ? 'Active' : 'Inactive'} tone={off.is_active ? 'success' : 'neutral'} />
            </div>
            <h3 className="mt-3 font-display text-base font-bold text-civic-text">{off.full_name}</h3>
            <p className="text-xs text-civic-muted">{off.email}</p>
            <p className="mt-2 font-mono text-xs text-civic-champagne">{off.department}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function AdminPreviewDepartments() {
  return (
    <div>
      <PageHeader title="Municipal Departments (Preview)" description="Sample department directory synced with category routing rules." />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {PREVIEW_DEPARTMENTS_ANALYTICS.map((d) => (
          <Card key={d.department_id} interactive>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-civic-champagne">{d.department_code}</span>
              <Building2 className="h-4.5 w-4.5 text-civic-teal-muted" />
            </div>
            <h3 className="mt-2 font-display text-base font-bold text-civic-text">{d.department_name}</h3>
            <div className="mt-3 flex justify-between text-xs text-civic-muted">
              <span>Total: {d.total_complaints}</span>
              <span>Resolved: {d.resolved_complaints}</span>
              <span>Rate: {d.resolution_rate ?? '—'}%</span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function AdminPreviewAIIntelligence() {
  return (
    <div>
      <PageHeader
        title="Admin AI Intelligence Center (Preview)"
        description="Executive view of integrated models (XLM-R, E5 v2.1, DBSCAN) and pending verification modules (XGBoost, YOLO)."
        actions={<StatusBadge label="Preview Telemetry" tone="champagne" />}
      />
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {PLANNED_AI_CAPABILITIES.map((cap) => (
          <PlannedAIModuleCard key={cap.id} capability={cap} />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-civic-text">
              XLM-R Category Distribution (Sample)
            </h2>
            <Cpu className="h-4 w-4 text-civic-teal-muted" />
          </div>
          <CategoryDistributionChart data={PREVIEW_CATEGORY_ANALYTICS} />
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-civic-text">
              Severity Breakdown (XGBoost Pending)
            </h2>
            <StatusBadge label="Manual / Default Priority" tone="champagne" />
          </div>
          <PriorityDistributionChart data={PREVIEW_PRIORITY_COUNTS} />
        </Card>
      </div>
    </div>
  );
}

export function AdminPreviewDuplicateReview() {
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
      title: `Admin Duplicate Demo: ${decision}`,
      description: 'Preview updated cleanly. Never auto-merges or deletes records.',
      tone: 'champagne',
    });
  };

  return (
    <div>
      <PageHeader
        title="Admin Duplicate Oversight (Preview)"
        description="System-wide E5 v2.1 comparison and incident-date suppression preview."
        actions={<StatusBadge label="E5 v2.1 Integrated" tone="teal" icon-left={<CopyCheck />} />}
      />
      <DuplicateReviewPanel data={dupState} onReview={handleReview} />
    </div>
  );
}

export function AdminPreviewHotspots() {
  return (
    <div>
      <PageHeader
        title="DBSCAN Geographic Hotspot Analytics (Preview)"
        description="Interactive Leaflet density visualization using sample cluster coordinates."
        actions={<StatusBadge label="Sample Spatial Clusters" tone="champagne" />}
      />
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CivicMap
            points={PREVIEW_GEO_POINTS}
            hotspots={PREVIEW_HOTSPOTS}
            isDemoPreview
            heightClassName="h-[400px]"
          />
        </Card>
        <Card className="lg:col-span-4 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-civic-text">
            <MapPin className="h-4.5 w-4.5 text-civic-champagne" />
            Sample Clusters ({PREVIEW_HOTSPOTS.length})
          </h2>
          {PREVIEW_HOTSPOTS.map((hs) => (
            <div key={hs.hotspot_id} className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="font-mono font-bold text-civic-champagne">Cluster #{hs.cluster_id}</span>
                <StatusBadge label={`${hs.complaint_count} reports`} tone="burgundy" />
              </div>
              <p className="mt-1 font-mono text-[11px] text-civic-muted">
                {hs.center_latitude.toFixed(4)}, {hs.center_longitude.toFixed(4)} &bull; r={hs.radius_km} km
              </p>
              <p className="mt-1 text-[11px] text-civic-teal-muted">
                Latest: {formatDisplayDate(hs.latest_complaint_at)}
              </p>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

export function AdminPreviewReports() {
  return (
    <div>
      <PageHeader title="Reports & Citizen Feedback (Preview)" description="Sample SLA compliance, resolution speed, and satisfaction metrics." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card padding="sm">
          <p className="text-[11px] uppercase text-civic-muted">SLA Compliance (Sample)</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-civic-teal-muted">82.4%</p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] uppercase text-civic-muted">Avg Resolution (Sample)</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-civic-champagne">36.6 hrs</p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] uppercase text-civic-muted">Citizen Rating (Sample)</p>
          <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold text-civic-text">
            4.5 <Star className="h-5 w-5 text-civic-champagne" />
          </p>
        </Card>
      </div>
      <Card>
        <h2 className="mb-4 font-display text-base font-bold text-civic-text">
          Department SLA Breakdown (Sample)
        </h2>
        <DepartmentPerformanceChart data={PREVIEW_DEPARTMENTS_ANALYTICS} />
      </Card>
    </div>
  );
}

export function AdminPreviewSettings() {
  const { showToast } = useToast();
  const [eps, setEps] = useState('0.5');
  const [threshold, setThreshold] = useState('0.60');
  return (
    <div>
      <PageHeader title="Governance Settings (Preview)" description="Sample threshold and DBSCAN configuration controls." />
      <Card className="max-w-lg space-y-4">
        <InputField id="adm-set-eps" label="Default DBSCAN Radius (eps_km)" value={eps} onChange={(e) => setEps(e.target.value)} />
        <InputField id="adm-set-th" label="XLM-R Confidence Display Threshold" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
        <Button
          variant="burgundy"
          leftIcon={<ShieldAlert className="h-4 w-4" />}
          onClick={() =>
            showToast({ title: 'Settings Demo Saved', description: 'Visual configuration preview only.', tone: 'champagne' })
          }
        >
          Apply Preview Configuration
        </Button>
      </Card>
    </div>
  );
}
