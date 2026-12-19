import React, { useState, useEffect, useId } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Send, Megaphone } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { GrievanceService } from '../../services/grievanceService';
import { NotificationService } from '../../services/notificationService';
import { InstitutionalIssue, Grievance } from '../../types';
import { PriorityBadge, StatusBadge } from '../../components/common/Badge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const InstitutionalIssueDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const broadcastInputId = useId();

  const [issue, setIssue] = useState<InstitutionalIssue | null>(null);
  const [linkedGrievances, setLinkedGrievances] = useState<Grievance[]>([]);
  const [loading, setLoading] = useState(true);
  const [broadcastMessage, setBroadcastMessage] = useState(
    'Maintenance personnel are on site inspecting the reported system issue. Service updates will follow upon completion.'
  );
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [isResolving, setIsResolving] = useState(false);

  useDocumentTitle(issue ? `Cluster ${issue.id}` : 'Cluster Detail');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      AdminService.getInstitutionalIssuesAsync(),
      GrievanceService.getAllAsync(),
    ])
      .then(([issues, { items }]) => {
        if (cancelled) return;
        const found = issues.find((i) => i.id === id) || issues[0] || null;
        setIssue(found);
        if (found) {
          const linked = items.filter(
            (g) =>
              (found.linkedGrievanceIds || []).includes(g.id) ||
              (found.linkedGrievanceIds || []).includes(g.trackingCode)
          );
          setLinkedGrievances(linked);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastMessage.trim() || !issue) return;

    setIsBroadcasting(true);
    NotificationService.create({
      targetRole: 'student',
      title: `Campus advisory: ${issue.title}`,
      message: broadcastMessage.trim(),
      type: 'info',
      link: '/student/grievances',
    });
    toast.success(`Advisory posted for ${issue.affectedStudentsCount} affected students.`);
    setIsBroadcasting(false);
  };

  const handleResolveAll = async () => {
    if (!issue) return;
    setIsResolving(true);
    try {
      await Promise.allSettled(
        linkedGrievances.map(async (g) => {
          const ok = await GrievanceService.resolveAsync(
            g.id,
            'Campus Ombudsman',
            `Resolved via cluster ${issue.id}: ${issue.title}`
          );
          if (!ok) {
            GrievanceService.resolve(
              g.id,
              'Campus Ombudsman',
              `Resolved via cluster ${issue.id}: ${issue.title}`,
              issue.category
            );
          }
        })
      );
      AdminService.saveInstitutionalIssue({ ...issue, status: 'Resolved' });
      toast.success(`Cluster ${issue.id} marked resolved.`);
      navigate('/admin/issues');
    } finally {
      setIsResolving(false);
    }
  };

  if (loading || !issue) {
    return (
      <AdminLayout>
        <LoadingSkeleton rows={5} />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 max-w-5xl mx-auto w-full">
        <div className="flex items-center justify-between text-xs text-muted">
          <Link
            to="/admin/issues"
            className="hover:text-ink inline-flex items-center gap-1 font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to all clusters</span>
          </Link>
          <span className="font-mono font-medium text-admin">{issue.id}</span>
        </div>

        <section className="bg-surface border border-line border-l-4 border-l-admin rounded-panel p-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-line pb-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-muted mb-1">
                <span className="font-mono font-medium text-admin">{issue.id}</span>
                <span>{issue.department}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold text-ink">{issue.title}</h1>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <PriorityBadge priority={issue.severity} size="md" />
              <span className="px-2.5 py-1 rounded-tag bg-status-info-bg text-status-info text-xs font-medium border border-status-info-border tabular-nums">
                {issue.affectedStudentsCount} impacted
              </span>
            </div>
          </div>

          <p className="text-sm text-ink/90 leading-relaxed max-w-[68ch]">{issue.description}</p>

          <div className="flex items-center justify-between pt-3 border-t border-line flex-wrap gap-3">
            <span className="text-xs text-muted tabular-nums">
              Detected: {(issue.detectedAt || issue.createdAt || '').slice(0, 10)}
            </span>
            <Button
              tone="admin"
              size="sm"
              loading={isResolving}
              loadingLabel="Resolving linked cases..."
              onClick={handleResolveAll}
            >
              <CheckCircle2 className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
              Resolve all linked cases ({linkedGrievances.length})
            </Button>
          </div>
        </section>

        <form
          onSubmit={handleBroadcast}
          className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-4"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-admin" aria-hidden="true" />
            <h2 className="text-base font-semibold text-ink">
              Student advisory broadcast
            </h2>
          </div>
          <p className="text-sm text-muted">
            Post a status bulletin to students connected with this cluster.
          </p>

          <FormField id={broadcastInputId} label="Advisory message" required>
            <textarea
              id={broadcastInputId}
              required
              rows={3}
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              className={`${inputBaseClass} resize-y leading-relaxed`}
            />
          </FormField>

          <div className="flex justify-end">
            <Button
              type="submit"
              tone="admin"
              size="sm"
              loading={isBroadcasting}
              disabled={!broadcastMessage.trim()}
            >
              <Send className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
              Send advisory
            </Button>
          </div>
        </form>

        <div className="bg-surface border border-line rounded-panel overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line bg-subtle/40">
            <h2 className="text-sm font-semibold text-ink">
              Linked student dockets ({linkedGrievances.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-line bg-canvas text-xs font-medium text-muted">
                  <th className="py-2.5 px-5">Case ID</th>
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Subject</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {linkedGrievances.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 px-5 text-center text-muted text-sm">
                      No matching open cases in local list.
                    </td>
                  </tr>
                ) : (
                  linkedGrievances.map((g) => (
                    <tr key={g.id} className="hover:bg-subtle/35 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs font-medium text-admin">
                        {g.trackingCode || g.id}
                      </td>
                      <td className="py-3 px-4 font-medium text-ink">{g.studentName}</td>
                      <td className="py-3 px-4 text-ink truncate max-w-xs">{g.title}</td>
                      <td className="py-3 px-4">
                        <StatusBadge status={g.status} />
                      </td>
                      <td className="py-3 px-5 text-right">
                        <Link
                          to={`/authority/workspace/${g.id}`}
                          className="text-xs text-student hover:underline font-medium"
                        >
                          Open dossier
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default InstitutionalIssueDetail;
