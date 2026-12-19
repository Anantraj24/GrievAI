import React, { useState, useEffect, useId } from 'react';
import { Sliders, Plus } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { Department } from '../../types';
import { Modal } from '../../components/common/Modal';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AdminDepartments: React.FC = () => {
  useDocumentTitle('Institutional Departments', 'Configure department nodes and SLA targets.');
  const toast = useToast();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);
  const [targetHours, setTargetHours] = useState<number>(24);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptDesc, setNewDeptDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const hoursInputId = useId();
  const createNameId = useId();
  const createDescId = useId();

  useEffect(() => {
    let cancelled = false;
    AdminService.getDepartmentsAsync()
      .then((list) => {
        if (!cancelled) setDepartments(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openEditModal = (dept: Department) => {
    setSelectedDept(dept);
    setTargetHours(dept.targetResolutionHours);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDept) return;

    const updated = AdminService.updateDepartment(selectedDept.id, {
      targetResolutionHours: Number(targetHours),
    });

    if (updated) {
      setDepartments((prev) => prev.map((d) => (d.id === selectedDept.id ? updated : d)));
      toast.success(`Updated ${updated.name} SLA target to ${updated.targetResolutionHours} hours.`);
    }
    setIsModalOpen(false);
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    setCreating(true);
    try {
      const created = await AdminService.createDepartmentAsync({
        name: newDeptName.trim(),
        description: newDeptDesc.trim() || undefined,
      });
      if (created) {
        setDepartments((prev) => [created, ...prev]);
        toast.success(`Department "${created.name}" created.`);
        setIsCreateOpen(false);
        setNewDeptName('');
        setNewDeptDesc('');
      } else {
        toast.error('Could not create department. Check whether that name already exists.');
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
            <h1>Institutional Departments</h1>
            <p className="text-sm text-muted mt-1">
              Manage resolution units, caseload visibility, and baseline turnaround targets.
            </p>
          </div>
          <Button tone="admin" size="sm" onClick={() => setIsCreateOpen(true)}>
            <Plus className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
            Add department
          </Button>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {departments.map((dept) => (
              <div
                key={dept.id}
                className="bg-surface border border-line rounded-panel p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs text-admin font-semibold">{dept.code}</span>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-tag bg-status-success-bg text-status-success border border-status-success-border tabular-nums">
                      {dept.slaComplianceRate}% SLA
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-ink">{dept.name}</h2>
                  <p className="text-xs text-muted mt-1">
                    Lead: {dept.headName || dept.headAuthorityName || 'Department Head'}
                  </p>
                  <p className="text-xs text-muted font-mono">
                    {dept.headEmail || dept.email || 'dept@institution.edu'}
                  </p>
                </div>

                <dl className="bg-canvas p-3.5 rounded-control border border-line grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-muted">Active caseload</dt>
                    <dd className="font-semibold text-ink mt-0.5 tabular-nums">
                      {dept.activeCaseload} cases
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">SLA target</dt>
                    <dd className="font-semibold text-admin font-mono mt-0.5 tabular-nums">
                      {dept.targetResolutionHours}h
                    </dd>
                  </div>
                </dl>

                <Button variant="secondary" size="sm" onClick={() => openEditModal(dept)}>
                  <Sliders className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
                  Configure SLA target
                </Button>
              </div>
            ))}
          </div>
        )}

        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={`Configure SLA: ${selectedDept?.name || ''}`}
          maxWidth="sm"
        >
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <FormField
              id={hoursInputId}
              label="Target resolution duration (hours)"
              hint="Standard institutional SLA is 24 hours."
            >
              <input
                id={hoursInputId}
                type="number"
                min={1}
                max={168}
                value={targetHours}
                onChange={(e) => setTargetHours(Number(e.target.value))}
                className={`${inputBaseClass} font-mono tabular-nums`}
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" tone="admin" size="sm">
                Save changes
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          title="Create department"
          maxWidth="sm"
        >
          <form onSubmit={handleCreateDept} className="flex flex-col gap-4">
            <FormField id={createNameId} label="Department name" required>
              <input
                id={createNameId}
                type="text"
                required
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                placeholder="e.g. Student Wellness & Counseling"
                className={inputBaseClass}
              />
            </FormField>
            <FormField id={createDescId} label="Description">
              <textarea
                id={createDescId}
                rows={3}
                value={newDeptDesc}
                onChange={(e) => setNewDeptDesc(e.target.value)}
                placeholder="Scope of cases routed to this department..."
                className={`${inputBaseClass} resize-y`}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="secondary" size="sm" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" tone="admin" size="sm" loading={creating}>
                Create department
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminLayout>
  );
};

export default AdminDepartments;
