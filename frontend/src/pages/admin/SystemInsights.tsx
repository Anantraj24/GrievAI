import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { GitMerge } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { GrievanceService } from '../../services/grievanceService';
import { InstitutionalIssue, Grievance } from '../../types';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const SystemInsights: React.FC = () => {
  useDocumentTitle('Systemic Anomaly Detection', 'Pattern clusters detected across student grievance reports.');
  const [issues, setIssues] = useState<InstitutionalIssue[]>([]);
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      AdminService.getInstitutionalIssuesAsync(),
      GrievanceService.getAllAsync(),
    ])
      .then(([instIssues, { items }]) => {
        if (cancelled) return;
        setIssues(instIssues);
        setGrievances(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div>
          <p className="text-xs font-medium text-admin mb-1">Cluster and pattern review</p>
          <h1>Systemic Anomaly Detection</h1>
          <p className="text-sm text-muted mt-1 max-w-[65ch]">
            Grouped complaint clusters across campus locations and categories indicating shared
            infrastructure or service disruptions.
          </p>
        </div>

        {/* Model Summary Bar */}
        <div className="bg-surface border border-line rounded-panel p-5 flex items-center justify-between flex-wrap gap-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Semantic clustering across active dockets
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Compares incoming complaint descriptions, locations, and categories to flag linked
              disruptions.
            </p>
          </div>

          <dl className="flex items-center gap-6 text-xs">
            <div>
              <dt className="text-muted">Cases analyzed</dt>
              <dd className="text-base font-semibold text-ink tabular-nums mt-0.5">
                {grievances.length}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Active clusters</dt>
              <dd className="text-base font-semibold text-admin tabular-nums mt-0.5">
                {issues.length}
              </dd>
            </div>
          </dl>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : issues.length === 0 ? (
          <EmptyState
            icon="task"
            title="No systemic anomaly clusters detected"
            description="When multiple related grievances share a location or category, detected clusters will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {issues.map((issue) => (
              <div
                key={issue.id}
                className="bg-surface border border-line border-l-4 border-l-admin rounded-panel p-6 flex flex-col gap-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2.5 flex-wrap text-xs">
                    <span className="font-mono font-semibold text-admin">{issue.id}</span>
                    <span className="text-muted">{issue.category}</span>
                    <span className="text-muted">Location: {issue.location}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium px-2 py-0.5 rounded-tag bg-status-warning-bg text-status-warning border border-status-warning-border tabular-nums">
                      {issue.affectedStudentsCount} impacted
                    </span>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-tag bg-subtle text-ink border border-line">
                      {issue.status}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-semibold text-ink">{issue.title}</h3>
                  <p className="text-sm text-muted mt-1 leading-relaxed">{issue.description}</p>
                </div>

                <div className="bg-canvas border border-line rounded-control p-4 text-sm flex flex-col gap-1">
                  <span className="text-xs font-medium text-muted">Recommended action</span>
                  <p className="text-ink leading-relaxed">{issue.recommendedMitigation}</p>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-line">
                  <div className="flex items-center gap-2 text-xs text-muted flex-wrap">
                    <span>Linked cases:</span>
                    {(issue.linkedGrievanceIds || []).slice(0, 5).map((gid) => (
                      <Link
                        key={gid}
                        to={`/authority/workspace/${gid}`}
                        className="px-2 py-0.5 rounded-tag bg-subtle border border-line font-mono text-student hover:underline"
                      >
                        {gid}
                      </Link>
                    ))}
                  </div>

                  <Link
                    to={`/admin/issues/${issue.id}`}
                    className="px-4 py-2 rounded-control bg-admin hover:bg-admin-hover text-surface text-xs font-medium transition-colors inline-flex items-center gap-1.5"
                  >
                    <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open master issue dossier</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
};

export default SystemInsights;
