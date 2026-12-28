import {
  AlertOctagon,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  CopyCheck,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryDistributionChart } from '@/components/charts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  StatusBadge,
} from '@/components/common';
import { KpiStatCard, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { officerService } from '@/services/api';
import type { ApiError, CategoryAnalyticsItem, Complaint, OfficerDepartmentContext } from '@/types';
import { formatDisplayDate } from '@/utils';

export function OfficerDashboardPage() {
  const { user, backendConfigured } = useAuth();
  const [assigned, setAssigned] = useState<Complaint[]>([]);
  const [totalAssigned, setTotalAssigned] = useState<number | null>(null);
  const [statusCounts, setStatusCounts] = useState<{
    pending: number;
    inProgress: number;
    resolved: number;
    overdue: number;
  } | null>(null);
  const [deptContext, setDeptContext] = useState<OfficerDepartmentContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const loadWorkload = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Officer queues and department context load from /api/v1/complaints/assigned and /users/officer/department when FastAPI is running.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [res, ctx] = await Promise.all([
        officerService.listAssignedComplaints({ skip: 0, limit: 100 }),
        officerService.getDepartmentContext().catch(() => null),
      ]);
      setAssigned(res.items);
      setTotalAssigned(res.total);
      setDeptContext(ctx);

      if (res.total <= res.items.length) {
        const items = res.items;
        setStatusCounts({
          pending: items.filter(
            (c) => c.status === 'submitted' || c.status === 'under_review' || c.status === 'assigned',
          ).length,
          inProgress: items.filter((c) => c.status === 'in_progress' || c.status === 'reopened').length,
          resolved: items.filter((c) => c.status === 'resolved' || c.status === 'closed').length,
          overdue: items.filter((c) => Boolean(c.is_overdue)).length,
        });
      } else {
        const [sub, rev, asg, prog, reo, resC, cls] = await Promise.all([
          officerService.listAssignedComplaints({ status: 'submitted', limit: 1 }),
          officerService.listAssignedComplaints({ status: 'under_review', limit: 1 }),
          officerService.listAssignedComplaints({ status: 'assigned', limit: 1 }),
          officerService.listAssignedComplaints({ status: 'in_progress', limit: 1 }),
          officerService.listAssignedComplaints({ status: 'reopened', limit: 1 }),
          officerService.listAssignedComplaints({ status: 'resolved', limit: 1 }),
          officerService.listAssignedComplaints({ status: 'closed', limit: 1 }),
        ]);
        setStatusCounts({
          pending: sub.total + rev.total + asg.total,
          inProgress: prog.total + reo.total,
          resolved: resC.total + cls.total,
          overdue: res.items.filter((c) => Boolean(c.is_overdue)).length,
        });
      }
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void loadWorkload();
  }, [loadWorkload]);

  const hasLive = backendConfigured && !loading && !error;
  const assignedCount = hasLive ? (totalAssigned ?? assigned.length) : null;
  const pendingCount = hasLive ? (statusCounts?.pending ?? 0) : null;
  const inProgressCount = hasLive ? (statusCounts?.inProgress ?? 0) : null;
  const resolvedCount = hasLive ? (statusCounts?.resolved ?? 0) : null;
  const overdueCount = hasLive ? (statusCounts?.overdue ?? 0) : null;

  const statusChart: CategoryAnalyticsItem[] =
    hasLive && (assignedCount ?? 0) > 0
      ? [
          {
            category_id: 1,
            category_name: 'Review / Assigned',
            total_complaints: pendingCount ?? 0,
            overdue_complaints: 0,
            resolution_rate: null,
          },
          {
            category_id: 2,
            category_name: 'In Progress',
            total_complaints: inProgressCount ?? 0,
            overdue_complaints: 0,
            resolution_rate: null,
          },
          {
            category_id: 3,
            category_name: 'Resolved',
            total_complaints: resolvedCount ?? 0,
            status_distribution: {
              submitted: 0,
              under_review: 0,
              assigned: 0,
              in_progress: 0,
              reopened: 0,
              resolved: resolvedCount ?? 0,
              closed: 0,
              rejected_by_officer: 0,
            },
            overdue_complaints: 0,
            resolution_rate: null,
          },
        ]
      : [];

  const deptLabel = deptContext?.department_name ?? user?.department_name;

  return (
    <div>
      <PageHeader
        title={`Officer Workspace: ${user?.full_name ?? 'Field Officer'}`}
        description={
          deptLabel
            ? `Department: ${deptLabel} — Investigate assigned cases, review E5 v2.1 duplicate flags, and submit formal resolutions.`
            : 'Investigate assigned complaints, review duplicate candidates, and upload formal resolution proof.'
        }
        actions={
          <>
            <Link to="/officer/duplicates">
              <Button variant="outline" leftIcon={<CopyCheck className="h-4 w-4" />}>
                Duplicate Review
              </Button>
            </Link>
            <Link to="/officer/department-complaints">
              <Button variant="outline" leftIcon={<Building2 className="h-4 w-4" />}>
                Department Queue
              </Button>
            </Link>
            <Link to="/officer/assigned-complaints">
              <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Assigned Cases
              </Button>
            </Link>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiStatCard
          label="Assigned Cases"
          value={assignedCount}
          icon={<ClipboardList className="h-5 w-5" />}
          accent="accent"
        />
        <KpiStatCard
          label="Awaiting Action"
          value={pendingCount}
          icon={<Clock className="h-5 w-5" />}
          accent="copper"
        />
        <KpiStatCard
          label="In Progress"
          value={inProgressCount}
          icon={<Wrench className="h-5 w-5" />}
          accent="sage"
        />
        <KpiStatCard
          label="Resolved"
          value={resolvedCount}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="success"
        />
        <KpiStatCard
          label="Overdue SLA"
          value={overdueCount}
          icon={<AlertOctagon className="h-5 w-5" />}
          accent="copper"
        />
      </div>

      {loading ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadWorkload}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Assigned Cases Overview
                </h2>
                <Link
                  to="/officer/assigned-complaints"
                  className="text-xs font-semibold text-civic-sage hover:text-civic-text"
                >
                  Open Queue
                </Link>
              </div>

              {assigned.length === 0 ? (
                <EmptyState
                  title="No Assigned Complaints"
                  description="Complaints assigned to you by an administrator appear here."
                />
              ) : (
                <div className="divide-y divide-civic-border">
                  {assigned.slice(0, 5).map((item) => (
                    <Link
                      key={item.id}
                      to={`/officer/complaints/${item.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-civic-elevated/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-bold text-civic-copper-light">
                          {item.tracking_id}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-civic-text">
                          {item.title}
                        </p>
                        <p className="text-xs text-civic-muted">
                          {item.category?.name ?? `#${item.category_id}`} &bull;{' '}
                          {formatDisplayDate(item.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge priority={item.final_priority} />
                        <StatusBadge status={item.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <Card>
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Workload Breakdown
              </h2>
              <CategoryDistributionChart data={statusChart} />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
