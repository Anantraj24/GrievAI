import React, { useState, useEffect, useId } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService, isBackendGrievanceId } from '../../services/grievanceService';
import { Grievance, PriorityLevel } from '../../types';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const EscalationWorkspace: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  useDocumentTitle(`Escalate Case #${id || ''}`, 'Escalate a grievance to senior institutional leadership.');
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const priorityId = useId();
  const reasonId = useId();

  const [grievance, setGrievance] = useState<Grievance | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [tier, setTier] = useState<1 | 2 | 3>(2);
  const [priorityOverride, setPriorityOverride] = useState<PriorityLevel>('CRITICAL');
  const [reason, setReason] = useState(
    'Requires executive budgetary clearance and multi-department contractor dispatch.'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!id) {
      return;
    }

    GrievanceService.getByIdAsync(id)
      .then((item) => {
        if (cancelled) return;
        const resolved = item || GrievanceService.getById(id) || null;
        setGrievance(resolved);
        if (resolved) {
          setPriorityOverride(resolved.priority === 'CRITICAL' ? 'CRITICAL' : 'HIGH');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grievance || !user || !reason.trim()) return;

    setIsSubmitting(true);
    try {
      if (isBackendGrievanceId(grievance.id)) {
        const ok = await GrievanceService.updateStatusAsync(
          grievance.id,
          'ESCALATED',
          `Tier ${tier} (${priorityOverride}): ${reason.trim()}`
        );
        if (!ok) {
          toast.error(GrievanceService.getLastError() || 'Failed to escalate case on server.');
          setIsSubmitting(false);
          return;
        }
      } else {
        GrievanceService.escalate(grievance.id, user.name, tier, reason.trim(), priorityOverride);
      }
      toast.warning(`Case ${grievance.trackingCode || grievance.id} escalated to Tier ${tier}.`);
      navigate(`/authority/workspace/${grievance.id}`);
    } catch {
      toast.error('Failed to escalate case. Please retry.');
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AuthorityLayout>
        <div className="max-w-2xl mx-auto w-full my-4">
          <LoadingSkeleton rows={4} />
        </div>
      </AuthorityLayout>
    );
  }

  return (
    <AuthorityLayout>
      <div className="max-w-2xl mx-auto w-full my-2 flex flex-col gap-6">
        <div>
          <p className="text-xs font-medium text-status-danger mb-1">Administrative escalation</p>
          <h1>Escalate Case #{id}</h1>
          <p className="text-sm text-muted mt-1">
            Transfer this docket to higher institutional authority when resolution exceeds department
            scope or SLA capacity.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-5"
        >
          <div className="bg-canvas border border-line rounded-control p-4 flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted">Active docket</span>
            <p className="font-semibold text-ink">{grievance?.title}</p>
            <span className="text-xs text-muted">
              {grievance?.department} — Current priority: {grievance?.priority}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-ink">Target escalation tier</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { tier: 1, title: 'Tier 1', desc: 'Senior faculty panel' },
                { tier: 2, title: 'Tier 2 (Recommended)', desc: 'Head of Department / Dean' },
                { tier: 3, title: 'Tier 3 (Executive)', desc: 'Ombudsman & Registrar' },
              ].map((t) => {
                const selected = tier === t.tier;
                return (
                  <button
                    key={t.tier}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTier(t.tier as 1 | 2 | 3)}
                    className={`p-3.5 rounded-control border text-left flex flex-col gap-1 transition-colors ${
                      selected
                        ? 'bg-status-danger-bg border-status-danger-border text-ink'
                        : 'bg-canvas border-line text-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        selected ? 'text-status-danger' : 'text-ink'
                      }`}
                    >
                      {t.title}
                    </span>
                    <span className="text-xs text-muted leading-tight">{t.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <FormField id={priorityId} label="Urgency and priority override">
            <select
              id={priorityId}
              value={priorityOverride}
              onChange={(e) => setPriorityOverride(e.target.value as PriorityLevel)}
              className={selectBaseClass}
            >
              <option value="CRITICAL">CRITICAL (Emergency response required)</option>
              <option value="HIGH">HIGH (Under 24h escalation)</option>
              <option value="MEDIUM">MEDIUM (Administrative review)</option>
            </select>
          </FormField>

          <FormField id={reasonId} label="Escalation rationale" required>
            <textarea
              id={reasonId}
              required
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="State the institutional impediment, safety risk, or policy exception necessitating higher authority intervention..."
              className={`${inputBaseClass} resize-y leading-relaxed`}
            />
          </FormField>

          <div className="flex items-center justify-between pt-3 border-t border-line gap-3">
            <Link
              to={`/authority/workspace/${id}`}
              className="text-sm text-muted hover:text-ink transition-colors"
            >
              Cancel
            </Link>

            <Button
              type="submit"
              variant="danger"
              loading={isSubmitting}
              loadingLabel="Escalating..."
              disabled={!reason.trim() || !grievance}
            >
              <AlertTriangle className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
              Authorize Executive Escalation
            </Button>
          </div>
        </form>
      </div>
    </AuthorityLayout>
  );
};

export default EscalationWorkspace;
