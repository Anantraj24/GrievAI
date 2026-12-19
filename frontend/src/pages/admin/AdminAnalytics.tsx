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
import AdminLayout from '../../components/AdminLayout';
import { api } from '../../api/api';
import { GrievanceService } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { SummaryStrip } from '../../components/ui/Panel';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const CHART_COLORS = ['#1B439B', '#0F5E59', '#9A4D06', '#166534', '#991B1B', '#4E5D73'];

const AdminAnalytics: React.FC = () => {
  useDocumentTitle('Systemic Institutional Analytics', 'Cross-department caseload, SLA fidelity, and category trends.');
  const [timeRange, setTimeRange] = useState<'30d' | '90d' | '1y'>('30d');
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [totalDockets, setTotalDockets] = useState<number>(0);
  const [avgResolutionTime, setAvgResolutionTime] = useState<string>('—');
  const [slaBreaches, setSlaBreaches] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [referenceNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      GrievanceService.getAllAsync(),
      api.get('/analytics/dashboard').catch(() => null),
    ])
      .then(([{ items }, dashRes]) => {
        if (cancelled) return;
        setGrievances(items);

        const liveTotal = dashRes?.data?.total_grievances ?? dashRes?.data?.total;
        setTotalDockets(liveTotal !== undefined ? Number(liveTotal) : items.length);

        const breaches =
          dashRes?.data?.sla_breaches ?? items.filter((g) => g.slaBreached).length;
        setSlaBreaches(Number(breaches));

        const avgHours =
          dashRes?.data?.avg_resolution_time_hours ?? dashRes?.data?.avg_resolution_hours;
        if (avgHours !== undefined && avgHours !== null && Number(avgHours) > 0) {
          const hrs = Number(avgHours);
          setAvgResolutionTime(hrs < 1 ? '< 1h' : `${hrs.toFixed(1)}h`);
        } else {
          const resolvedList = items.filter((g) => g.status === 'resolved' || g.status === 'closed');
          if (resolvedList.length > 0) {
            const avg =
              resolvedList.reduce(
                (sum, g) =>
                  sum +
                  Math.max(0, (new Date(g.updatedAt).getTime() - new Date(g.createdAt).getTime()) / 3600000),
                0
              ) / resolvedList.length;
            setAvgResolutionTime(avg < 1 ? '< 1h' : `${avg.toFixed(1)}h`);
          } else {
            setAvgResolutionTime('—');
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

  const windowDays = timeRange === '30d' ? 30 : timeRange === '90d' ? 90 : 365;
  const cutoffTs = referenceNow - windowDays * 24 * 3600 * 1000;
  const windowedGrievances = grievances.filter((g) => {
    const ts = new Date(g.createdAt).getTime();
    return Number.isNaN(ts) || ts >= cutoffTs;
  });

  const resolvedCount = windowedGrievances.filter(
    (g) => g.status === 'resolved' || g.status === 'closed'
  ).length;
  const windowedTotal = windowedGrievances.length;
  const resolutionRate =
    windowedTotal > 0 ? `${Math.round((resolvedCount / windowedTotal) * 100)}%` : '—';

  // Build Category Distribution from windowed grievances
  const catCounts = new Map<string, number>();
  windowedGrievances.forEach((g) => {
    const key = g.category || 'General';
    catCounts.set(key, (catCounts.get(key) || 0) + 1);
  });
  const categoryDistribution = Array.from(catCounts.entries()).map(([name, value], idx) => ({
    name,
    value,
    color: CHART_COLORS[idx % CHART_COLORS.length],
  }));

  // Build Department SLA breakdown from windowed grievances
  const deptMap = new Map<string, { onTime: number; breached: number }>();
  windowedGrievances.forEach((g) => {
    const dept = g.department || 'General';
    const current = deptMap.get(dept) || { onTime: 0, breached: 0 };
    if (g.slaBreached) current.breached += 1;
    else current.onTime += 1;
    deptMap.set(dept, current);
  });
  const slaPerformanceData = Array.from(deptMap.entries()).map(([department, counts]) => ({
    department: department.length > 16 ? `${department.slice(0, 14)}…` : department,
    onTime: counts.onTime,
    breached: counts.breached,
  }));

  // Group windowed grievances by month/date bucket
  const monthBuckets = new Map<string, { received: number; resolved: number }>();
  windowedGrievances.forEach((g) => {
    const dt = new Date(g.createdAt);
    const label = Number.isNaN(dt.getTime())
      ? 'Unknown'
      : dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    const curr = monthBuckets.get(label) || { received: 0, resolved: 0 };
    curr.received += 1;
    if (g.status === 'resolved' || g.status === 'closed') curr.resolved += 1;
    monthBuckets.set(label, curr);
  });
  const trendData = Array.from(monthBuckets.entries()).map(([month, data]) => ({
    month,
    ...data,
  }));

  // Sentiment breakdown from live triage
  const sentimentCounts = new Map<string, number>();
  windowedGrievances.forEach((g) => {
    const s = g.aiAnalysis?.sentiment || 'Neutral';
    sentimentCounts.set(s, (sentimentCounts.get(s) || 0) + 1);
  });
  const sentimentData = Array.from(sentimentCounts.entries()).map(([name, count], idx) => ({
    name,
    count,
    color: CHART_COLORS[idx % CHART_COLORS.length],
  }));

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Systemic Institutional Analytics</h1>
            <p className="text-sm text-muted mt-1">
              Live caseload metrics, department SLA performance, and tone distribution.
            </p>
          </div>

          <div
            role="group"
            aria-label="Reporting window"
            className="inline-flex items-center gap-1 bg-surface p-1 rounded-control border border-line self-start sm:self-auto"
          >
            {(['30d', '90d', '1y'] as const).map((range) => (
              <button
                key={range}
                type="button"
                aria-pressed={timeRange === range}
                onClick={() => setTimeRange(range)}
                className={`px-3 py-1.5 rounded-tag text-xs font-medium transition-colors ${timeRange === range
                  ? 'bg-admin text-surface'
                  : 'text-muted hover:text-ink'
                  }`}
              >
                {range === '30d' ? '30 days' : range === '90d' ? 'Quarter' : 'Annual'}
              </button>
            ))}
          </div>
        </div>

        <SummaryStrip
          items={[
            {
              label: 'Total dockets',
              value: timeRange === '30d' ? windowedTotal : totalDockets,
              note: `${resolutionRate} resolved in window`,
            },
            {
              label: 'Mean resolution speed',
              value: avgResolutionTime,
              tone: 'warning',
              note: 'Across resolved cases',
            },
            {
              label: 'Resolved cases',
              value: resolvedCount,
              tone: 'success',
              note: 'Completed closures',
            },
            {
              label: 'SLA breaches',
              value: slaBreaches,
              tone: slaBreaches > 0 ? 'danger' : 'default',
              note: 'Open or escalated breaches',
            },
          ]}
        />

        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-ink">
                    Grievance intake vs resolution by period
                  </h2>
                  <span className="text-xs text-muted">Case count</span>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D4DCE6" vertical={false} />
                      <XAxis dataKey="month" stroke="#4E5D73" fontSize={12} />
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
                        dataKey="received"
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
              <div className="lg:col-span-7 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
                <h2 className="text-base font-semibold text-ink">
                  Department SLA compliance count
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={slaPerformanceData}>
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
                      <Bar dataKey="onTime" fill="#166534" radius={[4, 4, 0, 0]} name="Within SLA" />
                      <Bar dataKey="breached" fill="#991B1B" radius={[4, 4, 0, 0]} name="Breached" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
                <h2 className="text-base font-semibold text-ink">Intake tone breakdown</h2>
                <div className="flex flex-col gap-3.5 justify-center flex-1">
                  {sentimentData.map((s) => {
                    const pct =
                      grievances.length > 0 ? Math.round((s.count / grievances.length) * 100) : 0;
                    return (
                      <div key={s.name} className="flex flex-col gap-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-ink font-medium">{s.name}</span>
                          <span className="font-mono text-muted tabular-nums">
                            {s.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-subtle rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: s.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminAnalytics;
