import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ListTodo, BarChart3, Settings, ChevronRight } from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { SummaryStrip } from '../../components/ui/Panel';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const AuthorityDashboard: React.FC = () => {
  useDocumentTitle('Authority Dashboard', 'Operational triage queue and active department cases.');
  const { user } = useAuth();
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    GrievanceService.getAllAsync()
      .then(({ items }) => {
        if (!cancelled) setGrievances(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const urgentQueue = grievances
    .filter((g) => g.status !== 'resolved' && g.status !== 'duplicate_closed' && g.status !== 'closed')
    .sort((a, b) => {
      const rank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      return (rank[a.priority] ?? 4) - (rank[b.priority] ?? 4);
    });

  const pendingCount = grievances.filter(
    (g) => g.status === 'submitted' || g.status === 'under_review'
  ).length;
  const inProgressCount = grievances.filter((g) => g.status === 'in_progress').length;
  const criticalCount = grievances.filter(
    (g) => g.priority === 'CRITICAL' && g.status !== 'resolved' && g.status !== 'closed'
  ).length;
  const resolvedCount = grievances.filter((g) => g.status === 'resolved' || g.status === 'closed').length;
  const breachedCount = grievances.filter(
    (g) => g.slaBreached && g.status !== 'resolved' && g.status !== 'closed'
  ).length;

  return (
    <AuthorityLayout>
      <div className="flex flex-col gap-6 w-full">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-authority mb-1">
              {user?.department || 'Department Review Authority'}
            </p>
            <h1>Operational Case Command</h1>
          </div>

          <Link
            to="/authority/queue"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-control bg-authority hover:bg-authority-hover text-surface text-sm font-medium transition-colors self-start sm:self-auto"
          >
            <ListTodo className="w-4 h-4" aria-hidden="true" />
            <span>Review active queue ({urgentQueue.length})</span>
          </Link>
        </div>

        {/* Summary Strip */}
        <SummaryStrip
          items={[
            {
              label: 'Critical open',
              value: criticalCount,
              tone: 'danger',
              note: '12-hour resolution target',
            },
            {
              label: 'Pending triage',
              value: pendingCount,
              tone: 'warning',
              note: 'Awaiting initial review',
            },
            {
              label: 'In progress',
              value: inProgressCount,
              tone: 'info',
              note: 'Assigned for remediation',
            },
            {
              label: 'Resolved',
              value: resolvedCount,
              tone: 'success',
              note: `${breachedCount} open SLA breaches`,
            },
          ]}
        />

        {/* Main 8/4 Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Priority Queue Table */}
          <div className="lg:col-span-8 bg-surface border border-line rounded-panel overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line bg-subtle/40 flex justify-between items-center gap-3">
              <h2 className="text-sm font-semibold text-ink">Priority triage queue</h2>
              <Link
                to="/authority/queue"
                className="text-xs font-medium text-authority hover:underline"
              >
                Open full queue
              </Link>
            </div>

            {loading ? (
              <div className="p-4">
                <LoadingSkeleton rows={4} />
              </div>
            ) : urgentQueue.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon="task"
                  title="Active queue is clear"
                  description="All assigned grievances in your queue have been resolved or closed."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line bg-canvas text-xs font-medium text-muted">
                      <th className="py-2.5 px-4 sm:px-5">Case ID</th>
                      <th className="hidden md:table-cell py-2.5 px-4">Subject and location</th>
                      <th className="hidden sm:table-cell py-2.5 px-4">Priority</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 sm:px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-sm">
                    {urgentQueue.slice(0, 6).map((g) => (
                      <tr key={g.id} className="hover:bg-subtle/35 transition-colors">
                        <td className="py-3.5 px-4 sm:px-5">
                          <Link
                            to={`/authority/workspace/${g.id}`}
                            className="font-mono text-xs font-medium text-authority hover:underline block"
                          >
                            {g.trackingCode || g.id}
                          </Link>
                          <span className="text-xs text-muted">{g.studentName}</span>
                        </td>
                        <td className="hidden md:table-cell py-3.5 px-4 max-w-xs">
                          <p className="font-medium text-ink truncate">{g.title}</p>
                          <p className="text-xs text-muted truncate">{g.location}</p>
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
                            className="px-3 py-1.5 rounded-control bg-authority-tint hover:bg-authority text-authority hover:text-surface text-xs font-medium transition-colors inline-flex items-center"
                          >
                            Review
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right Sidebar */}
          <aside className="lg:col-span-4 flex flex-col gap-5">
            <div className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">Queue summary</h2>
              <p className="text-sm text-muted leading-relaxed">
                {urgentQueue.length > 0
                  ? `${urgentQueue.length} active case(s) require attention across ${new Set(urgentQueue.map((g) => g.department)).size} department(s).`
                  : 'No unresolved grievances are currently waiting in your queue.'}
              </p>
              <dl className="pt-3 border-t border-line grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-muted">Total loaded</dt>
                  <dd className="text-base font-semibold text-ink tabular-nums mt-0.5">
                    {grievances.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">SLA breached</dt>
                  <dd className="text-base font-semibold text-status-danger tabular-nums mt-0.5">
                    {breachedCount}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-2.5">
              <h2 className="text-sm font-semibold text-ink mb-1">Authority tools</h2>
              <Link
                to="/authority/queue"
                className="p-3 rounded-control bg-canvas hover:bg-subtle border border-line text-sm font-medium text-ink flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <ListTodo className="w-4 h-4 text-authority" aria-hidden="true" />
                  <span>Assigned grievances queue</span>
                </span>
                <ChevronRight className="w-4 h-4 text-muted" aria-hidden="true" />
              </Link>

              <Link
                to="/authority/analytics"
                className="p-3 rounded-control bg-canvas hover:bg-subtle border border-line text-sm font-medium text-ink flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <BarChart3 className="w-4 h-4 text-student" aria-hidden="true" />
                  <span>Department analytics</span>
                </span>
                <ChevronRight className="w-4 h-4 text-muted" aria-hidden="true" />
              </Link>

              <Link
                to="/authority/settings"
                className="p-3 rounded-control bg-canvas hover:bg-subtle border border-line text-sm font-medium text-ink flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4 text-muted" aria-hidden="true" />
                  <span>Authority settings</span>
                </span>
                <ChevronRight className="w-4 h-4 text-muted" aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </AuthorityLayout>
  );
};

export default AuthorityDashboard;
