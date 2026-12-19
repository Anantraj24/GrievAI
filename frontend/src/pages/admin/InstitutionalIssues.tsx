import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { InstitutionalIssue } from '../../types';
import { PriorityBadge } from '../../components/common/Badge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const InstitutionalIssues: React.FC = () => {
  useDocumentTitle('Institutional Issue Clusters', 'Grouped campus issues requiring coordinated remediation.');
  const [issues, setIssues] = useState<InstitutionalIssue[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div>
          <h1>Institutional Issue Clusters</h1>
          <p className="text-sm text-muted mt-1">
            Consolidated macro-issues aggregating related student grievances for campus-wide action.
          </p>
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

                  <Link
                    to={`/admin/issues/${iss.id}`}
                    className="px-4 py-2 rounded-control bg-admin hover:bg-admin-hover text-surface text-xs font-medium transition-colors inline-flex items-center"
                  >
                    Open master cluster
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

export default InstitutionalIssues;
