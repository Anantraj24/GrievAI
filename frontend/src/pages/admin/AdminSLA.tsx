import React, { useState, useEffect, useId } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { SLAPolicy } from '../../types';
import { PriorityBadge } from '../../components/common/Badge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AdminSLA: React.FC = () => {
  useDocumentTitle('SLA Policies & Escalation Matrix', 'Configure resolution windows and breach rules.');
  const toast = useToast();
  const [policies, setPolicies] = useState<SLAPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingPolicy, setEditingPolicy] = useState<SLAPolicy | null>(null);
  const [editResponseHours, setEditResponseHours] = useState<number>(12);
  const [editHours, setEditHours] = useState<number>(24);
  const [saving, setSaving] = useState(false);

  const responseHoursId = useId();
  const hoursId = useId();

  useEffect(() => {
    let cancelled = false;
    AdminService.getSLARulesAsync()
      .then((list) => {
        if (!cancelled) setPolicies(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleAutoEscalate = async (policyId: string) => {
    const target = policies.find((p) => p.id === policyId);
    if (!target) return;
    const priorityKey = target.priorityLevel || target.priority || 'MEDIUM';
    const nextValue = !target.autoEscalateOnBreach;
    const ok = await AdminService.updateSLARuleAsync(
      priorityKey,
      target.resolutionHours,
      target.firstResponseHours,
      nextValue
    );
    if (!ok) {
      toast.error(`Failed to update auto-escalation for ${priorityKey}.`);
      return;
    }
    const updated = policies.map((p) =>
      p.id === policyId ? { ...p, autoEscalateOnBreach: nextValue } : p
    );
    setPolicies(updated);
    toast.info(
      `Auto-escalation ${nextValue ? 'enabled' : 'disabled'} for ${priorityKey}.`
    );
  };

  const openEditHours = (policy: SLAPolicy) => {
    setEditingPolicy(policy);
    setEditResponseHours(policy.firstResponseHours);
    setEditHours(policy.resolutionHours);
  };

  const handleSaveHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPolicy) return;
    if (editResponseHours > editHours) {
      toast.error('First response window cannot exceed resolution window.');
      return;
    }
    const priorityKey = editingPolicy.priorityLevel || editingPolicy.priority || 'MEDIUM';
    setSaving(true);
    try {
      const ok = await AdminService.updateSLARuleAsync(
        priorityKey,
        Number(editHours),
        Number(editResponseHours),
        editingPolicy.autoEscalateOnBreach
      );
      if (!ok) {
        toast.error(`Failed to save SLA policy for ${priorityKey}.`);
        return;
      }
      const updated = policies.map((p) =>
        p.id === editingPolicy.id
          ? {
              ...p,
              firstResponseHours: Number(editResponseHours),
              resolutionHours: Number(editHours),
            }
          : p
      );
      setPolicies(updated);
      toast.success(
        `Updated ${priorityKey} SLA: ${editResponseHours}h response / ${editHours}h resolution.`
      );
      setEditingPolicy(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div>
          <h1>SLA Policies & Escalation Matrix</h1>
          <p className="text-sm text-muted mt-1">
            Configure resolution windows and automatic escalation behavior upon SLA breach.
          </p>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="bg-surface border border-line rounded-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-line bg-subtle/50 text-xs font-medium text-muted">
                    <th className="py-3 px-5">Priority level</th>
                    <th className="py-3 px-4 text-right">Proposed response target</th>
                    <th className="py-3 px-4 text-right">Resolution deadline</th>
                    <th className="py-3 px-4">Auto-escalate on breach</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {policies.map((p) => (
                    <tr key={p.id} className="hover:bg-subtle/35 transition-colors">
                      <td className="py-4 px-5">
                        <PriorityBadge priority={p.priorityLevel || p.priority || 'HIGH'} />
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-medium text-ink tabular-nums">
                        {p.firstResponseHours} hours
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-medium text-admin tabular-nums">
                        {p.resolutionHours} hours
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-tag text-xs font-medium border ${
                            p.autoEscalateOnBreach
                              ? 'bg-status-success-bg text-status-success border-status-success-border'
                              : 'bg-subtle text-muted border-line'
                          }`}
                        >
                          {p.autoEscalateOnBreach ? 'Enabled' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditHours(p)}
                            className="px-3 py-1.5 rounded-control bg-canvas hover:bg-subtle border border-line text-xs font-medium text-ink transition-colors"
                          >
                            Edit hours
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleAutoEscalate(p.id)}
                            className="px-3 py-1.5 rounded-control bg-canvas hover:bg-subtle border border-line text-xs font-medium text-muted hover:text-ink transition-colors"
                          >
                            {p.autoEscalateOnBreach ? 'Disable auto-escalate' : 'Enable auto-escalate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <Modal
          isOpen={Boolean(editingPolicy)}
          onClose={() => setEditingPolicy(null)}
          title={`Edit SLA window: ${editingPolicy?.priorityLevel || editingPolicy?.priority || ''}`}
          maxWidth="sm"
        >
          <form onSubmit={handleSaveHours} className="flex flex-col gap-4">
            <FormField id={responseHoursId} label="First response target (hours)" required>
              <input
                id={responseHoursId}
                type="number"
                min={1}
                max={720}
                required
                value={editResponseHours}
                onChange={(e) => setEditResponseHours(Number(e.target.value))}
                className={`${inputBaseClass} font-mono tabular-nums`}
              />
            </FormField>

            <FormField id={hoursId} label="Resolution target (hours)" required>
              <input
                id={hoursId}
                type="number"
                min={1}
                max={720}
                required
                value={editHours}
                onChange={(e) => setEditHours(Number(e.target.value))}
                className={`${inputBaseClass} font-mono tabular-nums`}
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="secondary" size="sm" onClick={() => setEditingPolicy(null)}>
                Cancel
              </Button>
              <Button type="submit" tone="admin" size="sm" loading={saving}>
                Save policy
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminLayout>
  );
};

export default AdminSLA;
