import React, { useState, useEffect, useId } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { useAuth } from '../../context/AuthContext';
import { NotificationService } from '../../services/notificationService';
import { SystemNotification } from '../../types';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AuthorityNotifications: React.FC = () => {
  useDocumentTitle('Authority Alerts', 'Escalation alerts, triage notices, and student replies.');
  const { user } = useAuth();
  const toast = useToast();
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [loading, setLoading] = useState(true);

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
    await NotificationService.markAllAsReadAsync('authority', user?.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.success('All authority alerts marked as read.');
  };

  return (
    <AuthorityLayout>
      <div className="flex flex-col gap-6 max-w-4xl mx-auto w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Authority Alert Center</h1>
            <p className="text-sm text-muted mt-1">
              Case routing notices, SLA warnings, and student clarifications.
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={notifications.every((n) => n.read)}
          >
            Mark all read
          </Button>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon="notifications_off"
            title="No pending alerts"
            description="Your authority alert inbox has no unread notices."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-panel border transition-colors flex items-start gap-4 ${!n.read
                  ? 'bg-surface border-authority/40 border-l-4 border-l-authority'
                  : 'bg-surface border-line opacity-85'
                  }`}
              >
                <div className="w-9 h-9 rounded-control bg-authority-tint text-authority border border-[#B5DFDC] flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                    <h2 className="text-sm font-semibold text-ink">{n.title}</h2>
                    <time className="text-xs text-muted tabular-nums">
                      {new Date(n.createdAt).toLocaleString()}
                    </time>
                  </div>
                  <p className="text-sm text-ink/85 leading-relaxed">{n.message}</p>
                  {n.link && (
                    <Link
                      to={n.link}
                      className="inline-flex items-center mt-2 text-xs text-authority font-medium hover:underline"
                    >
                      Open case workspace
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AuthorityLayout>
  );
};

export const AuthoritySettings: React.FC = () => {
  useDocumentTitle('Authority Settings', 'Configure officer duty details and notification preferences.');
  const { user, updateCurrentUser } = useAuth();
  const toast = useToast();

  const nameId = useId();
  const deptId = useId();
  const phoneId = useId();

  const [name, setName] = useState(user?.name || '');
  const [department, setDepartment] = useState(user?.department || 'Estate & Campus Facilities');
  const [phone, setPhone] = useState(user?.phone || '');
  const [autoDraft, setAutoDraft] = useState(true);
  const [slaEscalateNotify, setSlaEscalateNotify] = useState(true);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCurrentUser({
      name: name.trim() || user?.name,
      department: department.trim() || user?.department,
      phone: phone.trim() || undefined,
    });
    toast.success('Authority settings saved for this session.');
  };

  return (
    <AuthorityLayout>
      <div className="flex flex-col gap-6 max-w-3xl mx-auto w-full">
        <div>
          <h1>Authority Settings & Preferences</h1>
          <p className="text-sm text-muted mt-1">
            Update your duty contact details and case triage preferences.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id={nameId} label="Officer name">
              <input
                id={nameId}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <FormField id={deptId} label="Assigned department">
              <input
                id={deptId}
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </div>

          <FormField id={phoneId} label="Direct duty phone">
            <input
              id={phoneId}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 ..."
              className={inputBaseClass}
            />
          </FormField>

          <div className="pt-3 border-t border-line flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-ink">Workflow preferences</h2>
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-control bg-canvas border border-line cursor-pointer text-sm">
              <div>
                <span className="font-medium text-ink block">Pre-generate response drafts</span>
                <span className="text-xs text-muted">
                  Prepare a starting response template when opening a case
                </span>
              </div>
              <input
                type="checkbox"
                checked={autoDraft}
                onChange={(e) => setAutoDraft(e.target.checked)}
                className="mt-1 rounded border-line-strong text-authority focus:ring-authority"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3.5 rounded-control bg-canvas border border-line cursor-pointer text-sm">
              <div>
                <span className="font-medium text-ink block">SLA breach alerts</span>
                <span className="text-xs text-muted">
                  Highlight cases approaching or past their response deadline
                </span>
              </div>
              <input
                type="checkbox"
                checked={slaEscalateNotify}
                onChange={(e) => setSlaEscalateNotify(e.target.checked)}
                className="mt-1 rounded border-line-strong text-authority focus:ring-authority"
              />
            </label>
          </div>

          <div className="pt-2">
            <Button type="submit" tone="authority">
              Save changes
            </Button>
          </div>
        </form>
      </div>
    </AuthorityLayout>
  );
};
