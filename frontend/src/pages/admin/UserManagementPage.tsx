import { Edit3, Plus, RotateCcw, Search, Users } from 'lucide-react';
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
  Pagination,
  SelectField,
  StatusBadge,
} from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService } from '@/services/api';
import type { ApiError, AuthUser, Department, UserRole } from '@/types';
import { formatDisplayDate } from '@/utils';

export function UserManagementPage() {
  const { user: currentUser, backendConfigured } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 15;

  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('citizen');
  const [departmentId, setDepartmentId] = useState('');
  const [saving, setSaving] = useState(false);

  const [editUser, setEditUser] = useState<AuthUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('citizen');
  const [editDeptId, setEditDeptId] = useState('');

  const loadUsers = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'User directory requires an active FastAPI backend (GET /api/v1/admin/users).',
        isBackendUnavailable: true,
      });
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const [res, deptList] = await Promise.all([
        adminService.listUsers({
          skip: (page - 1) * limit,
          limit,
          role: roleFilter || undefined,
          search: debouncedSearch || undefined,
          is_active: activeFilter === 'all' ? undefined : activeFilter === 'active',
        }),
        adminService.listDepartments({ is_active: true }).catch(() => []),
      ]);
      if (seq !== requestSeqRef.current) return;
      setUsers(res.items);
      setTotal(res.total);
      setDepartments(deptList);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err as ApiError);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeFilter, backendConfigured, debouncedSearch, page, roleFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || password.length < 8) return;
    setSaving(true);
    setActionError(null);
    try {
      await adminService.createUser({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
        department_id: role === 'officer' && departmentId ? Number(departmentId) : undefined,
      });
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setDepartmentId('');
      setPage(1);
      void loadUsers();
    } catch (err) {
      setActionError((err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (row: AuthUser) => {
    setActionError(null);
    setEditUser(row);
    setEditName(row.full_name);
    setEditPhone(row.phone ?? '');
    setEditAddress(row.address ?? '');
    setEditRole(row.role);
    setEditDeptId(row.department_id ? String(row.department_id) : '');
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editUser || !editName.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      const updated = await adminService.updateUser(editUser.id, {
        full_name: editName.trim(),
        phone: editPhone.trim() || null,
        address: editAddress.trim() || null,
        role: editRole,
        department_id: editRole === 'officer' && editDeptId ? Number(editDeptId) : null,
      });
      setUsers((prev) => prev.map((u) => (String(u.id) === String(updated.id) ? updated : u)));
      setEditUser(null);
    } catch (err) {
      setActionError((err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (row: AuthUser) => {
    setActionError(null);
    try {
      const updated = await adminService.toggleUserStatus(row.id, !row.is_active);
      setUsers((prev) => prev.map((u) => (String(u.id) === String(updated.id) ? updated : u)));
    } catch (err) {
      setActionError((err as ApiError).message);
    }
  };

  const columns: DataTableColumn<AuthUser>[] = [
    {
      key: 'name',
      header: 'User',
      render: (row) => (
        <div>
          <p className="font-semibold text-civic-text">{row.full_name}</p>
          <p className="text-xs text-civic-muted">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => <StatusBadge role={row.role} />,
    },
    {
      key: 'status',
      header: 'Account Status',
      render: (row) => (
        <StatusBadge
          label={row.is_active ? 'Active' : 'Deactivated'}
          tone={row.is_active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      render: (row) => (
        <span className="text-xs text-civic-muted">{formatDisplayDate(row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => {
        const isSelf = Boolean(currentUser && String(currentUser.id) === String(row.id));
        return (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(row)}
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
            >
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isSelf && row.is_active}
              title={isSelf ? 'Cannot deactivate your own active admin session' : undefined}
              onClick={() => void handleToggleStatus(row)}
            >
              {row.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="User Management"
        description="Manage Citizen, Officer, and Admin accounts with server-side search, filtering, and PATCH updates."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Users' },
        ]}
        actions={
          <Button
            variant="copper"
            disabled={!backendConfigured}
            onClick={() => {
              setActionError(null);
              setCreateOpen(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Provision User
          </Button>
        }
      />

      {actionError && (
        <div className="mb-4 rounded-xl border border-[#B42334]/35 bg-[#FEECEE] p-3 text-xs text-[#991B2B]">
          {actionError}
        </div>
      )}

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <InputField
            id="user-search"
            label="Search Users (Server: Name / Email)"
            placeholder="Name or email..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            rightSlot={<Search className="h-4 w-4 text-civic-muted" />}
          />
          <SelectField
            id="user-role-filter"
            label="Role Filter"
            placeholder="All roles"
            options={[
              { value: 'citizen', label: 'Citizen' },
              { value: 'officer', label: 'Officer' },
              { value: 'admin', label: 'Admin' },
            ]}
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value as UserRole | '');
            }}
          />
          <SelectField
            id="user-active-filter"
            label="Account Status"
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'active', label: 'Active only' },
              { value: 'inactive', label: 'Deactivated only' },
            ]}
            value={activeFilter}
            onChange={(e) => {
              setPage(1);
              setActiveFilter(e.target.value as 'all' | 'active' | 'inactive');
            }}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-civic-muted">
            Showing <strong className="text-civic-text">{users.length}</strong> of{' '}
            <strong className="text-civic-text">{total}</strong> user accounts
          </span>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => {
              setSearch('');
              setDebouncedSearch('');
              setRoleFilter('');
              setActiveFilter('all');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {loading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadUsers}
        />
      ) : (
        <div className="space-y-4">
          <DataTable
            columns={columns}
            data={users}
            rowKey={(row) => String(row.id)}
            emptyState={
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No Users Found"
                description="No user records matched the selected filter criteria."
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

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision System User"
        description="Creates Citizen, Officer (requires department), or Admin via POST /api/v1/admin/users."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <InputField
            id="new-user-name"
            label="Full Name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <InputField
            id="new-user-email"
            label="Email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <InputField
            id="new-user-pass"
            label="Password (Min. 8 chars)"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <SelectField
            id="new-user-role"
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            options={[
              { value: 'citizen', label: 'Citizen' },
              { value: 'officer', label: 'Officer' },
              { value: 'admin', label: 'Admin' },
            ]}
          />
          {role === 'officer' && (
            <SelectField
              id="new-user-dept"
              label="Assigned Department"
              required
              placeholder="Select department..."
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              options={departments.map((d) => ({
                value: String(d.id),
                label: `${d.name} (${d.code})`,
              }))}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Create User
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={`Edit User — ${editUser?.email ?? ''}`}
        description="Updates profile, role, or department via PATCH /api/v1/admin/users/{id}."
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <InputField
            id="edit-user-name"
            label="Full Name"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              id="edit-user-phone"
              label="Phone"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
            />
            <SelectField
              id="edit-user-role"
              label="Role"
              disabled={Boolean(currentUser && editUser && String(currentUser.id) === String(editUser.id))}
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as UserRole)}
              options={[
                { value: 'citizen', label: 'Citizen' },
                { value: 'officer', label: 'Officer' },
                { value: 'admin', label: 'Admin' },
              ]}
            />
          </div>
          {editRole === 'officer' && (
            <SelectField
              id="edit-user-dept"
              label="Assigned Department"
              required
              placeholder="Select department..."
              value={editDeptId}
              onChange={(e) => setEditDeptId(e.target.value)}
              options={departments.map((d) => ({
                value: String(d.id),
                label: `${d.name} (${d.code})`,
              }))}
            />
          )}
          <InputField
            id="edit-user-address"
            label="Address"
            value={editAddress}
            onChange={(e) => setEditAddress(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditUser(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
