import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  MapPin,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CategoryDistributionChart,
  ComplaintTrendsChart,
  DepartmentPerformanceChart,
  PriorityDistributionChart,
} from '@/components/charts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  StatusBadge,
} from '@/components/common';
import { CivicMap } from '@/components/maps';
import { KpiStatCard, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService, analyticsService } from '@/services/api';
import type {
  ApiError,
  CategoryAnalyticsItem,
  Complaint,
  ComplaintTrendPoint,
  DashboardOverviewResponse,
  DepartmentAnalyticsItem,
  GeographicComplaintPoint,
  PriorityCountItem,
} from '@/types';
import { formatAnalyticsNumber, formatDisplayDate } from '@/utils';

export function AdminDashboardPage() {
  const { backendConfigured } = useAuth();

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null);
  const [categories, setCategories] = useState<CategoryAnalyticsItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentAnalyticsItem[]>([]);
  const [priorities, setPriorities] = useState<PriorityCountItem[]>([]);
  const [trends, setTrends] = useState<ComplaintTrendPoint[]>([]);
  const [geoPoints, setGeoPoints] = useState<GeographicComplaintPoint[]>([]);
  const [recentComplaints, setRecentComplaints] = useState<Complaint[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const loadAdminOverview = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'System-wide KPIs, analytics charts, and geographic hotspots require an active FastAPI backend.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [ov, cat, dept, prio, tr, geo, recent] = await Promise.all([
        analyticsService.getOverview(),
        analyticsService.getCategoryDistribution(),
        analyticsService.getDepartmentPerformance(),
        analyticsService.getPriorityDistribution(),
        analyticsService.getComplaintTrends({ interval: 'day' }),
        analyticsService.getGeographicLocations({ skip: 0, limit: 200 }),
        adminService.listAllComplaints({ skip: 0, limit: 6 }),
      ]);
      setOverview(ov);
      setCategories(cat);
      setDepartments(dept);
      setPriorities(prio.final_priority_distribution);
      setTrends(tr);
      setGeoPoints(geo.points);
      setRecentComplaints(recent.items);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void loadAdminOverview();
  }, [loadAdminOverview]);

  const pendingReviewCount = overview
    ? overview.pending_complaints + overview.under_review_complaints
    : null;

  return (
    <div>
      <PageHeader
        title="System Administration Overview"
        description="Real-time governance telemetry across departments, SLA compliance, and AI intelligence modules."
        actions={
          <>
            <Link to="/admin/ai-center">
              <Button variant="outline" leftIcon={<Cpu className="h-4 w-4 text-civic-copper" />}>
                AI Intelligence Center
              </Button>
            </Link>
            <Link to="/admin/analytics">
              <Button variant="primary" leftIcon={<MapPin className="h-4 w-4" />}>
                DBSCAN Hotspots
              </Button>
            </Link>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiStatCard
          label="Total Complaints"
          value={overview?.total_complaints}
          icon={<ClipboardList className="h-5 w-5" />}
          accent="accent"
          helper={`Citizens: ${formatAnalyticsNumber(overview?.total_active_citizens)}`}
        />
        <KpiStatCard
          label="Pending / Review"
          value={pendingReviewCount}
          icon={<Clock className="h-5 w-5" />}
          accent="copper"
          helper="Awaiting triage or officer routing"
        />
        <KpiStatCard
          label="In Progress"
          value={overview?.in_progress_complaints}
          icon={<Wrench className="h-5 w-5" />}
          accent="sage"
          helper={`Officers: ${formatAnalyticsNumber(overview?.total_active_officers)}`}
        />
        <KpiStatCard
          label="Resolved & Closed"
          value={
            overview ? overview.resolved_complaints + overview.closed_complaints : null
          }
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="success"
          helper={`Avg Rating: ${formatAnalyticsNumber(overview?.average_feedback_rating, '/5')}`}
        />
        <KpiStatCard
          label="Overdue Cases"
          value={overview?.overdue_complaints}
          icon={<AlertOctagon className="h-5 w-5" />}
          accent="copper"
          helper={`Escalated: ${formatAnalyticsNumber(overview?.escalated_complaints)}`}
        />
      </div>

      {loading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadAdminOverview}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Lifecycle Complaint Trends
              </h2>
              <ComplaintTrendsChart data={trends} />
            </Card>
            <Card className="lg:col-span-5">
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Priority Distribution
              </h2>
              <PriorityDistributionChart data={priorities} />
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Department Performance
              </h2>
              <DepartmentPerformanceChart data={departments} />
            </Card>
            <Card className="lg:col-span-6">
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Category Breakdown
              </h2>
              <CategoryDistributionChart data={categories} />
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Geographic Distribution
                </h2>
                <Link
                  to="/admin/analytics"
                  className="text-xs font-semibold text-civic-sage hover:text-civic-text"
                >
                  Open DBSCAN Map
                </Link>
              </div>
              <CivicMap points={geoPoints} heightClassName="h-[300px]" />
            </Card>

            <Card className="lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Recent System Activity
                </h2>
                <Link
                  to="/admin/complaints"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-civic-sage hover:text-civic-text"
                >
                  View All <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {recentComplaints.length === 0 ? (
                <EmptyState
                  title="No Complaints Recorded"
                  description="System-wide complaint records appear here once submitted."
                />
              ) : (
                <div className="divide-y divide-civic-border">
                  {recentComplaints.map((c) => (
                    <Link
                      key={c.id}
                      to={`/admin/complaints/${c.id}`}
                      className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-civic-elevated/50"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-civic-copper-light">
                          {c.tracking_id}
                        </p>
                        <p className="truncate text-sm font-semibold text-civic-text">
                          {c.title}
                        </p>
                        <p className="text-xs text-civic-muted">
                          {c.department?.name ?? 'Pending dept'} &bull;{' '}
                          {formatDisplayDate(c.created_at)}
                        </p>
                      </div>
                      <StatusBadge status={c.status} />
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
