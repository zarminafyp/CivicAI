import { Eye, RotateCcw, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { adminService } from '@/services/api';
import type { ApiError, Complaint, ComplaintPriority, ComplaintStatus } from '@/types';
import { formatDisplayDate, PRIORITY_LABELS } from '@/utils';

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

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export function AdminComplaintsPage() {
  const { backendConfigured } = useAuth();
  const navigate = useNavigate();

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 15;

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<ComplaintPriority | ''>('');
  const [escalatedFilter, setEscalatedFilter] = useState<'all' | 'true' | 'false'>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [officerFilter, setOfficerFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const [categoryOptions, setCategoryOptions] = useState<{ value: string; label: string }[]>([]);
  const [departmentOptions, setDepartmentOptions] = useState<{ value: string; label: string }[]>([]);
  const [officerOptions, setOfficerOptions] = useState<{ value: string; label: string }[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!backendConfigured) return;
    Promise.all([
      adminService.listCategories(),
      adminService.listDepartments(),
      adminService.listOfficers().catch(() => []),
    ])
      .then(([cats, depts, offs]) => {
        setCategoryOptions(cats.map((c) => ({ value: String(c.id), label: c.name })));
        setDepartmentOptions(depts.map((d) => ({ value: String(d.id), label: d.name })));
        setOfficerOptions(offs.map((o) => ({ value: String(o.id), label: o.full_name })));
      })
      .catch(() => {
        // Optional metadata filters
      });
  }, [backendConfigured]);

  const loadComplaints = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'System complaint governance directory requires an active FastAPI backend (GET /api/v1/admin/complaints).',
        isBackendUnavailable: true,
      });
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.listAllComplaints({
        skip: (page - 1) * limit,
        limit,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        is_escalated: escalatedFilter === 'all' ? undefined : escalatedFilter === 'true',
        category_id: categoryFilter || undefined,
        department_id: departmentFilter || undefined,
        assigned_officer_id: officerFilter || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      if (seq !== requestSeqRef.current) return;
      setComplaints(res.items);
      setTotal(res.total);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err as ApiError);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [
    backendConfigured,
    categoryFilter,
    debouncedSearch,
    departmentFilter,
    endDate,
    escalatedFilter,
    officerFilter,
    page,
    priorityFilter,
    startDate,
    statusFilter,
  ]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  const columns: DataTableColumn<Complaint>[] = [
    {
      key: 'tracking_id',
      header: 'Tracking ID',
      className: 'whitespace-nowrap',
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
        <div className="max-w-[155px] space-y-1 xl:max-w-[175px]">
          <p className="truncate font-semibold text-civic-text">{row.title}</p>
          <p className="truncate text-xs text-civic-muted">
            {row.category?.name ?? `#${row.category_id}`} &bull; {row.department?.code ?? row.department?.name ?? 'Pending Dept'}
          </p>
          <div className="flex flex-wrap gap-1">
            {!row.assigned_officer_id && (
              <span className="rounded border border-civic-copper/35 bg-civic-copper/10 px-1.5 py-0.5 text-[10px] font-semibold text-civic-copper-light">
                Assignment Queue
              </span>
            )}
            {(row.ai_text_analysis?.above_threshold === false || !row.department_id) && (
              <span className="rounded border border-[#B42334]/35 bg-[#FEECEE] px-1.5 py-0.5 text-[10px] font-semibold text-[#991B2B]">
                AI Review Flag
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'incident_date',
      header: 'Incident',
      className: 'whitespace-nowrap',
      render: (row) => (
        <span className="font-mono text-xs text-civic-muted">{row.incident_date ?? 'N/A'}</span>
      ),
    },
    {
      key: 'officer',
      header: 'Officer',
      render: (row) => (
        <span className="block max-w-[92px] truncate text-xs text-civic-muted">
          {row.assigned_officer?.full_name ?? 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => (
        <StatusBadge
          priority={row.final_priority}
          label={row.final_priority ? PRIORITY_LABELS[row.final_priority] : undefined}
        />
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
      className: 'whitespace-nowrap',
      render: (row) => (
        <span className="text-xs text-civic-muted">{formatDisplayDate(row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'whitespace-nowrap text-right',
      render: (row) => (
        <Link
          to={`/admin/complaints/${row.id}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-xs font-semibold text-civic-sage hover:text-civic-text"
        >
          <Eye className="h-3.5 w-3.5" />
          Audit
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Complaint Management"
        description="Cross-department complaint oversight, SLA monitoring, officer routing, and full audit logs."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Complaints' },
        ]}
      />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <InputField
            id="admin-search"
            label="Search (Server: Tracking ID / Title)"
            placeholder="Title or SCMS tracking ID..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            rightSlot={<Search className="h-4 w-4 text-civic-muted" />}
          />
          <SelectField
            id="admin-status"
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
            id="admin-priority"
            label="Priority"
            placeholder="All priorities"
            options={PRIORITY_OPTIONS}
            value={priorityFilter}
            onChange={(e) => {
              setPage(1);
              setPriorityFilter(e.target.value as ComplaintPriority | '');
            }}
          />
          <SelectField
            id="admin-cat"
            label="Category"
            placeholder="All categories"
            options={categoryOptions}
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
          />
          <SelectField
            id="admin-dept"
            label="Department"
            placeholder="All departments"
            options={departmentOptions}
            value={departmentFilter}
            onChange={(e) => {
              setPage(1);
              setDepartmentFilter(e.target.value);
            }}
          />
          <SelectField
            id="admin-officer"
            label="Assigned Officer"
            placeholder="All officers"
            options={officerOptions}
            value={officerFilter}
            onChange={(e) => {
              setPage(1);
              setOfficerFilter(e.target.value);
            }}
          />
          <SelectField
            id="admin-escalated"
            label="Escalation"
            options={[
              { value: 'all', label: 'All cases' },
              { value: 'true', label: 'Escalated only' },
              { value: 'false', label: 'Non-escalated' },
            ]}
            value={escalatedFilter}
            onChange={(e) => {
              setPage(1);
              setEscalatedFilter(e.target.value as 'all' | 'true' | 'false');
            }}
          />
          <InputField
            id="admin-start-date"
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => {
              setPage(1);
              setStartDate(e.target.value);
            }}
          />
          <InputField
            id="admin-end-date"
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => {
              setPage(1);
              setEndDate(e.target.value);
            }}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-civic-muted">
            Showing <strong className="text-civic-text">{complaints.length}</strong> of{' '}
            <strong className="text-civic-text">{total}</strong> matching complaints
          </span>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => {
              setSearch('');
              setDebouncedSearch('');
              setStatusFilter('');
              setPriorityFilter('');
              setEscalatedFilter('all');
              setCategoryFilter('');
              setDepartmentFilter('');
              setOfficerFilter('');
              setStartDate('');
              setEndDate('');
              setPage(1);
            }}
          >
            Reset All Filters
          </Button>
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
            compact
            columns={columns}
            data={complaints}
            rowKey={(row) => String(row.id)}
            onRowClick={(row) => navigate(`/admin/complaints/${row.id}`)}
            emptyState={
              <EmptyState
                title="No Matching Complaints"
                description="No complaints matched the active filter criteria."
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
