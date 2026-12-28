import { Eye, FilePlus2, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { complaintService } from '@/services/api';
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
  { value: 'rejected_by_officer', label: 'Rejected by Officer' },
];

export function MyComplaintsPage() {
  const { backendConfigured } = useAuth();
  const navigate = useNavigate();

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 10;

  const [search, setSearch] = useState('');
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

  const loadComplaints = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Complaint history requires an active FastAPI backend (GET /api/v1/complaints/my).',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await complaintService.listMyComplaints({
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
    void loadComplaints();
  }, [loadComplaints]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return complaints;
    return complaints.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.tracking_id.toLowerCase().includes(q) ||
        (c.address_text ?? '').toLowerCase().includes(q),
    );
  }, [complaints, search]);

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
        <div className="max-w-xs">
          <p className="truncate font-semibold text-civic-text">{row.title}</p>
          <p className="truncate text-xs text-civic-muted">{row.address_text ?? 'Map pinned'}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <span className="text-xs font-medium text-civic-sage">
          {row.category?.name ?? `#${row.category_id}`}
        </span>
      ),
    },
    {
      key: 'incident_date',
      header: 'Incident Date',
      render: (row) => (
        <span className="font-mono text-xs text-civic-muted">
          {row.incident_date ?? 'N/A'}
        </span>
      ),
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
          to={`/citizen/complaints/${row.id}`}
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
        title="My Complaints"
        description="Search and filter complaints submitted under your authenticated Citizen account."
        breadcrumbs={[
          { label: 'Dashboard', to: '/citizen/dashboard' },
          { label: 'My Complaints' },
        ]}
        actions={
          <Link to="/citizen/complaints/new">
            <Button variant="copper" leftIcon={<FilePlus2 className="h-4 w-4" />}>
              Submit Complaint
            </Button>
          </Link>
        }
      />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-4">
          <InputField
            id="citizen-search"
            label="Filter Current Page"
            placeholder="Title, tracking ID, or address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            rightSlot={<Search className="h-4 w-4 text-civic-muted" />}
          />
          <SelectField
            id="citizen-status-filter"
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
            id="citizen-cat-filter"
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
                setSearch('');
                setStatusFilter('');
                setCategoryFilter('');
                setPage(1);
              }}
            >
              Reset Filters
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
          onRetry={loadComplaints}
        />
      ) : (
        <div className="space-y-4">
          <DataTable
            columns={columns}
            data={filtered}
            rowKey={(row) => String(row.id)}
            onRowClick={(row) => navigate(`/citizen/complaints/${row.id}`)}
            emptyState={
              <EmptyState
                title="No Complaints Found"
                description="No complaints match your selected filters."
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
