import { AlertTriangle, ShieldAlert, Zap } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Modal,
  Pagination,
  SelectField,
  StatusBadge,
  TextareaField,
} from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService } from '@/services/api';
import type { ApiError, Complaint, ComplaintPriority } from '@/types';
import { formatDisplayDate } from '@/utils';

export function PriorityEscalationPage() {
  const { backendConfigured } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [overdueComplaints, setOverdueComplaints] = useState<Complaint[]>([]);
  const [allTotal, setAllTotal] = useState(0);
  const [overdueTotal, setOverdueTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [tab, setTab] = useState<'all' | 'overdue'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [escalationBanner, setEscalationBanner] = useState<string | null>(null);

  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [priority, setPriority] = useState<ComplaintPriority>('high');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadComplaints = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Priority override and overdue escalation controls require an active FastAPI backend.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [allRes, overdueRes] = await Promise.all([
        adminService.listAllComplaints({ skip: (page - 1) * limit, limit }),
        adminService.listOverdueComplaints({ skip: (page - 1) * limit, limit }),
      ]);
      setComplaints(allRes.items);
      setAllTotal(allRes.total);
      setOverdueComplaints(overdueRes.items);
      setOverdueTotal(overdueRes.total);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured, page]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  const handleBulkEscalate = async () => {
    if (!backendConfigured) return;
    setSubmitting(true);
    try {
      const res = await adminService.escalateAllOverdue();
      setEscalationBanner(
        `Bulk escalation completed: ${res.escalated_count} escalated, ${res.already_escalated_count} already escalated (${res.eligible_count} eligible).`,
      );
      void loadComplaints();
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOverrideSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint || reason.trim().length < 5) return;
    setSubmitting(true);
    try {
      const updated = await adminService.overridePriority(selectedComplaint.id, {
        priority,
        reason: reason.trim(),
      });
      setComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setOverdueComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setSelectedComplaint(null);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSubmitting(false);
    }
  };

  const columns: DataTableColumn<Complaint>[] = [
    {
      key: 'ref',
      header: 'Tracking ID',
      render: (row) => (
        <Link
          to={`/admin/complaints/${row.id}`}
          className="font-mono text-xs font-bold text-civic-copper-light hover:underline"
        >
          {row.tracking_id}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Complaint',
      render: (row) => (
        <div className="max-w-xs">
          <p className="truncate font-semibold text-civic-text">{row.title}</p>
          <p className="text-xs text-civic-muted">{row.department?.name ?? 'Unassigned'}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <StatusBadge priority={row.final_priority} />,
    },
    {
      key: 'sla',
      header: 'SLA / Escalated',
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.is_overdue && <StatusBadge label="Overdue" tone="danger" />}
          {row.is_escalated ? (
            <StatusBadge label="Escalated" tone="copper" />
          ) : (
            <span className="text-xs text-civic-muted">{formatDisplayDate(row.due_at)}</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Governance Action',
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSelectedComplaint(row);
            setPriority(row.final_priority ?? 'medium');
            setReason('');
          }}
          leftIcon={<ShieldAlert className="h-3.5 w-3.5 text-civic-copper" />}
        >
          Override Priority
        </Button>
      ),
    },
  ];

  const rows = tab === 'overdue' ? overdueComplaints : complaints;

  return (
    <div>
      <PageHeader
        title="Priority & SLA Escalation"
        description="Monitor overdue queues, trigger idempotent bulk escalation, and apply priority overrides with mandatory reasons."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Priority & Escalations' },
        ]}
        actions={
          <Button
            variant="copper"
            isLoading={submitting}
            disabled={!backendConfigured}
            onClick={handleBulkEscalate}
            leftIcon={<Zap className="h-4 w-4" />}
          >
            Escalate Eligible Overdue
          </Button>
        }
      />

      {escalationBanner && (
        <div className="mb-5 rounded-xl border border-civic-accent/40 bg-civic-surface px-4 py-3 text-xs text-civic-sage">
          {escalationBanner}
        </div>
      )}

      <div className="mb-5 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setTab('all');
          }}
          className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-semibold ${
            tab === 'all'
              ? 'border-civic-copper bg-civic-card text-civic-text'
              : 'border-civic-border bg-civic-bg-secondary text-civic-muted'
          }`}
        >
          All Complaints ({allTotal})
        </button>
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setTab('overdue');
          }}
          className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-semibold ${
            tab === 'overdue'
              ? 'border-civic-copper bg-civic-card text-civic-text'
              : 'border-civic-border bg-civic-bg-secondary text-civic-muted'
          }`}
        >
          Overdue Queue ({overdueTotal})
        </button>
      </div>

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
            data={rows}
            rowKey={(row) => String(row.id)}
            emptyState={
              <EmptyState
                icon={<AlertTriangle className="h-5 w-5" />}
                title="No Complaints in Queue"
                description="No complaints matched the selected queue view."
              />
            }
          />
          <Pagination
            currentPage={page}
            totalItems={tab === 'overdue' ? overdueTotal : allTotal}
            pageSize={limit}
            onPageChange={setPage}
          />
        </div>
      )}

      <Modal
        isOpen={Boolean(selectedComplaint)}
        onClose={() => setSelectedComplaint(null)}
        title={`Override Priority — ${selectedComplaint?.tracking_id ?? ''}`}
        description="PATCH /api/v1/admin/complaints/{id}/priority requires a mandatory reason (>= 5 characters)."
      >
        <form onSubmit={handleOverrideSubmit} className="space-y-4">
          <SelectField
            id="modal-priority"
            label="Target Priority Level"
            value={priority}
            onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
              { value: 'critical', label: 'Critical' },
            ]}
          />
          <TextareaField
            id="modal-reason"
            label="Mandatory Override Reason"
            required
            placeholder="Explain safety hazard, SLA risk, or escalation urgency..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSelectedComplaint(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="copper" isLoading={submitting}>
              Save Override
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
