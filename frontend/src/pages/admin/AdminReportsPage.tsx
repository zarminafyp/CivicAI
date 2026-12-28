import { CheckCircle2, Clock, Download, FileBarChart2, RotateCcw, ShieldAlert, Star } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorState,
  InputField,
  LoadingSkeleton,
  Pagination,
  SelectField,
  StatusBadge,
} from '@/components/common';
import { KpiStatCard, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService, analyticsService } from '@/services/api';
import type {
  AdminFeedbackItem,
  ApiError,
  Department,
  EscalationAnalyticsResponse,
  FeedbackAnalyticsResponse,
  OfficerAnalyticsItem,
  ResolutionAnalyticsResponse,
  SLAAnalyticsResponse,
} from '@/types';
import { formatAnalyticsNumber, formatDisplayDate } from '@/utils';

export function AdminReportsPage() {
  const { backendConfigured } = useAuth();
  const [sla, setSla] = useState<SLAAnalyticsResponse | null>(null);
  const [escalations, setEscalations] = useState<EscalationAnalyticsResponse | null>(null);
  const [resolutions, setResolutions] = useState<ResolutionAnalyticsResponse | null>(null);
  const [feedback, setFeedback] = useState<FeedbackAnalyticsResponse | null>(null);
  const [officers, setOfficers] = useState<OfficerAnalyticsItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [fbItems, setFbItems] = useState<AdminFeedbackItem[]>([]);
  const [fbTotal, setFbTotal] = useState(0);
  const [fbPage, setFbPage] = useState(1);
  const fbLimit = 10;
  const [fbRating, setFbRating] = useState('');
  const [fbDeptId, setFbDeptId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const requestSeqRef = useRef(0);

  const loadReports = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'SLA, Escalation, Resolution, Feedback oversight, and Export reports require an active FastAPI backend.',
        isBackendUnavailable: true,
      });
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    const range = {
      start_date: startDate || undefined,
      end_date: endDate || undefined,
    };
    try {
      const [slaRes, escRes, resAnalytics, fbRes, offRes, fbListRes, deptList] = await Promise.all([
        analyticsService.getSlaAnalytics(range),
        analyticsService.getEscalationAnalytics(range),
        analyticsService.getResolutionAnalytics(range),
        analyticsService.getFeedbackAnalytics(range),
        analyticsService.getOfficerAnalytics({ ...range, skip: 0, limit: 25 }),
        adminService.listFeedback({
          rating: fbRating ? Number(fbRating) : undefined,
          department_id: fbDeptId || undefined,
          ...range,
          skip: (fbPage - 1) * fbLimit,
          limit: fbLimit,
        }),
        adminService.listDepartments().catch(() => []),
      ]);
      if (seq !== requestSeqRef.current) return;
      setSla(slaRes);
      setEscalations(escRes);
      setResolutions(resAnalytics);
      setFeedback(fbRes);
      setOfficers(offRes.items);
      setFbItems(fbListRes.items);
      setFbTotal(fbListRes.total);
      setDepartments(deptList);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err as ApiError);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [backendConfigured, endDate, fbDeptId, fbPage, fbRating, startDate]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExport = async (fmt: 'csv' | 'json') => {
    setExporting(fmt);
    setExportMsg(null);
    try {
      const filters = {
        department_id: fbDeptId || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      };
      if (fmt === 'csv') {
        const blob = await adminService.exportComplaintsReportCsv(filters);
        triggerDownload(blob, `scms-complaints-report-${new Date().toISOString().slice(0, 10)}.csv`);
        setExportMsg('CSV complaint report exported (privacy-safe, excludes Citizen PII).');
      } else {
        const payload = await adminService.exportComplaintsReportJson(filters);
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        triggerDownload(blob, `scms-complaints-report-${new Date().toISOString().slice(0, 10)}.json`);
        setExportMsg(
          `JSON report exported (${payload.exported_count} of ${payload.total_matching} matching rows).`,
        );
      }
    } catch (err) {
      setExportMsg((err as ApiError).message || 'Report export failed.');
    } finally {
      setExporting(null);
    }
  };

  const officerCols: DataTableColumn<OfficerAnalyticsItem>[] = [
    {
      key: 'name',
      header: 'Officer',
      render: (row) => (
        <div>
          <p className="font-semibold text-civic-text">{row.officer_name}</p>
          <p className="text-xs text-civic-muted">{row.department_name ?? 'N/A'}</p>
        </div>
      ),
    },
    {
      key: 'assigned',
      header: 'Active / Total',
      render: (row) => (
        <span className="font-mono text-xs">
          {row.currently_assigned_complaints} / {row.total_assigned_complaints}
        </span>
      ),
    },
    {
      key: 'resolved',
      header: 'Resolved',
      render: (row) => <span className="font-mono text-xs text-civic-sage">{row.resolved_complaints}</span>,
    },
    {
      key: 'avg_hours',
      header: 'Avg Hours',
      render: (row) => (
        <span className="font-mono text-xs">
          {formatAnalyticsNumber(row.average_resolution_hours, 'h')}
        </span>
      ),
    },
    {
      key: 'resolution_rate',
      header: 'Resolution Rate',
      render: (row) => (
        <StatusBadge
          label={formatAnalyticsNumber(row.resolution_rate, '%')}
          tone={
            row.resolution_rate === null
              ? 'neutral'
              : row.resolution_rate >= 75
                ? 'sage'
                : row.resolution_rate >= 40
                  ? 'copper'
                  : 'neutral'
          }
        />
      ),
    },
  ];

  const feedbackCols: DataTableColumn<AdminFeedbackItem>[] = [
    {
      key: 'tracking',
      header: 'Complaint',
      render: (row) => (
        <div>
          <Link
            to={`/admin/complaints/${row.complaint_id}`}
            className="font-mono text-xs font-bold text-civic-copper-light hover:underline"
          >
            {row.complaint_tracking_id ?? `#${row.complaint_id}`}
          </Link>
          <p className="max-w-xs truncate text-xs text-civic-muted">{row.complaint_title ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Department / Officer',
      render: (row) => (
        <div className="text-xs">
          <p className="text-civic-text">{row.department_name ?? 'N/A'}</p>
          <p className="text-civic-muted">{row.officer_name ?? `Officer #${row.officer_id ?? '—'}`}</p>
        </div>
      ),
    },
    {
      key: 'rating',
      header: 'Rating',
      render: (row) => (
        <StatusBadge
          label={`${row.rating} / 5`}
          tone={row.rating >= 4 ? 'success' : row.rating <= 2 ? 'danger' : 'copper'}
        />
      ),
    },
    {
      key: 'comments',
      header: 'Citizen Comments',
      render: (row) => (
        <span className="line-clamp-2 max-w-sm text-xs text-civic-text">
          {row.comments || '—'}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Date',
      render: (row) => (
        <span className="text-xs text-civic-muted">{formatDisplayDate(row.created_at)}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Governance Reports & Citizen Feedback"
        description="Real SLA compliance, formal resolution durations, citizen feedback oversight, and privacy-safe CSV/JSON complaint exports."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Reports & Feedback' },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!backendConfigured || exporting !== null}
              isLoading={exporting === 'csv'}
              onClick={() => void handleExport('csv')}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export CSV
            </Button>
            <Button
              variant="copper"
              disabled={!backendConfigured || exporting !== null}
              isLoading={exporting === 'json'}
              onClick={() => void handleExport('json')}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export JSON
            </Button>
          </div>
        }
      />

      {exportMsg && (
        <div className="mb-5 rounded-xl border border-civic-accent/40 bg-civic-surface px-4 py-3 text-xs text-civic-sage">
          {exportMsg}
        </div>
      )}

      <Card className="mb-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-civic-sage">
              Global Report Date Window
            </p>
            <p className="text-xs text-civic-muted">
              Date filters apply across SLA, Resolution, Escalation KPIs, Exports, and Feedback below.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => {
              setFbDeptId('');
              setFbRating('');
              setStartDate('');
              setEndDate('');
              setFbPage(1);
            }}
          >
            Reset All Filters
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <InputField
            id="rep-start"
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => {
              setFbPage(1);
              setStartDate(e.target.value);
            }}
          />
          <InputField
            id="rep-end"
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => {
              setFbPage(1);
              setEndDate(e.target.value);
            }}
          />
          <SelectField
            id="rep-dept"
            label="Feedback & Export Dept Scope"
            placeholder="All departments"
            value={fbDeptId}
            onChange={(e) => {
              setFbPage(1);
              setFbDeptId(e.target.value);
            }}
            options={departments.map((d) => ({ value: String(d.id), label: `${d.name} (${d.code})` }))}
          />
          <SelectField
            id="rep-rating"
            label="Feedback Table Rating"
            placeholder="All ratings (1–5)"
            value={fbRating}
            onChange={(e) => {
              setFbPage(1);
              setFbRating(e.target.value);
            }}
            options={[
              { value: '5', label: '5 Stars' },
              { value: '4', label: '4 Stars' },
              { value: '3', label: '3 Stars' },
              { value: '2', label: '2 Stars' },
              { value: '1', label: '1 Star' },
            ]}
          />
        </div>
      </Card>

      {loading ? (
        <LoadingSkeleton variant="card" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadReports}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiStatCard
              label="SLA Compliance"
              value={sla?.sla_compliance_percentage}
              suffix="%"
              icon={<CheckCircle2 className="h-5 w-5" />}
              accent="accent"
              helper={`Within SLA: ${sla?.resolved_within_sla ?? 0}`}
            />
            <KpiStatCard
              label="Avg Resolution Time"
              value={resolutions?.average_resolution_hours}
              suffix=" hrs"
              icon={<Clock className="h-5 w-5" />}
              accent="sage"
              helper={`Resolutions: ${resolutions?.total_resolutions ?? 0}`}
            />
            <KpiStatCard
              label="Escalated Cases"
              value={escalations?.total_escalated_complaints}
              icon={<ShieldAlert className="h-5 w-5" />}
              accent="copper"
              helper={`Rate: ${formatAnalyticsNumber(escalations?.escalation_percentage, '%')}`}
            />
            <KpiStatCard
              label="Citizen Avg Rating"
              value={feedback?.average_rating}
              suffix="/5"
              icon={<Star className="h-5 w-5" />}
              accent="copper"
              helper={`Feedback entries: ${feedback?.total_feedback ?? 0}`}
            />
          </div>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-civic-text">
                <Star className="h-4.5 w-4.5 text-civic-copper" />
                Citizen Feedback Oversight ({fbTotal})
              </h2>
              <StatusBadge label="GET /admin/feedback" tone="sage" />
            </div>
            <DataTable
              columns={feedbackCols}
              data={fbItems}
              rowKey={(row) => String(row.id)}
              emptyState={
                <EmptyState
                  title="No Citizen Feedback Entries"
                  description="Feedback submitted after complaint resolution appears here."
                />
              }
            />
            <Pagination
              currentPage={fbPage}
              totalItems={fbTotal}
              pageSize={fbLimit}
              onPageChange={setFbPage}
            />
          </Card>

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-civic-text">
                <FileBarChart2 className="h-4.5 w-4.5 text-civic-sage" />
                Officer Workload &amp; Feedback Metrics
              </h2>
              <StatusBadge label="GET /admin/analytics/officers" tone="sage" />
            </div>
            <DataTable
              columns={officerCols}
              data={officers}
              rowKey={(row) => String(row.officer_id)}
              emptyState={
                <EmptyState
                  title="No Officer Metrics Returned"
                  description="Officer analytics populate once cases are resolved."
                />
              }
            />
          </Card>
        </div>
      )}
    </div>
  );
}
