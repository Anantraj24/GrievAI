import React, { useState, useEffect, useId } from 'react';
import { Plus } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { Category } from '../../types';
import { Modal } from '../../components/common/Modal';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AdminCategories: React.FC = () => {
  useDocumentTitle('Grievance Category Taxonomy', 'Classification categories, sensitivity rules, and subcategories.');
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPriority, setNewPriority] = useState('MEDIUM');
  const [creating, setCreating] = useState(false);

  const nameId = useId();
  const prioId = useId();

  useEffect(() => {
    let cancelled = false;
    AdminService.getCategoriesAsync()
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await AdminService.createCategoryAsync({
        name: newName.trim(),
        default_priority_policy: newPriority,
      });
      if (created) {
        setCategories((prev) => [created, ...prev]);
        toast.success(`Category "${created.name}" created.`);
        setIsModalOpen(false);
        setNewName('');
      } else {
        toast.error('Could not create category. Check whether it already exists.');
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Grievance Category Taxonomy</h1>
            <p className="text-sm text-muted mt-1">
              Classification rules, subcategories, and default department destinations.
            </p>
          </div>
          <Button tone="admin" size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
            Add category
          </Button>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {categories.map((cat) => {
              const level =
                cat.sensitivityLevel ||
                (cat.defaultPriority === 'CRITICAL' || cat.defaultPriority === 'HIGH'
                  ? 'high'
                  : 'medium');
              return (
                <div
                  key={cat.id}
                  className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                    <h2 className="text-base font-semibold text-ink">{cat.name}</h2>
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-tag border capitalize ${
                        level === 'high'
                          ? 'bg-status-danger-bg text-status-danger border-status-danger-border'
                          : level === 'medium'
                            ? 'bg-status-warning-bg text-status-warning border-status-warning-border'
                            : 'bg-status-info-bg text-status-info border-status-info-border'
                      }`}
                    >
                      {level} sensitivity
                    </span>
                  </div>

                  <div className="text-sm">
                    <span className="text-xs text-muted block">Default routed department</span>
                    <p className="font-medium text-admin mt-0.5">
                      {cat.defaultDepartment || cat.departmentName || 'Auto-assigned'}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-xs text-muted">Subcategories</span>
                    <div className="flex flex-wrap gap-1.5">
                      {(cat.subcategories || []).length === 0 ? (
                        <span className="text-xs text-muted">No subcategories defined</span>
                      ) : (
                        cat.subcategories.map((sub) => (
                          <span
                            key={sub}
                            className="px-2.5 py-1 rounded-tag bg-canvas border border-line text-xs text-ink"
                          >
                            {sub}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title="Add grievance category"
          maxWidth="sm"
        >
          <form onSubmit={handleCreate} className="flex flex-col gap-4">
            <FormField id={nameId} label="Category name" required>
              <input
                id={nameId}
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Library & Research Access"
                className={inputBaseClass}
              />
            </FormField>

            <FormField id={prioId} label="Default priority policy">
              <select
                id={prioId}
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
                className={selectBaseClass}
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </FormField>

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" tone="admin" size="sm" loading={creating}>
                Create category
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminLayout>
  );
};

export default AdminCategories;
