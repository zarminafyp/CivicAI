import { Eye } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button,
  Card,
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Pagination,
  SelectField,
  StatusBadge,
} from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { complaintService, officerService } from '@/services/api';
import type { ApiError, Complaint, ComplaintStatus } from '@/types';
import { formatDisplayDate } from '@/utils';

const STATUS_OPTIONS = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
  { value: 'reopened', label: 'Reopened' },
];

export function DepartmentComplaintsPage() {
  const { user, backendConfigured } = useAuth();
  const navigate = useNavigate();

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 10;
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | ''>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [categoryOptions, setCategoryOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!backendConfigured) return;
    complaintService
      .listCategories()
      .then((cats) => setCategoryOptions(cats.map((c) => ({ value: String(c.id), label: c.name }))))
      .catch(() => {});
  }, [backendConfigured]);

  const loadDepartmentQueue = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Department queue requires an active FastAPI backend (GET /api/v1/complaints/department).',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await officerService.listDepartmentComplaints({
        skip: (page - 1) * limit,
        limit,
        status: statusFilter || undefined,
        category_id: categoryFilter || undefined,
      });
      setComplaints(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured, categoryFilter, page, statusFilter]);

  useEffect(() => {
    void loadDepartmentQueue();
  }, [loadDepartmentQueue]);

  const columns: DataTableColumn<Complaint>[] = [
    {
      key: 'tracking_id',
      header: 'Tracking ID',
      render: (row) => (
        <span className="font-mono text-xs font-bold text-civic-copper-light">
          {row.tracking_id}
        </span>
      ),
    },
    {
      key: 'title',
      header: 'Complaint',
      render: (row) => (
        <div>
          <p className="font-semibold text-civic-text">{row.title}</p>
          <p className="text-xs text-civic-muted">{row.address_text ?? 'Pinned coords'}</p>
        </div>
      ),
    },
    {
      key: 'officer',
      header: 'Assigned Officer',
      render: (row) => (
        <span className="text-xs text-civic-muted">
          {row.assigned_officer?.full_name ?? 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <StatusBadge priority={row.final_priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'created_at',
      header: 'Submitted',
      render: (row) => (
        <span className="text-xs text-civic-muted">{formatDisplayDate(row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <Link
          to={`/officer/complaints/${row.id}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-xs font-semibold text-civic-sage hover:text-civic-text"
        >
          <Eye className="h-3.5 w-3.5" />
          Inspect
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Department Complaints Queue"
        description={
          user?.department_name
            ? `Complaints scoped to ${user.department_name} per backend RBAC.`
            : 'Complaints belonging to your authorized department.'
        }
        breadcrumbs={[
          { label: 'Dashboard', to: '/officer/dashboard' },
          { label: 'Department Queue' },
        ]}
      />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            id="dept-status"
            label="Status"
            placeholder="All statuses"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value as ComplaintStatus | '');
            }}
          />
          <SelectField
            id="dept-cat"
            label="Category"
            placeholder="All categories"
            options={categoryOptions}
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
          />
          <div className="flex items-end">
            <Button
              variant="outline"
              onClick={() => {
                setStatusFilter('');
                setCategoryFilter('');
                setPage(1);
              }}
            >
              Reset
            </Button>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadDepartmentQueue}
        />
      ) : (
        <div className="space-y-4">
          <DataTable
            columns={columns}
            data={complaints}
            rowKey={(row) => String(row.id)}
            onRowClick={(row) => navigate(`/officer/complaints/${row.id}`)}
            emptyState={
              <EmptyState
                title="Department Queue Clear"
                description="No complaints are queued for your department."
              />
            }
          />
          <Pagination
            currentPage={page}
            totalItems={total}
            pageSize={limit}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
