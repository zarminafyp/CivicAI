import { Plus, Tags } from 'lucide-react';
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
  SelectField,
  StatusBadge,
  TextareaField,
} from '@/components/common';
import { PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { adminService } from '@/services/api';
import type { ApiError, ComplaintCategory, Department } from '@/types';

export function CategoryManagementPage() {
  const { backendConfigured } = useAuth();
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [slaHours, setSlaHours] = useState('72');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [editCat, setEditCat] = useState<ComplaintCategory | null>(null);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editDeptId, setEditDeptId] = useState('');
  const [editSlaHours, setEditSlaHours] = useState('72');
  const [editDescription, setEditDescription] = useState('');

  const loadData = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Category management requires an active FastAPI backend (GET /api/v1/admin/categories).',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [cats, depts] = await Promise.all([
        adminService.listCategories(),
        adminService.listDepartments(),
      ]);
      setCategories(cats);
      setDepartments(depts);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !departmentId) return;
    setSaving(true);
    try {
      const created = await adminService.createCategory({
        name: name.trim(),
        slug: slug.trim() || name.trim().toLowerCase().replace(/\s+/g, '-'),
        default_department_id: Number(departmentId),
        default_sla_hours: Number(slaHours) || 72,
        description: description.trim() || null,
      });
      setCategories((prev) => [...prev, created]);
      setModalOpen(false);
      setName('');
      setSlug('');
      setDepartmentId('');
      setDescription('');
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editCat || !editName.trim() || !editDeptId) return;
    setSaving(true);
    try {
      const updated = await adminService.updateCategory(editCat.id, {
        name: editName.trim(),
        slug: editSlug.trim() || undefined,
        default_department_id: Number(editDeptId),
        default_sla_hours: Number(editSlaHours) || 72,
        description: editDescription.trim() || null,
      });
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditCat(null);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (cat: ComplaintCategory) => {
    try {
      const updated = await adminService.toggleCategoryStatus(cat.id, !cat.is_active);
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err) {
      setError(err as ApiError);
    }
  };

  const columns: DataTableColumn<ComplaintCategory>[] = [
    {
      key: 'name',
      header: 'Category',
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
      key: 'slug',
      header: 'Slug',
      render: (row) => <span className="font-mono text-xs text-civic-sage">{row.slug}</span>,
    },
    {
      key: 'dept',
      header: 'Default Department & SLA',
      render: (row) => (
        <span className="text-xs text-civic-muted">
          {row.default_department?.name ?? `Dept #${row.default_department_id}`} &bull;{' '}
          <strong className="font-mono text-civic-copper-light">{row.default_sla_hours}h</strong>
        </span>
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
              setEditCat(row);
              setEditName(row.name);
              setEditSlug(row.slug);
              setEditDeptId(String(row.default_department_id));
              setEditSlaHours(String(row.default_sla_hours));
              setEditDescription(row.description ?? '');
            }}
          >
            Edit
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleToggle(row)}>
            {row.is_active ? 'Disable' : 'Enable'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Category Management"
        description="Configure complaint categories, default routing departments, and default SLA hours."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Categories' },
        ]}
        actions={
          <Button
            variant="copper"
            disabled={!backendConfigured}
            onClick={() => setModalOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Category
          </Button>
        }
      />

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
          data={categories}
          rowKey={(row) => String(row.id)}
          emptyState={
            <EmptyState
              icon={<Tags className="h-5 w-5" />}
              title="No Categories Found"
              description="Categories load from /api/v1/admin/categories."
            />
          }
        />
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Complaint Category"
        description="Creates category with required default_department_id and SLA hours."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <InputField
            id="cat-name"
            label="Category Name"
            required
            placeholder="e.g. Sewerage"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              id="cat-slug"
              label="Slug (Optional)"
              placeholder="sewerage"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
            <InputField
              id="cat-sla"
              label="Default SLA Hours"
              type="number"
              min="1"
              value={slaHours}
              onChange={(e) => setSlaHours(e.target.value)}
            />
          </div>
          <SelectField
            id="cat-dept"
            label="Default Department"
            required
            placeholder="Select department..."
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            options={departments.map((d) => ({
              value: String(d.id),
              label: `${d.name} (${d.code})`,
            }))}
          />
          <TextareaField
            id="cat-desc"
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Create Category
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(editCat)}
        onClose={() => setEditCat(null)}
        title={`Edit Category — ${editCat?.name ?? ''}`}
        description="Updates category, default department, or SLA via PATCH /api/v1/admin/categories/{id}."
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <InputField
            id="edit-cat-name"
            label="Category Name"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              id="edit-cat-slug"
              label="Slug"
              value={editSlug}
              onChange={(e) => setEditSlug(e.target.value)}
            />
            <InputField
              id="edit-cat-sla"
              label="Default SLA Hours"
              type="number"
              min="1"
              value={editSlaHours}
              onChange={(e) => setEditSlaHours(e.target.value)}
            />
          </div>
          <SelectField
            id="edit-cat-dept"
            label="Default Department"
            required
            placeholder="Select department..."
            value={editDeptId}
            onChange={(e) => setEditDeptId(e.target.value)}
            options={departments.map((d) => ({
              value: String(d.id),
              label: `${d.name} (${d.code})`,
            }))}
          />
          <TextareaField
            id="edit-cat-desc"
            label="Description"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditCat(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Save Category
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
