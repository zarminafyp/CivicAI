import { Building2, Plus } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Button,
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorState,
  InputField,
  LoadingSkeleton,
  Modal,
  StatusBadge,
  TextareaField,
} from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService } from '@/services/api';
import type { ApiError, Department } from '@/types';

export function DepartmentManagementPage() {
  const { backendConfigured } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [editDept, setEditDept] = useState<Department | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const loadDepartments = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Department management requires an active FastAPI backend (GET /api/v1/admin/departments).',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const list = await adminService.listDepartments();
      setDepartments(list);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    setSaving(true);
    try {
      const created = await adminService.createDepartment({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        description: description.trim() || null,
      });
      setDepartments((prev) => [...prev, created]);
      setModalOpen(false);
      setName('');
      setCode('');
      setDescription('');
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editDept || !editName.trim() || !editCode.trim()) return;
    setSaving(true);
    try {
      const updated = await adminService.updateDepartment(editDept.id, {
        name: editName.trim(),
        code: editCode.trim().toUpperCase(),
        description: editDescription.trim() || null,
      });
      setDepartments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setEditDept(null);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (dept: Department) => {
    try {
      const updated = await adminService.toggleDepartmentStatus(dept.id, !dept.is_active);
      setDepartments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    } catch (err) {
      setError(err as ApiError);
    }
  };

  const columns: DataTableColumn<Department>[] = [
    {
      key: 'code',
      header: 'Code',
      render: (row) => (
        <span className="font-mono text-xs font-bold text-civic-copper-light">{row.code}</span>
      ),
    },
    {
      key: 'name',
      header: 'Department Name',
      render: (row) => (
        <div>
          <p className="font-semibold text-civic-text">{row.name}</p>
          {row.description && (
            <p className="max-w-sm truncate text-xs text-civic-muted">{row.description}</p>
          )}
        </div>
      ),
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
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditDept(row);
              setEditName(row.name);
              setEditCode(row.code);
              setEditDescription(row.description ?? '');
            }}
          >
            Edit
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleToggle(row)}>
            {row.is_active ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Department Management"
        description="Configure municipal service departments mapped to complaint categories."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Departments' },
        ]}
        actions={
          <Button
            variant="copper"
            disabled={!backendConfigured}
            onClick={() => setModalOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Department
          </Button>
        }
      />

      {loading ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadDepartments}
        />
      ) : (
        <DataTable
          columns={columns}
          data={departments}
          rowKey={(row) => String(row.id)}
          emptyState={
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No Departments Found"
              description="Departments populate from /api/v1/admin/departments."
            />
          }
        />
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Department"
        description="Register a municipal department via POST /api/v1/admin/departments."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <InputField
            id="dept-name"
            label="Department Name"
            required
            placeholder="e.g. Sewerage & Sanitation Department"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <InputField
            id="dept-code"
            label="Department Code"
            required
            placeholder="e.g. SAN"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <TextareaField
            id="dept-desc"
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Create Department
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(editDept)}
        onClose={() => setEditDept(null)}
        title={`Edit Department — ${editDept?.code ?? ''}`}
        description="Updates department via PATCH /api/v1/admin/departments/{id}."
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <InputField
            id="edit-dept-name"
            label="Department Name"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <InputField
            id="edit-dept-code"
            label="Department Code"
            required
            value={editCode}
            onChange={(e) => setEditCode(e.target.value)}
          />
          <TextareaField
            id="edit-dept-desc"
            label="Description"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditDept(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Save Department
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
