import { Plus, RotateCcw, Search, UserCheck } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorState,
  InputField,
  LoadingSkeleton,
  Modal,
  SelectField,
  StatusBadge,
} from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService, analyticsService } from '@/services/api';
import type { ApiError, AuthUser, Department, OfficerAnalyticsItem } from '@/types';
import { MAX_ACTIVE_COMPLAINTS_PER_OFFICER } from '@/utils';

export function OfficerManagementPage() {
  const { backendConfigured } = useAuth();
  const [officers, setOfficers] = useState<AuthUser[]>([]);
  const [officerAnalytics, setOfficerAnalytics] = useState<OfficerAnalyticsItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const [editingOfficer, setEditingOfficer] = useState<AuthUser | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newDeptId, setNewDeptId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message: 'Officer management requires an active FastAPI backend (GET /api/v1/admin/officers).',
        isBackendUnavailable: true,
      });
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const [offList, deptList, offStats] = await Promise.all([
        adminService.listOfficers({
          search: debouncedSearch || undefined,
          department_id: departmentFilter || undefined,
          is_active: activeFilter === 'all' ? undefined : activeFilter === 'active',
        }),
        adminService.listDepartments(),
        analyticsService
          .getOfficerAnalytics({ skip: 0, limit: 100 })
          .then((res) => res.items)
          .catch(() => []),
      ]);
      if (seq !== requestSeqRef.current) return;
      setOfficers(offList);
      setDepartments(deptList);
      setOfficerAnalytics(offStats);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err as ApiError);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeFilter, backendConfigured, debouncedSearch, departmentFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveOfficerEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingOfficer || !selectedDeptId || !editFullName.trim()) return;
    setSaving(true);
    try {
      const updated = await adminService.updateOfficer(editingOfficer.id, {
        full_name: editFullName.trim(),
        department_id: Number(selectedDeptId),
        phone: editPhone.trim() || null,
        address: editAddress.trim() || null,
      });
      setOfficers((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setEditingOfficer(null);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateOfficer = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || newPass.length < 8 || !newDeptId) return;
    setSaving(true);
    try {
      const created = await adminService.createOfficer({
        full_name: newName.trim(),
        email: newEmail.trim(),
        password: newPass,
        department_id: Number(newDeptId),
      });
      setOfficers((prev) => [created, ...prev]);
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPass('');
      setNewDeptId('');
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (officer: AuthUser) => {
    try {
      const updated = await adminService.toggleOfficerStatus(officer.id, !officer.is_active);
      setOfficers((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    } catch (err) {
      setError(err as ApiError);
    }
  };

  const deptNameById = (id?: number | string | null) =>
    departments.find((d) => String(d.id) === String(id))?.name ?? 'Unassigned';

  const activeCountForOfficer = (officer: AuthUser): number => {
    if (typeof officer.active_complaints_count === 'number') {
      return officer.active_complaints_count;
    }
    const stat = officerAnalytics.find((item) => String(item.officer_id) === String(officer.id));
    return stat?.currently_assigned_complaints ?? 0;
  };

  const columns: DataTableColumn<AuthUser>[] = [
    {
      key: 'name',
      header: 'Officer',
      render: (row) => (
        <div>
          <p className="font-semibold text-civic-text">{row.full_name}</p>
          <p className="text-xs text-civic-muted">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Assigned Department',
      render: (row) => (
        <div>
          <span className="text-xs font-medium text-civic-sage">
            {row.department?.name ?? row.department_name ?? deptNameById(row.department_id)}
          </span>
          {row.service_region && (
            <p className="text-[11px] text-civic-muted">Region: {row.service_region}</p>
          )}
        </div>
      ),
    },
    {
      key: 'workload',
      header: 'Active Workload',
      render: (row) => {
        const active = activeCountForOfficer(row);
        const cap = row.max_active_complaints ?? MAX_ACTIVE_COMPLAINTS_PER_OFFICER;
        const isFull = active >= cap;
        return (
          <StatusBadge
            label={isFull ? `FULL (${active}/${cap})` : `${active}/${cap} active`}
            tone={isFull ? 'copper' : active >= cap - 3 ? 'neutral' : 'sage'}
          />
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={row.is_active ? 'Active' : 'Inactive'}
          tone={row.is_active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingOfficer(row);
              setEditFullName(row.full_name);
              setEditPhone(row.phone ?? '');
              setEditAddress(row.address ?? '');
              setSelectedDeptId(row.department_id ? String(row.department_id) : '');
            }}
          >
            Edit Officer
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleToggleStatus(row)}
          >
            {row.is_active ? 'Disable' : 'Enable'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Officer Management"
        description="Provision field officers, assign active departments, and toggle operational account availability."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Officers' },
        ]}
        actions={
          <Button
            variant="copper"
            disabled={!backendConfigured}
            onClick={() => setCreateOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Create Officer
          </Button>
        }
      />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <InputField
            id="officer-search"
            label="Search Officers (Name / Email)"
            placeholder="Officer name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            rightSlot={<Search className="h-4 w-4 text-civic-muted" />}
          />
          <SelectField
            id="officer-dept-filter"
            label="Department"
            placeholder="All departments"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            options={departments.map((d) => ({
              value: String(d.id),
              label: `${d.name} (${d.code})`,
            }))}
          />
          <SelectField
            id="officer-status-filter"
            label="Account Status"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as 'all' | 'active' | 'inactive')}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'active', label: 'Active only' },
              { value: 'inactive', label: 'Inactive only' },
            ]}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-civic-muted">
            Showing <strong className="text-civic-text">{officers.length}</strong> officers
          </span>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => {
              setSearch('');
              setDebouncedSearch('');
              setDepartmentFilter('');
              setActiveFilter('all');
            }}
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {loading ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadData}
        />
      ) : (
        <DataTable
          columns={columns}
          data={officers}
          rowKey={(row) => String(row.id)}
          emptyState={
            <EmptyState
              icon={<UserCheck className="h-5 w-5" />}
              title="No Officers Provisioned"
              description="Officers created via /admin/officers appear here."
            />
          }
        />
      )}

      <Modal
        isOpen={Boolean(editingOfficer)}
        onClose={() => setEditingOfficer(null)}
        title={`Edit Officer — ${editingOfficer?.full_name ?? ''}`}
        description="Updates officer details and department via PATCH /api/v1/admin/officers/{id}."
      >
        <form onSubmit={handleSaveOfficerEdit} className="space-y-4">
          <InputField
            id="edit-off-name"
            label="Full Name"
            required
            value={editFullName}
            onChange={(e) => setEditFullName(e.target.value)}
          />
          <SelectField
            id="officer-dept-select"
            label="Department"
            required
            placeholder="Select department..."
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
            options={departments.map((d) => ({
              value: String(d.id),
              label: `${d.name} (${d.code})`,
            }))}
          />
          <InputField
            id="edit-off-phone"
            label="Phone"
            value={editPhone}
            onChange={(e) => setEditPhone(e.target.value)}
          />
          <InputField
            id="edit-off-addr"
            label="Address"
            value={editAddress}
            onChange={(e) => setEditAddress(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditingOfficer(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Save Officer
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision New Officer"
        description="Calls POST /api/v1/admin/officers assigned to an active department."
      >
        <form onSubmit={handleCreateOfficer} className="space-y-4">
          <InputField
            id="off-name"
            label="Full Name"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <InputField
            id="off-email"
            label="Email"
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
          />
          <InputField
            id="off-pass"
            label="Password (Min. 8 chars)"
            type="password"
            required
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
          />
          <SelectField
            id="off-dept"
            label="Department"
            required
            placeholder="Select department..."
            value={newDeptId}
            onChange={(e) => setNewDeptId(e.target.value)}
            options={departments.map((d) => ({
              value: String(d.id),
              label: `${d.name} (${d.code})`,
            }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="copper" isLoading={saving}>
              Create Officer
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
