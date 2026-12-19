import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ExternalLink } from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { GrievanceService } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const GrievanceQueue: React.FC = () => {
  useDocumentTitle('Grievance Queue', 'Filter, triage, and open assigned student grievances.');
  const [searchParams, setSearchParams] = useSearchParams();
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedPriority, setSelectedPriority] = useState('ALL');

  const tabParam = searchParams.get('tab') || 'ALL';

  useEffect(() => {
    let cancelled = false;
    GrievanceService.getAllAsync()
      .then(({ items }) => {
        if (!cancelled) setGrievances(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleTabChange = (tab: string) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'ALL') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next);
  };

  const filtered = grievances.filter((g) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      g.id.toLowerCase().includes(q) ||
      (g.trackingCode || '').toLowerCase().includes(q) ||
      g.title.toLowerCase().includes(q) ||
      g.studentName.toLowerCase().includes(q) ||
      g.location.toLowerCase().includes(q);

    const matchesDept = selectedDept === 'ALL' || g.department === selectedDept;
    const matchesPriority = selectedPriority === 'ALL' || g.priority === selectedPriority;

    let matchesTab = true;
    if (tabParam === 'critical') {
      matchesTab = g.priority === 'CRITICAL';
    } else if (tabParam === 'under_review') {
      matchesTab = g.status === 'under_review' || g.status === 'submitted';
    } else if (tabParam === 'in_progress') {
      matchesTab = g.status === 'in_progress';
    } else if (tabParam === 'resolved') {
      matchesTab = g.status === 'resolved';
    } else if (tabParam === 'sla_breached') {
      matchesTab = g.slaBreached;
    }

    return matchesSearch && matchesDept && matchesPriority && matchesTab;
  });

  const departmentList = Array.from(new Set(grievances.map((g) => g.department)));

  const queueTabs = [
    { key: 'ALL', label: 'All cases', count: grievances.length },
    {
      key: 'critical',
      label: 'Critical',
      count: grievances.filter((g) => g.priority === 'CRITICAL').length,
    },
    {
      key: 'under_review',
      label: 'Needs triage',
      count: grievances.filter((g) => g.status === 'under_review' || g.status === 'submitted').length,
    },
    {
      key: 'in_progress',
      label: 'In progress',
      count: grievances.filter((g) => g.status === 'in_progress').length,
    },
    {
      key: 'sla_breached',
      label: 'SLA breached',
      count: grievances.filter((g) => g.slaBreached).length,
    },
    {
      key: 'resolved',
      label: 'Resolved',
      count: grievances.filter((g) => g.status === 'resolved').length,
    },
  ];

  return (
    <AuthorityLayout>
      <div className="flex flex-col gap-6 w-full">
        <div>
          <h1>Assigned Grievances Queue</h1>
          <p className="text-sm text-muted mt-1">
            Review incoming cases, verify priority classifications, and dispatch official responses.
          </p>
        </div>

        {/* Filters */}
        <div className="bg-surface border border-line rounded-panel p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="queue-search" className="sr-only">
              Search queue
            </label>
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="queue-search"
              type="text"
              placeholder="Search by case ID, student name, keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${inputBaseClass} pl-9`}
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <label htmlFor="queue-dept-filter" className="sr-only">
              Filter by department
            </label>
            <select
              id="queue-dept-filter"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className={`${selectBaseClass} w-auto min-w-[180px]`}
            >
              <option value="ALL">All departments</option>
              {departmentList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <label htmlFor="queue-priority-filter" className="sr-only">
              Filter by priority
            </label>
            <select
              id="queue-priority-filter"
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className={`${selectBaseClass} w-auto min-w-[140px]`}
            >
              <option value="ALL">All priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-line">
          {queueTabs.map((tab) => {
            const active = tabParam === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                className={`px-3.5 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition-colors flex items-center gap-2 -mb-px ${
                  active
                    ? 'border-authority text-authority'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span className="px-1.5 py-0.5 rounded-tag bg-subtle text-xs font-mono tabular-nums text-ink">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Table */}
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="task"
            title="No grievances match these filters"
            description="Adjust your search query, department, priority, or status tab."
            actionText="Reset filters"
            onAction={() => {
              setSearchQuery('');
              setSelectedDept('ALL');
              setSelectedPriority('ALL');
              handleTabChange('ALL');
            }}
          />
        ) : (
          <div className="bg-surface border border-line rounded-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-line bg-subtle/50 text-xs font-medium text-muted">
                    <th className="py-3 px-5">Case ID and student</th>
                    <th className="py-3 px-4">Subject and location</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4 text-right">SLA deadline</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filtered.map((g) => (
                    <tr key={g.id} className="hover:bg-subtle/35 transition-colors">
                      <td className="py-3.5 px-5">
                        <Link to={`/authority/workspace/${g.id}`} className="flex flex-col group">
                          <span className="font-mono text-xs font-medium text-authority group-hover:underline">
                            {g.trackingCode || g.id}
                          </span>
                          <span className="font-medium text-ink">{g.studentName}</span>
                          <span className="text-xs text-muted">{g.studentEmail}</span>
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="font-medium text-ink truncate">{g.title}</p>
                        <p className="text-xs text-muted truncate mt-0.5">{g.location}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-ink">{g.department}</td>
                      <td className="py-3.5 px-4">
                        <PriorityBadge priority={g.priority} />
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={
                            g.slaBreached ? 'text-status-danger font-semibold' : 'text-status-warning'
                          }
                        >
                          {g.slaBreached ? 'OVERDUE' : g.slaDeadline.slice(0, 10)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={g.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <Link
                          to={`/authority/workspace/${g.id}`}
                          className="px-3 py-1.5 rounded-control bg-authority-tint hover:bg-authority text-authority hover:text-surface text-xs font-medium transition-colors inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Open Case</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AuthorityLayout>
  );
};

export default GrievanceQueue;
