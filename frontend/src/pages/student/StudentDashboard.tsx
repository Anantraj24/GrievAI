import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Download, Plus, CheckCircle2, AlertTriangle, Info, Clock } from 'lucide-react';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService } from '../../services/grievanceService';
import { NotificationService } from '../../services/notificationService';
import { Grievance, SystemNotification } from '../../types';
import { StatusBadge } from '../../components/common/Badge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { SummaryStrip } from '../../components/ui/Panel';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const StudentDashboard: React.FC = () => {
  useDocumentTitle('Student Dashboard', 'Overview of your submitted grievances and recent updates.');
  const { user } = useAuth();
  const toast = useToast();

  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const [{ items, isLive }, liveNotifs] = await Promise.all([
        GrievanceService.getAllAsync(),
        NotificationService.getAllAsync(),
      ]);
      const studentItems = isLive
        ? items
        : GrievanceService.getByStudent(user?.id, user?.email);
      setGrievances(studentItems);
      setNotifications(liveNotifs.slice(0, 5));
    } catch {
      setLoadError('Could not refresh your cases from the server. Showing locally cached records.');
      setGrievances(GrievanceService.getByStudent(user?.id, user?.email));
      setNotifications(NotificationService.getForUser('student', user?.id).slice(0, 5));
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([GrievanceService.getAllAsync(), NotificationService.getAllAsync()])
      .then(([{ items, isLive }, liveNotifs]) => {
        if (cancelled) return;
        const studentItems = isLive
          ? items
          : GrievanceService.getByStudent(user?.id, user?.email);
        setGrievances(studentItems);
        setNotifications(liveNotifs.slice(0, 5));
        setLoadError('');
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError('Could not refresh your cases from the server. Showing locally cached records.');
        setGrievances(GrievanceService.getByStudent(user?.id, user?.email));
        setNotifications(NotificationService.getForUser('student', user?.id).slice(0, 5));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email]);

  const totalCount = grievances.length;
  const activeCount = grievances.filter(
    (g) => g.status === 'in_progress' || g.status === 'submitted'
  ).length;
  const reviewCount = grievances.filter(
    (g) => g.status === 'under_review' || g.status === 'information_requested'
  ).length;
  const resolvedCount = grievances.filter(
    (g) => g.status === 'resolved' || g.status === 'closed'
  ).length;

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(grievances, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    downloadAnchor.download = `GrievAI_Cases_${user?.studentId || 'student'}.json`;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    URL.revokeObjectURL(url);
    toast.success('Case dossier exported as JSON.');
  };

  const firstName = user?.name?.split(' ')[0] || 'Student';

  return (
    <Layout userRoleLabel="Student Portal">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1>Welcome back, {firstName}</h1>
          <p className="text-sm text-muted mt-1">
            Track open complaints, review department responses, and submit new grievances.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button variant="secondary" size="sm" onClick={handleExport} disabled={grievances.length === 0}>
            <Download className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
            Export records
          </Button>
          <Link
            to="/student/submit"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-control bg-student hover:bg-student-hover text-surface text-xs font-medium transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>File a grievance</span>
          </Link>
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-panel bg-status-warning-bg border border-status-warning-border text-xs text-status-warning flex items-center justify-between gap-3"
        >
          <span>{loadError}</span>
          <Button variant="secondary" size="sm" onClick={loadData}>
            Retry
          </Button>
        </div>
      )}

      {/* Top Asymmetric Band: Summary Strip (8 cols) + Filing Guidance Block (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 flex flex-col justify-between gap-5">
          <SummaryStrip
            items={[
              { label: 'Total filed', value: totalCount, to: '/student/grievances' },
              {
                label: 'Active cases',
                value: activeCount,
                tone: 'info',
                to: '/student/grievances?status=active',
              },
              {
                label: 'Awaiting review',
                value: reviewCount,
                tone: 'warning',
                to: '/student/grievances?status=under_review',
              },
              {
                label: 'Resolved',
                value: resolvedCount,
                tone: 'success',
                to: '/student/grievances?status=resolved',
              },
            ]}
            renderItemWrapper={(item, content) => (
              <Link
                to={item.to || '/student/grievances'}
                className="block h-full hover:bg-subtle/60 transition-colors"
              >
                {content}
              </Link>
            )}
          />

          {/* Recent Grievances Table */}
          <div className="bg-surface border border-line rounded-panel overflow-hidden flex-1 flex flex-col">
            <div className="px-5 py-3.5 border-b border-line bg-subtle/40 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Recent submissions</h2>
              <Link
                to="/student/grievances"
                className="text-xs font-medium text-student hover:underline"
              >
                View all cases
              </Link>
            </div>

            {isLoading ? (
              <div className="p-4">
                <LoadingSkeleton rows={3} />
              </div>
            ) : grievances.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No grievances filed yet"
                  description="Submit a facility, academic, IT, hostel, or finance issue to start tracking its SLA timeline."
                  actionText="File a grievance"
                  onAction={() => {
                    window.location.assign('/student/submit');
                  }}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line bg-canvas text-xs font-medium text-muted">
                      <th className="py-2.5 px-4 sm:px-5">Case ID and subject</th>
                      <th className="hidden sm:table-cell py-2.5 px-4">Department</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="hidden md:table-cell py-2.5 px-5 text-right">Filed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-sm">
                    {grievances.slice(0, 5).map((g) => (
                      <tr key={g.id} className="hover:bg-subtle/40 transition-colors">
                        <td className="py-3 px-4 sm:px-5">
                          <Link
                            to={`/student/grievance/${g.id}`}
                            className="flex flex-col min-w-0 group"
                          >
                            <span className="font-mono text-xs font-medium text-student group-hover:underline">
                              {g.trackingCode || g.id}
                            </span>
                            <span className="font-medium text-ink truncate max-w-[190px] sm:max-w-[260px]">
                              {g.title}
                            </span>
                          </Link>
                        </td>
                        <td className="hidden sm:table-cell py-3 px-4 text-xs text-muted">{g.department}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <StatusBadge status={g.status} />
                        </td>
                        <td className="hidden md:table-cell py-3 px-5 text-right font-mono text-xs text-muted tabular-nums whitespace-nowrap">
                          {g.createdAt.slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: SLA Standards + Recent Updates */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <div className="bg-surface border border-line border-t-4 border-t-student rounded-panel p-5 flex flex-col gap-3">
            <h2 className="text-base font-semibold text-ink">Response windows by priority</h2>
            <p className="text-xs text-muted leading-relaxed">
              Every docket receives an automated priority classification and binding departmental
              resolution window upon intake.
            </p>
            <dl className="grid grid-cols-3 gap-2 pt-2 border-t border-line text-xs">
              <div>
                <dt className="text-muted">Critical</dt>
                <dd className="font-mono font-semibold text-status-danger mt-0.5 tabular-nums">12h</dd>
              </div>
              <div>
                <dt className="text-muted">High</dt>
                <dd className="font-mono font-semibold text-status-warning mt-0.5 tabular-nums">24h</dd>
              </div>
              <div>
                <dt className="text-muted">Standard</dt>
                <dd className="font-mono font-semibold text-ink mt-0.5 tabular-nums">48–72h</dd>
              </div>
            </dl>
          </div>

          <div className="bg-surface border border-line rounded-panel overflow-hidden flex-1 flex flex-col">
            <div className="px-5 py-3.5 border-b border-line bg-subtle/40 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Recent updates</h2>
              <Link
                to="/student/notifications"
                className="text-xs font-medium text-student hover:underline tabular-nums"
              >
                Inbox ({notifications.filter((n) => !n.read).length})
              </Link>
            </div>

            <div className="divide-y divide-line flex-1">
              {notifications.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted">
                  No recent notifications.
                </div>
              ) : (
                notifications.map((n) => {
                  const Icon =
                    n.type === 'success'
                      ? CheckCircle2
                      : n.type === 'alert' || n.type === 'warning'
                        ? AlertTriangle
                        : Info;
                  const iconTone =
                    n.type === 'success'
                      ? 'text-status-success'
                      : n.type === 'alert'
                        ? 'text-status-danger'
                        : n.type === 'warning'
                          ? 'text-status-warning'
                          : 'text-student';
                  return (
                    <Link
                      key={n.id}
                      to={n.link || '/student/notifications'}
                      className={`flex items-start gap-3 p-4 hover:bg-subtle/50 transition-colors ${!n.read ? 'bg-student-tint/25' : ''
                        }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconTone}`} aria-hidden="true" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-ink leading-snug">{n.title}</p>
                        <p className="text-xs text-muted mt-0.5 line-clamp-2">{n.message}</p>
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted mt-1 tabular-nums">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {new Date(n.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default StudentDashboard;
