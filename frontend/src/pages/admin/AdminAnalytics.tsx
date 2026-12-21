import React, { useState, useEffect } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { api } from '../../api/api';
import { SummaryStrip } from '../../components/ui/Panel';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const CHART_COLORS = ['#1B439B', '#0F5E59', '#9A4D06', '#166534', '#991B1B', '#4E5D73'];

type PeriodOption = '7d' | '30d' | '90d' | '1y' | 'all';

interface DepartmentMetric {
  department_id: string | null;
  department: string;
  total_count: number;
  pending_count: number;
  overdue_count: number;
  resolved_count: number;
  sla_on_time_count: number;
  sla_breached_count: number;
  avg_resolution_hours: number | null;
  resolution_rate_percent: number | null;
}

interface DashboardAnalyticsPayload {
  total: number;
  pending_count: number;
  overdue_count: number;
  resolved_count: number;
  resolution_rate_percent: number | null;
  mean_resolution_time_hours: number | null;
  sla_breaches: number;
  clusters_count: number;
  daily_series: Array<{ date: string; submitted: number; resolved: number }>;
  monthly_series: Array<{ month: string; submitted: number; resolved: number }>;
  category_breakdown: Record<string, number>;
  department_metrics: DepartmentMetric[];
  recurring_clusters: Array<{
    id: string;
    title: string;
    status: string;
    category: string;
    related_grievance_count: number;
    distinct_reporters_count: number;
    affected_locations: string[];
  }>;
  csat_mean: number | null;
  csat_count: number;
}

