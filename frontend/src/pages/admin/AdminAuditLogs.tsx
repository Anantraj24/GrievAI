import React, { useState, useEffect, useId } from 'react';
import { Download, Search } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { AuditService } from '../../services/auditService';
import { AuditLogEntry } from '../../types';
import { storage } from '../../services/storage';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AdminAuditLogs: React.FC = () => {
  useDocumentTitle('Institutional Audit Trail', 'Immutable log of status updates, escalations, and admin edits.');
  const toast = useToast();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    AuditService.getAuditLogsAsync({
      page: 1,
      pageSize: 100,
      actorRole: roleFilter,
      search: searchQuery,
    })
      .then((page) => {
        if (!cancelled) {
          setLogs(page.items);
          setErrorMsg(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('Unable to load server audit logs.');
          setLogs([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roleFilter, searchQuery, refreshTick]);

  const sanitizeCsvCell = (val: string) => {
    const escaped = val.replace(/"/g, '""');
    const safe = /^[=+\-@\t\r]/.test(escaped) ? `'${escaped}` : escaped;
    return `"${safe}"`;
  };

  const handleExportCSV = () => {
    const header = 'ID,Timestamp,Actor,Role,Action,GrievanceID,Details\n';
    const rows = logs
      .map((l) =>
        [
          sanitizeCsvCell(l.id),
          sanitizeCsvCell(l.timestamp),
          sanitizeCsvCell(l.actorName),
          sanitizeCsvCell(l.actorRole),
          sanitizeCsvCell(l.action),
          sanitizeCsvCell(l.grievanceId || ''),
          sanitizeCsvCell(l.details),
        ].join(',')
      )
      .join('\n');

    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `GrievAI_Audit_Trail_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Audit trail exported as CSV.');
  };

  const filtered = logs.filter((l) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      l.actorName.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      (l.grievanceId && l.grievanceId.toLowerCase().includes(q));
    const matchesRole = roleFilter === 'ALL' || l.actorRole === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Institutional Audit Trail</h1>
            <p className="text-sm text-muted mt-1">
              Timestamped event ledger of case status changes, escalations, and configuration updates.
            </p>
          </div>

          <Button variant="secondary" size="sm" onClick={handleExportCSV}>
            <Download className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
            Export CSV
          </Button>
        </div>

        <div className="bg-surface border border-line rounded-panel p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="audit-search" className="sr-only">
              Search audit logs
            </label>
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="audit-search"
              type="text"
              placeholder="Search actions, actors, or case IDs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${inputBaseClass} pl-9`}
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {['ALL', 'student', 'authority', 'admin', 'system'].map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`px-3 py-1.5 rounded-control text-xs font-medium capitalize transition-colors border ${
                  roleFilter === role
                    ? 'bg-admin text-surface border-admin'
                    : 'bg-canvas text-muted hover:text-ink border-line'
                }`}
              >
                {role === 'ALL' ? 'All actors' : role}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : errorMsg ? (
          <EmptyState
            title="Audit trail unavailable"
            description={errorMsg}
            actionText="Retry"
            onAction={() => {
              setLoading(true);
              setRefreshTick((t) => t + 1);
            }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No audit events match your filter"
            description="Adjust the actor filter or search query to inspect other entries."
            actionText="Clear filters"
            onAction={() => {
              setSearchQuery('');
              setRoleFilter('ALL');
            }}
          />
        ) : (
          <div className="bg-surface border border-line rounded-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-line bg-subtle/50 text-xs font-medium text-muted">
                    <th className="py-3 px-5">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Case ID</th>
                    <th className="py-3 px-5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filtered.map((l) => (
                    <tr key={l.id} className="hover:bg-subtle/35 transition-colors">
                      <td className="py-3.5 px-5 font-mono text-xs text-muted whitespace-nowrap tabular-nums">
                        {new Date(l.timestamp).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-ink">{l.actorName}</p>
                        <span className="text-xs text-muted capitalize">{l.actorRole}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono text-xs font-medium text-admin">{l.action}</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-student">
                        {l.grievanceId || <span className="text-muted">—</span>}
                      </td>
                      <td className="py-3.5 px-5 text-ink/90 max-w-sm leading-relaxed">
                        {l.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};

interface SystemSettingsState {
  minConfidence: number;
  enableDuplicateAutoMerge: boolean;
  aiDraftTone: string;
  emergencyAlertRadius: string;
}

const DEFAULT_SYSTEM_SETTINGS: SystemSettingsState = {
  minConfidence: 85,
  enableDuplicateAutoMerge: true,
  aiDraftTone: 'Formal & Empathetic',
  emergencyAlertRadius: 'Building-Wide',
};

export const AdminSettings: React.FC = () => {
  useDocumentTitle('System & AI Engine Configuration', 'Configure classification thresholds and broadcast scope.');
  const toast = useToast();
  const saved = storage.get<SystemSettingsState>('grievai_system_settings', DEFAULT_SYSTEM_SETTINGS);

  const [minConfidence, setMinConfidence] = useState(saved.minConfidence);
  const [enableDuplicateAutoMerge, setEnableDuplicateAutoMerge] = useState(
    saved.enableDuplicateAutoMerge
  );
  const [aiDraftTone, setAiDraftTone] = useState(saved.aiDraftTone);
  const [emergencyAlertRadius, setEmergencyAlertRadius] = useState(saved.emergencyAlertRadius);

  const confidenceId = useId();
  const toneId = useId();
  const radiusId = useId();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    storage.set<SystemSettingsState>('grievai_system_settings', {
      minConfidence,
      enableDuplicateAutoMerge,
      aiDraftTone,
      emergencyAlertRadius,
    });
    toast.success('System thresholds saved.');
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 max-w-3xl mx-auto w-full">
        <div>
          <h1>System & AI Engine Configuration</h1>
          <p className="text-sm text-muted mt-1">
            Configure triage confidence floors, default draft tone, and advisory scope.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor={confidenceId}
              className="text-sm font-medium text-ink flex justify-between"
            >
              <span>Triage classification confidence floor</span>
              <span className="font-mono font-semibold text-admin tabular-nums">
                {minConfidence}%
              </span>
            </label>
            <input
              id={confidenceId}
              type="range"
              min={60}
              max={99}
              value={minConfidence}
              onChange={(e) => setMinConfidence(Number(e.target.value))}
              className="accent-admin cursor-pointer"
            />
            <p className="text-xs text-muted">
              Cases with lower classification confidence are flagged for manual review.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-line">
            <FormField id={toneId} label="Default response tone">
              <select
                id={toneId}
                value={aiDraftTone}
                onChange={(e) => setAiDraftTone(e.target.value)}
                className={selectBaseClass}
              >
                <option value="Formal & Empathetic">Formal & Empathetic</option>
                <option value="Direct & Operational">Direct & Operational</option>
                <option value="Executive Ombudsman">Executive Ombudsman</option>
              </select>
            </FormField>

            <FormField id={radiusId} label="Emergency broadcast scope">
              <select
                id={radiusId}
                value={emergencyAlertRadius}
                onChange={(e) => setEmergencyAlertRadius(e.target.value)}
                className={selectBaseClass}
              >
                <option value="Building-Wide">Building-Wide</option>
                <option value="Campus-Wide">Campus-Wide</option>
                <option value="Department Only">Department Only</option>
              </select>
            </FormField>
          </div>

          <div className="pt-3 border-t border-line">
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-control bg-canvas border border-line cursor-pointer text-sm">
              <div>
                <span className="font-medium text-ink block">Automatic duplicate clustering</span>
                <span className="text-xs text-muted">
                  Suggest linking reports exceeding 85% similarity to active master tickets
                </span>
              </div>
              <input
                type="checkbox"
                checked={enableDuplicateAutoMerge}
                onChange={(e) => setEnableDuplicateAutoMerge(e.target.checked)}
                className="mt-1 rounded border-line-strong text-admin focus:ring-admin"
              />
            </label>
          </div>

          <div className="pt-2">
            <Button type="submit" tone="admin">
              Save changes
            </Button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
};
