import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { NotificationService } from '../../services/notificationService';
import { SystemNotification } from '../../types';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const StudentNotifications: React.FC = () => {
  useDocumentTitle('Notifications', 'Status updates and notices on your filed grievances.');
  const { user } = useAuth();
  const toast = useToast();
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    let cancelled = false;
    NotificationService.getAllAsync()
      .then((items) => {
        if (!cancelled) setNotifications(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleMarkAllRead = async () => {
    await NotificationService.markAllAsReadAsync('student', user?.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.success('All notifications marked as read.');
  };

  const handleClearAll = () => {
    NotificationService.clearAll('student', user?.id);
    setNotifications([]);
    toast.info('Cleared notification inbox.');
  };

  const handleReadSingle = async (id: string) => {
    await NotificationService.markAsReadAsync(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const filtered = filter === 'all' ? notifications : notifications.filter((n) => !n.read);

  return (
    <Layout userRoleLabel="Student Portal">
      <div className="flex flex-col gap-6 max-w-4xl mx-auto w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Notification Center</h1>
            <p className="text-sm text-muted mt-1">
              Status changes, clarification requests, and resolution notices for your cases.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleMarkAllRead}
              disabled={notifications.every((n) => n.read)}
            >
              Mark all as read
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearAll}
              disabled={notifications.length === 0}
            >
              Clear inbox
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 border-b border-line">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${filter === 'all'
              ? 'border-student text-student'
              : 'border-transparent text-muted hover:text-ink'
              }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${filter === 'unread'
              ? 'border-student text-student'
              : 'border-transparent text-muted hover:text-ink'
              }`}
          >
            Unread ({notifications.filter((n) => !n.read).length})
          </button>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="notifications_off"
            title="Notification inbox clear"
            description="Updates regarding your submitted grievances will appear here."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {filtered.map((n) => {
              const Icon =
                n.type === 'success'
                  ? CheckCircle2
                  : n.type === 'alert' || n.type === 'warning'
                    ? AlertTriangle
                    : Info;
              const iconTone =
                n.type === 'success'
                  ? 'text-status-success bg-status-success-bg border-status-success-border'
                  : n.type === 'alert'
                    ? 'text-status-danger bg-status-danger-bg border-status-danger-border'
                    : n.type === 'warning'
                      ? 'text-status-warning bg-status-warning-bg border-status-warning-border'
                      : 'text-student bg-student-tint border-[#BFD3F8]';

              return (
                <div
                  key={n.id}
                  className={`p-4 rounded-panel border transition-colors flex items-start gap-4 ${!n.read
                    ? 'bg-surface border-student/40 border-l-4 border-l-student'
                    : 'bg-surface border-line opacity-85'
                    }`}
                >
                  <div
                    className={`w-9 h-9 rounded-control border flex items-center justify-center shrink-0 mt-0.5 ${iconTone}`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                      <h2 className="text-sm font-semibold text-ink">{n.title}</h2>
                      <time className="text-xs text-muted tabular-nums">
                        {new Date(n.createdAt).toLocaleString()}
                      </time>
                    </div>
                    <p className="text-sm text-ink/85 leading-relaxed">{n.message}</p>

                    <div className="flex items-center gap-4 mt-2.5 flex-wrap">
                      {n.link && (
                        <Link
                          to={n.link}
                          onClick={() => handleReadSingle(n.id)}
                          className="inline-flex items-center text-xs text-student font-medium hover:underline"
                        >
                          Open case record
                        </Link>
                      )}
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => handleReadSingle(n.id)}
                          className="text-xs text-muted hover:text-ink transition-colors"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default StudentNotifications;
