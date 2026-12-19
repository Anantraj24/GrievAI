import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { CheckCircle2, Copy, Eye, LayoutDashboard, Printer } from 'lucide-react';
import Layout from '../../components/Layout';
import { Grievance } from '../../types';
import { PriorityBadge } from '../../components/common/Badge';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const SubmissionSuccess: React.FC = () => {
  useDocumentTitle('Submission Confirmed', 'Your grievance has been recorded in the registry.');
  const location = useLocation();
  const toast = useToast();

  const grievance: Grievance | undefined = location.state?.grievance;

  const copyTracking = async () => {
    const code = grievance?.trackingCode || 'TRK-2026-0001';
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Copied tracking code ${code} to clipboard.`);
    } catch {
      toast.info(`Tracking code: ${code}`);
    }
  };

  const prioritySlaLabel =
    grievance?.priority === 'CRITICAL'
      ? 'Within 12 hours'
      : grievance?.priority === 'HIGH'
        ? 'Within 24 hours'
        : grievance?.priority === 'LOW'
          ? 'Within 72 hours'
          : 'Within 48 hours';

  return (
    <Layout userRoleLabel="Student Portal">
      <div className="max-w-2xl mx-auto w-full my-4">
        <div className="bg-surface border border-line rounded-panel p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex items-start gap-4 pb-5 border-b border-line">
            <div className="w-11 h-11 rounded-panel bg-status-success-bg border border-status-success-border flex items-center justify-center text-status-success shrink-0">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-status-success">Case recorded</p>
              <h1 className="mt-0.5">Submission Confirmed</h1>
              <p className="text-sm text-muted mt-1 leading-relaxed">
                Your grievance has been logged, assigned a reference code, and queued for the
                responsible department.
              </p>
            </div>
          </div>

          <dl className="bg-canvas border border-line rounded-panel p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-line pb-3 flex-wrap gap-3">
              <div>
                <dt className="text-xs text-muted">Case identifier</dt>
                <dd className="text-lg font-mono font-semibold text-student mt-0.5">
                  {grievance?.id || 'GRV-2026-0001'}
                </dd>
              </div>
              <div className="sm:text-right">
                <dt className="text-xs text-muted">Initial priority</dt>
                <dd className="mt-1">
                  <PriorityBadge priority={grievance?.priority || 'HIGH'} size="md" />
                </dd>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-muted">Assigned department</dt>
                <dd className="font-medium text-ink mt-0.5">
                  {grievance?.department || 'Estate & Campus Facilities'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Target SLA window</dt>
                <dd className="font-medium text-ink mt-0.5">{prioritySlaLabel}</dd>
              </div>
            </div>

            <div className="bg-surface p-3.5 rounded-control border border-line flex items-center justify-between gap-3">
              <div className="min-w-0">
                <dt className="text-xs text-muted">Public tracking code</dt>
                <dd className="font-mono text-sm font-medium text-ink truncate mt-0.5">
                  {grievance?.trackingCode || 'TRK-2026-0001'}
                </dd>
              </div>
              <button
                type="button"
                onClick={copyTracking}
                className="px-3 py-1.5 rounded-control bg-subtle hover:bg-line/70 text-ink text-xs font-medium transition-colors inline-flex items-center gap-1.5 shrink-0"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy</span>
              </button>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link
              to={grievance ? `/student/grievance/${grievance.id}` : '/student/grievances'}
              className="flex-1 py-2.5 px-4 rounded-control bg-student hover:bg-student-hover text-surface text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
              <span>Track Case Live</span>
            </Link>

            <button
              type="button"
              onClick={() => window.print()}
              className="py-2.5 px-4 rounded-control bg-surface hover:bg-subtle text-ink border border-line text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Print receipt</span>
            </button>

            <Link
              to="/student/dashboard"
              className="py-2.5 px-4 rounded-control bg-surface hover:bg-subtle text-muted hover:text-ink border border-line text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"
            >
              <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default SubmissionSuccess;
