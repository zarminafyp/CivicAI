import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  SearchCheck,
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
import { complaintService, notificationService } from '@/services/api';
import type { ApiError, CategoryAnalyticsItem, Complaint, NotificationItemData } from '@/types';
import { formatDisplayDate } from '@/utils';

export function CitizenDashboardPage() {
  const { user, backendConfigured } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [totalRecords, setTotalRecords] = useState<number | null>(null);
  const [statusTotals, setStatusTotals] = useState<{
    pending: number;
    active: number;
    resolved: number;
  } | null>(null);
  const [notifications, setNotifications] = useState<NotificationItemData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Your complaint statistics and recent reports appear once connected to an active CivicAI backend server.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [complaintsRes, notifRes] = await Promise.all([
        complaintService.listMyComplaints({ skip: 0, limit: 100 }),
        notificationService.listNotifications({ page: 1, page_size: 4 }),
      ]);
      setComplaints(complaintsRes.items);
      setTotalRecords(complaintsRes.total);
      setNotifications(notifRes.items);

      if (complaintsRes.total <= complaintsRes.items.length) {
        const items = complaintsRes.items;
        setStatusTotals({
          pending: items.filter((c) => c.status === 'submitted' || c.status === 'under_review').length,
          active: items.filter(
            (c) => c.status === 'assigned' || c.status === 'in_progress' || c.status === 'reopened',
          ).length,
          resolved: items.filter((c) => c.status === 'resolved' || c.status === 'closed').length,
        });
      } else {
        const [sub, rev, asg, prog, reo, res, cls] = await Promise.all([
          complaintService.listMyComplaints({ status: 'submitted', limit: 1 }),
          complaintService.listMyComplaints({ status: 'under_review', limit: 1 }),
          complaintService.listMyComplaints({ status: 'assigned', limit: 1 }),
          complaintService.listMyComplaints({ status: 'in_progress', limit: 1 }),
          complaintService.listMyComplaints({ status: 'reopened', limit: 1 }),
          complaintService.listMyComplaints({ status: 'resolved', limit: 1 }),
          complaintService.listMyComplaints({ status: 'closed', limit: 1 }),
        ]);
        setStatusTotals({
          pending: sub.total + rev.total,
          active: asg.total + prog.total + reo.total,
          resolved: res.total + cls.total,
        });
      }
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const hasLiveStats = backendConfigured && !error && !loading;
  const totalCount = hasLiveStats ? (totalRecords ?? complaints.length) : null;
  const pendingCount = hasLiveStats ? (statusTotals?.pending ?? 0) : null;
  const inProgressCount = hasLiveStats ? (statusTotals?.active ?? 0) : null;
  const resolvedCount = hasLiveStats ? (statusTotals?.resolved ?? 0) : null;

  const statusChartData: CategoryAnalyticsItem[] =
    hasLiveStats && (totalCount ?? 0) > 0
      ? [
          {
            category_id: 1,
            category_name: 'Submitted / Review',
            total_complaints: pendingCount ?? 0,
            overdue_complaints: 0,
            resolution_rate: null,
          },
          {
            category_id: 2,
            category_name: 'Assigned / Active',
            total_complaints: inProgressCount ?? 0,
            overdue_complaints: 0,
            resolution_rate: null,
          },
          {
            category_id: 3,
            category_name: 'Resolved / Closed',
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

  return (
    <div>
      <PageHeader
        title={`Welcome, ${user?.full_name ?? 'Citizen'}`}
        description="Submit new complaints with photographs, follow status milestones, and verify resolutions."
        actions={
          <>
            <Link to="/citizen/track">
              <Button variant="outline" leftIcon={<SearchCheck className="h-4 w-4" />}>
                Track by ID
              </Button>
            </Link>
            <Link to="/citizen/complaints/new">
              <Button variant="copper" leftIcon={<FilePlus2 className="h-4 w-4" />}>
                Report a Civic Issue
              </Button>
            </Link>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiStatCard
          label="Total Complaints"
          value={totalCount}
          icon={<ClipboardList className="h-5 w-5" />}
          accent="accent"
          helper="Submitted under your account"
        />
        <KpiStatCard
          label="Submitted / Review"
          value={pendingCount}
          icon={<Clock className="h-5 w-5" />}
          accent="copper"
          helper="Awaiting triage or officer assignment"
        />
        <KpiStatCard
          label="In Progress"
          value={inProgressCount}
          icon={<Wrench className="h-5 w-5" />}
          accent="sage"
          helper="Active department investigation"
        />
        <KpiStatCard
          label="Resolved"
          value={resolvedCount}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="success"
          helper="Completed with formal resolution"
        />
      </div>

      {loading ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadDashboard}
          action={
            <Link to="/citizen/complaints/new">
              <Button variant="outline" size="sm">
                Report a Civic Issue
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Recent Complaint Activity
                </h2>
                <Link
                  to="/citizen/complaints"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-civic-sage hover:text-civic-text"
                >
                  View All <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {complaints.length === 0 ? (
                <EmptyState
                  title="No Complaints Submitted Yet"
                  description="When you report a civic issue, it will appear here with real-time milestones."
                  action={
                    <Link to="/citizen/complaints/new">
                      <Button variant="copper" size="sm">
                        Report a Civic Issue
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-civic-border">
                  {complaints.slice(0, 5).map((item) => (
                    <Link
                      key={item.id}
                      to={`/citizen/complaints/${item.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-civic-elevated/50"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-civic-copper-light">
                          {item.tracking_id}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-civic-text">
                          {item.title}
                        </p>
                        <p className="text-xs text-civic-muted">
                          {item.category?.name ?? `Category #${item.category_id}`} &bull;{' '}
                          {formatDisplayDate(item.created_at)}
                        </p>
                      </div>
                      <StatusBadge status={item.status} />
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            {statusChartData.length > 0 && (
              <Card>
                <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                  Complaint Status Overview
                </h2>
                <CategoryDistributionChart data={statusChartData} />
              </Card>
            )}
          </div>

          <div className="space-y-6 lg:col-span-4">
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-civic-text">
                  <Bell className="h-4 w-4 text-civic-copper" aria-hidden="true" />
                  Notifications
                </h2>
                <Link
                  to="/citizen/notifications"
                  className="text-xs font-semibold text-civic-sage hover:text-civic-text"
                >
                  Open Inbox
                </Link>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-civic-muted">No recent notifications available.</p>
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3 text-xs"
                    >
                      <p className="font-semibold text-civic-text">{n.title}</p>
                      <p className="mt-1 line-clamp-2 text-civic-muted">{n.message}</p>
                    </div>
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