const AdminAnalytics: React.FC = () => {
  useDocumentTitle(
    'Systemic Institutional Analytics',
    'Database-backed caseload, daily trends, department resolution times, and recurring clusters.'
  );
  const [period, setPeriod] = useState<PeriodOption>('30d');
  const [seriesMode, setSeriesMode] = useState<'daily' | 'monthly'>('daily');
  const [data, setData] = useState<DashboardAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [refreshTick, setRefreshTick] = useState(0);

  const selectPeriod = (next: PeriodOption) => {
    setLoading(true);
    setErrorMsg(null);
    setPeriod(next);
  };

  useEffect(() => {
    let cancelled = false;
    api
      .get('/analytics/dashboard', { params: { period } })
      .then((res) => {
        if (cancelled) return;
        setData(res.data as DashboardAnalyticsPayload);
        setErrorMsg(null);
      })
      .catch(() => {
        if (cancelled) return;
        setData(null);
        setErrorMsg('Unable to load live database analytics from /api/v1/analytics/dashboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, refreshTick]);

  const trendSeries =
    seriesMode === 'daily'
      ? (data?.daily_series ?? []).map((d) => ({
          label: d.date.slice(5),
          submitted: d.submitted,
          resolved: d.resolved,
        }))
      : (data?.monthly_series ?? []).map((m) => ({
          label: m.month,
          submitted: m.submitted,
          resolved: m.resolved,
        }));

  const categoryDistribution = Object.entries(data?.category_breakdown ?? {}).map(
    ([name, value], idx) => ({
      name,
      value,
      color: CHART_COLORS[idx % CHART_COLORS.length],
    })
  );

  const departmentChartData = (data?.department_metrics ?? []).map((d) => ({
    department: d.department.length > 16 ? `${d.department.slice(0, 14)}…` : d.department,
    avgHours: d.avg_resolution_hours ?? 0,
    pending: d.pending_count,
    overdue: d.overdue_count,
    workload: d.total_count,
  }));

  const avgSpeedDisplay =
    data?.mean_resolution_time_hours != null ? `${data.mean_resolution_time_hours.toFixed(1)}h` : '—';
  const resolutionRateDisplay =
    data?.resolution_rate_percent != null ? `${data.resolution_rate_percent.toFixed(1)}%` : '—';

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Systemic Institutional Analytics</h1>
            <p className="text-sm text-muted mt-1">
              Live database metrics: daily intake vs resolution, department resolution speeds, workload, and clusters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Chart granularity"
              className="inline-flex items-center gap-1 bg-surface p-1 rounded-control border border-line"
            >
              {(['daily', 'monthly'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={seriesMode === mode}
                  onClick={() => setSeriesMode(mode)}
                  className={`px-2.5 py-1 rounded-tag text-xs font-medium capitalize transition-colors ${
                    seriesMode === mode ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="Reporting window"
              className="inline-flex items-center gap-1 bg-surface p-1 rounded-control border border-line"
            >
              {(
                [
                  { key: '7d', label: 'Weekly (7d)' },
                  { key: '30d', label: 'Monthly (30d)' },
                  { key: '90d', label: 'Quarter' },
                  { key: '1y', label: 'Annual' },
                  { key: 'all', label: 'All time' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={period === opt.key}
                  onClick={() => selectPeriod(opt.key)}
                  className={`px-3 py-1.5 rounded-tag text-xs font-medium transition-colors ${
                    period === opt.key
                      ? 'bg-admin text-surface'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : errorMsg ? (
          <EmptyState
            title="Live analytics unavailable"
            description={errorMsg}
            actionText="Retry query"
            onAction={() => {
              setLoading(true);
              setErrorMsg(null);
              setRefreshTick((t) => t + 1);
            }}
          />
        ) : !data || data.total === 0 ? (
          <EmptyState
            title="No grievances recorded in this reporting window"
            description="Submit or widen the reporting window (e.g. All time) to inspect live institutional metrics."
            actionText="Show all time"
            onAction={() => selectPeriod('all')}
          />
        ) : (
          <>
            <SummaryStrip
              items={[
                {
                  label: 'Total dockets',
                  value: data.total,
                  note: `${resolutionRateDisplay} resolution rate`,
                },
                {
                  label: 'Pending / Overdue',
                  value: `${data.pending_count} / ${data.overdue_count}`,
                  tone: data.overdue_count > 0 ? 'danger' : 'warning',
                  note: `${data.sla_breaches} total SLA breaches`,
                },
                {
                  label: 'Mean resolution speed',
                  value: avgSpeedDisplay,
                  tone: 'default',
                  note: `${data.resolved_count} resolved dockets`,
                },
                {
                  label: 'Recurring clusters',
                  value: data.clusters_count,
                  tone: data.clusters_count > 0 ? 'warning' : 'default',
                  note:
                    data.csat_count > 0 && data.csat_mean != null
                      ? `Survey CSAT: ${data.csat_mean}/5 (${data.csat_count})`
                      : 'No feedback ratings yet',
                },
              ]}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-ink">
                    {seriesMode === 'daily'
                      ? 'Daily submitted vs resolved complaints'
                      : 'Monthly submitted vs resolved complaints'}
                  </h2>
                  <span className="text-xs text-muted">UTC database count</span>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D4DCE6" vertical={false} />
                      <XAxis dataKey="label" stroke="#4E5D73" fontSize={11} />
                      <YAxis stroke="#4E5D73" fontSize={12} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FCFDFE',
                          borderColor: '#D4DCE6',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Area
                        type="monotone"
                        dataKey="submitted"
                        stroke="#1B439B"
                        fill="#E9EFFC"
                        name="Submitted"
                      />
                      <Area
                        type="monotone"
                        dataKey="resolved"
                        stroke="#166534"
                        fill="#ECFDF3"
                        name="Resolved"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-4 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
                <h2 className="text-base font-semibold text-ink">Category distribution</h2>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryDistribution}
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {categoryDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FCFDFE',
                          borderColor: '#D4DCE6',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="flex flex-col gap-1.5 text-xs">
                  {categoryDistribution.map((c) => (
                    <div key={c.name} className="flex items-center justify-between text-ink">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="font-mono font-medium tabular-nums">{c.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
                <h2 className="text-base font-semibold text-ink">
                  Average resolution time by department (hours)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={departmentChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D4DCE6" vertical={false} />
                      <XAxis dataKey="department" stroke="#4E5D73" fontSize={11} />
                      <YAxis stroke="#4E5D73" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FCFDFE',
                          borderColor: '#D4DCE6',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="avgHours" fill="#1B439B" radius={[4, 4, 0, 0]} name="Avg resolution (h)" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-6 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
                <h2 className="text-base font-semibold text-ink">
                  Department workload (pending vs overdue)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={departmentChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D4DCE6" vertical={false} />
                      <XAxis dataKey="department" stroke="#4E5D73" fontSize={11} />
                      <YAxis stroke="#4E5D73" fontSize={12} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FCFDFE',
                          borderColor: '#D4DCE6',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="pending" fill="#9A4D06" radius={[4, 4, 0, 0]} name="Pending" />
                      <Bar dataKey="overdue" fill="#991B1B" radius={[4, 4, 0, 0]} name="Overdue" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-surface border border-line rounded-panel overflow-hidden">
                <div className="px-5 py-3.5 border-b border-line bg-subtle/40">
                  <h2 className="text-sm font-semibold text-ink">Department performance table</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-line bg-canvas text-muted font-medium">
                        <th className="py-2.5 px-4">Department</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                        <th className="py-2.5 px-3 text-right">Pending</th>
                        <th className="py-2.5 px-3 text-right">Overdue</th>
                        <th className="py-2.5 px-3 text-right">Res. rate</th>
                        <th className="py-2.5 px-4 text-right">Avg speed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {(data.department_metrics ?? []).map((dept) => (
                        <tr key={dept.department} className="hover:bg-subtle/30">
                          <td className="py-2.5 px-4 font-medium text-ink">{dept.department}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{dept.total_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{dept.pending_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-status-danger">
                            {dept.overdue_count}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {dept.resolution_rate_percent != null ? `${dept.resolution_rate_percent}%` : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {dept.avg_resolution_hours != null ? `${dept.avg_resolution_hours.toFixed(1)}h` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5 bg-surface border border-line rounded-panel p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink">Recurring complaint clusters</h2>
                  <Link to="/admin/issues" className="text-xs font-medium text-admin hover:underline">
                    Manage clusters
                  </Link>
                </div>
                {data.recurring_clusters.length === 0 ? (
                  <p className="text-xs text-muted py-4">
                    No recurring clusters detected in this period (requires at least 3 related complaints in the same category and block).
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {data.recurring_clusters.map((c) => (
                      <Link
                        key={c.id}
                        to={`/admin/issues/${c.id}`}
                        className="p-3 rounded-control bg-canvas border border-line hover:bg-subtle/40 transition-colors flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ink truncate">{c.title}</span>
                          <span className="font-mono text-admin shrink-0">
                            {c.related_grievance_count} cases
                          </span>
                        </div>
                        <span className="text-[11px] text-muted">
                          {c.category} · {c.distinct_reporters_count} reporters
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminAnalytics;
