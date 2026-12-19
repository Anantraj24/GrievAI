import React, { useState, useEffect } from 'react';
import {
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
} from 'recharts';
import AuthorityLayout from '../../components/AuthorityLayout';
import { GrievanceService } from '../../services/grievanceService';
import { api } from '../../api/api';
import { Grievance } from '../../types';
import { SummaryStrip } from '../../components/ui/Panel';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AuthorityAnalytics: React.FC = () => {
  useDocumentTitle('Department Analytics', 'Case volume, status distribution, and SLA compliance.');
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [avgHoursLabel, setAvgHoursLabel] = useState<string>('—');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      GrievanceService.getAllAsync(),
      api.get('/analytics/dashboard').catch(() => null),
    ])
      .then(([{ items }, dashRes]) => {
        if (cancelled) return;
        setGrievances(items);
        const hrs =
          dashRes?.data?.avg_resolution_time_hours ?? dashRes?.data?.avg_resolution_hours;
        if (hrs !== undefined && hrs !== null && Number(hrs) > 0) {
          setAvgHoursLabel(`${Number(hrs).toFixed(1)}h`);
        } else {
          const resolvedItems = items.filter(
            (g) => g.status === 'resolved' || g.status === 'closed'
          );
          if (resolvedItems.length > 0) {
            const avgHrs =
              resolvedItems.reduce((sum, g) => {
                const diff =
                  new Date(g.updatedAt).getTime() - new Date(g.createdAt).getTime();
                return sum + Math.max(0, diff / 3600000);
              }, 0) / resolvedItems.length;
            setAvgHoursLabel(`${avgHrs.toFixed(1)}h`);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const total = grievances.length;
  const resolved = grievances.filter(
    (g) => g.status === 'resolved' || g.status === 'closed'
  ).length;
  const slaPassed = grievances.filter((g) => !g.slaBreached).length;
  const complianceRate = total > 0 ? `${Math.round((slaPassed / total) * 100)}%` : '—';
  const ratedItems = grievances.filter((g) => g.feedback?.rating);
  const avgCsat =
    ratedItems.length > 0
      ? `${(
          ratedItems.reduce((sum, g) => sum + (g.feedback?.rating || 0), 0) /
          ratedItems.length
        ).toFixed(1)} / 5`
      : 'No ratings yet';

  // Compute live priority counts from loaded cases
  const priorityData = (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((level) => ({
    priority: level,
    count: grievances.filter((g) => g.priority === level).length,
  }));

  // Compute live category counts from loaded cases
  const categoryMap = new Map<string, number>();
  grievances.forEach((g) => {
    const label = g.category || 'Uncategorized';
    categoryMap.set(label, (categoryMap.get(label) || 0) + 1);
  });
  const categoryData = Array.from(categoryMap.entries()).map(([name, count]) => ({
    name: name.length > 18 ? `${name.slice(0, 16)}…` : name,
    count,
  }));

  return (
    <AuthorityLayout>
      <div className="flex flex-col gap-6 w-full">
        <div>
          <h1>Department Authority Analytics</h1>
          <p className="text-sm text-muted mt-1">
            Live case volume, SLA adherence, and priority distribution computed from active records.
          </p>
        </div>

        <SummaryStrip
          items={[
            {
              label: 'SLA compliance',
              value: complianceRate,
              tone: 'success',
              note: `${slaPassed} of ${total} within deadline`,
            },
            {
              label: 'Mean turnaround',
              value: avgHoursLabel,
              tone: 'info',
              note: `${resolved} resolved case(s)`,
            },
            {
              label: 'Student satisfaction',
              value: avgCsat,
              tone: 'warning',
              note: `${ratedItems.length} rating(s) recorded`,
            },
            {
              label: 'Active caseload',
              value: total - resolved,
              note: `${total} total docket(s)`,
            },
          ]}
        />

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
              <div>
                <h2 className="text-base font-semibold text-ink">Cases by priority level</h2>
                <p className="text-xs text-muted mt-0.5">Count across current caseload</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={priorityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D4DCE6" vertical={false} />
                    <XAxis dataKey="priority" stroke="#4E5D73" fontSize={12} />
                    <YAxis stroke="#4E5D73" fontSize={12} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FCFDFE',
                        borderColor: '#D4DCE6',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#131B29',
                      }}
                    />
                    <Bar dataKey="count" fill="#0F5E59" radius={[4, 4, 0, 0]} name="Cases" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
              <div>
                <h2 className="text-base font-semibold text-ink">Cases by category</h2>
                <p className="text-xs text-muted mt-0.5">Distribution across assigned topics</p>
              </div>
              <div className="h-64 w-full">
                {categoryData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-muted">
                    No category records available yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D4DCE6" vertical={false} />
                      <XAxis dataKey="name" stroke="#4E5D73" fontSize={11} />
                      <YAxis stroke="#4E5D73" fontSize={12} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FCFDFE',
                          borderColor: '#D4DCE6',
                          borderRadius: '6px',
                          fontSize: '12px',
                          color: '#131B29',
                        }}
                      />
                      <Bar dataKey="count" fill="#1B439B" radius={[4, 4, 0, 0]} name="Cases" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AuthorityLayout>
  );
};

export default AuthorityAnalytics;
