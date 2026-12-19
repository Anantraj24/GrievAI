import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, AlertTriangle } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { GrievanceService } from '../../services/grievanceService';
import { AdminService } from '../../services/adminService';
import { Grievance, Department, InstitutionalIssue } from '../../types';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';
import { SummaryStrip } from '../../components/ui/Panel';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const AdminDashboard: React.FC = () => {
  useDocumentTitle('Executive Command Center', 'Institutional governance, SLA adherence, and cluster oversight.');
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [issues, setIssues] = useState<InstitutionalIssue[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      GrievanceService.getAllAsync(),
      AdminService.getDepartmentsAsync(),
      AdminService.getInstitutionalIssuesAsync(),
    ])
      .then(([{ items }, depts, instIssues]) => {
        if (cancelled) return;
        setGrievances(items);
        setDepartments(depts);
        setIssues(instIssues);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const total = grievances.length;
  const critical = grievances.filter(
    (g) => g.priority === 'CRITICAL' && g.status !== 'resolved' && g.status !== 'closed'
  ).length;
  const resolved = grievances.filter((g) => g.status === 'resolved' || g.status === 'closed').length;
  const inProgress = grievances.filter(
    (g) => g.status === 'in_progress' || g.status === 'under_review'
  ).length;
  const pending = grievances.filter((g) => g.status === 'submitted').length;

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-admin mb-1">Institutional Ombudsman</p>
            <h1>Executive Command Center</h1>
          </div>

          <Link
            to="/admin/analytics"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-control bg-admin hover:bg-admin-hover text-surface text-sm font-medium transition-colors self-start sm:self-auto"
          >
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            <span>Open analytics</span>
          </Link>
        </div>

        {/* Summary Strip */}
        <SummaryStrip
          items={[
            {
              label: 'Total volume',
              value: total,
              note: `${pending} pending initial triage`,
            },
            {
              label: 'Active critical',
              value: critical,
              tone: 'danger',
              note: 'Requires immediate oversight',
            },
            {
              label: 'In remediation',
              value: inProgress,
              tone: 'warning',
              note: 'Under review or in progress',
            },
            {
              label: 'Resolved Cases',
              value: resolved,
              tone: 'success',
              note:
                total > 0
                  ? `${Math.round((resolved / total) * 100)}% completion rate`
                  : 'No cases recorded',
            },
          ]}
        />

        {/* Systemic Cluster Notice */}
        {issues.length > 0 && (
          <div className="bg-surface border border-line border-l-4 border-l-admin rounded-panel p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-control bg-admin-tint text-admin border border-[#FDE68A] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-ink">Active institutional cluster</h2>
                  <span className="text-xs px-2 py-0.5 rounded-tag bg-status-warning-bg text-status-warning border border-status-warning-border font-medium tabular-nums">
                    {issues[0].affectedStudentsCount} students affected
                  </span>
                </div>
                <p className="text-sm text-muted mt-1">{issues[0].title}</p>
              </div>
            </div>

            <Link
              to={`/admin/issues/${issues[0].id}`}
              className="px-4 py-2 rounded-control bg-admin hover:bg-admin-hover text-surface text-xs font-medium transition-colors shrink-0 inline-flex items-center"
            >
              Inspect cluster
            </Link>
          </div>
        )}

        {/* 2-Column Workspace */}
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Live Grievance Stream */}
            <div className="lg:col-span-8 bg-surface border border-line rounded-panel overflow-hidden">
              <div className="px-5 py-3.5 border-b border-line bg-subtle/40 flex justify-between items-center gap-2">
                <h2 className="text-sm font-semibold text-ink">Recent institutional cases</h2>
                <span className="text-xs text-muted tabular-nums">{grievances.length} total</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line bg-canvas text-xs font-medium text-muted">
                      <th className="py-2.5 px-4 sm:px-5">Docket and student</th>
                      <th className="hidden md:table-cell py-2.5 px-4">Department</th>
                      <th className="hidden sm:table-cell py-2.5 px-4">Priority</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 sm:px-5 text-right">Dossier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-sm">
                    {grievances.slice(0, 6).map((g) => (
                      <tr key={g.id} className="hover:bg-subtle/35 transition-colors">
                        <td className="py-3.5 px-4 sm:px-5">
                          <span className="font-mono text-xs font-medium text-admin block">
                            {g.trackingCode || g.id}
                          </span>
                          <span className="font-medium text-ink">{g.studentName}</span>
                        </td>
                        <td className="hidden md:table-cell py-3.5 px-4">
                          <span className="text-ink font-medium block">{g.department}</span>
                          <span className="text-xs text-muted">{g.subcategory}</span>
                        </td>
                        <td className="hidden sm:table-cell py-3.5 px-4 whitespace-nowrap">
                          <PriorityBadge priority={g.priority} />
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusBadge status={g.status} />
                        </td>
                        <td className="py-3.5 px-4 sm:px-5 text-right">
                          <Link
                            to={`/authority/workspace/${g.id}`}
                            className="px-3 py-1.5 rounded-control bg-admin-tint hover:bg-admin text-admin hover:text-surface text-xs font-medium transition-colors inline-flex items-center"
                          >
                            Open
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Department SLA List */}
            <aside className="lg:col-span-4 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">Department SLA targets</h2>
                <Link to="/admin/departments" className="text-xs font-medium text-admin hover:underline">
                  Manage
                </Link>
              </div>

              <div className="flex flex-col gap-3">
                {departments.map((d) => (
                  <div
                    key={d.id}
                    className="p-3.5 rounded-control bg-canvas border border-line flex flex-col gap-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink truncate">{d.name}</span>
                      <span className="font-mono font-medium text-status-success tabular-nums shrink-0">
                        {d.slaComplianceRate}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-muted tabular-nums">
                      <span>{d.activeCaseload} active</span>
                      <span>Target: {d.targetResolutionHours}h</span>
                    </div>
                    <div className="w-full h-1.5 bg-subtle rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${d.slaComplianceRate >= 90 ? 'bg-status-success' : 'bg-admin'
                          }`}
                        style={{ width: `${Math.min(100, d.slaComplianceRate)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminDashboard;
