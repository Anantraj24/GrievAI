import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { InstitutionalIssue } from '../../types';
import { PriorityBadge } from '../../components/common/Badge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const InstitutionalIssues: React.FC = () => {
  useDocumentTitle('Institutional Issue Clusters', 'Grouped campus issues requiring coordinated remediation.');
  const toast = useToast();
  const [issues, setIssues] = useState<InstitutionalIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);

  const loadIssues = () => {
    setLoading(true);
    AdminService.getInstitutionalIssuesAsync()
      .then((items) => setIssues(items))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let cancelled = false;
    AdminService.getInstitutionalIssuesAsync()
      .then((items) => {
        if (!cancelled) setIssues(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRunDiscovery = async () => {
    setDiscovering(true);
    try {
      const summary = await AdminService.discoverInstitutionalIssuesAsync();
      toast.success(
        `Scanned ${summary.scanned_count} cases: ${summary.clusters_found} cluster(s) found (${summary.created} new, ${summary.updated} updated).`
      );
      loadIssues();
    } catch {
      toast.error('Failed to run cluster discovery.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleMarkReviewed = async (issueId: string) => {
    const ok = await AdminService.reviewInstitutionalIssueAsync(
      issueId,
      'MITIGATION_IN_PROGRESS',
      'Reviewed by administrator; linked individual tracking IDs preserved.'
    );
    if (ok) {
      toast.success('Cluster marked reviewed.');
      loadIssues();
    } else {
      toast.error('Could not update cluster review state.');
    }
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Institutional Issue Clusters</h1>
            <p className="text-sm text-muted mt-1">
              Consolidated macro-issues aggregating related student grievances while preserving individual tracking IDs.
            </p>
          </div>
          <Button tone="admin" size="sm" loading={discovering} onClick={handleRunDiscovery}>
            Run cluster discovery
          </Button>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : issues.length === 0 ? (
          <EmptyState
            icon="task"
            title="No issue clusters open"
            description="Repeated complaints affecting the same campus system or facility will be grouped here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {issues.map((iss) => (
              <div
                key={iss.id}
                className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <span className="font-mono font-semibold text-admin">{iss.id}</span>
                    <span className="text-ink font-medium">{iss.department}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium px-2 py-0.5 rounded-tag bg-status-info-bg text-status-info border border-status-info-border tabular-nums">
                      {iss.affectedStudentsCount} students affected
                    </span>
                    <PriorityBadge priority={iss.severity} />
                  </div>
                </div>

                <div>
                  <h2 className="text-base font-semibold text-ink">{iss.title}</h2>
                  <p className="text-sm text-muted mt-1 leading-relaxed max-w-[68ch]">
                    {iss.description}
                  </p>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3 pt-3 border-t border-line">
                  <div className="flex items-center gap-2 text-xs text-muted flex-wrap">
                    <span>Linked cases ({(iss.linkedGrievanceIds || []).length}):</span>
                    {(iss.linkedGrievanceIds || []).map((gid) => (
                      <span
                        key={gid}
                        className="px-2 py-0.5 rounded-tag bg-subtle border border-line font-mono text-ink"
                      >
                        {gid}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {!iss.isReviewed && (
                      <button
                        type="button"
                        onClick={() => handleMarkReviewed(iss.id)}
                        className="px-3 py-2 rounded-control bg-canvas hover:bg-subtle border border-line text-ink text-xs font-medium transition-colors"
                      >
                        Mark reviewed
                      </button>
                    )}
                    <Link
                      to={`/admin/issues/${iss.id}`}
                      className="px-4 py-2 rounded-control bg-admin hover:bg-admin-hover text-surface text-xs font-medium transition-colors inline-flex items-center"
                    >
                      Open master cluster
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
};

export default InstitutionalIssues;
