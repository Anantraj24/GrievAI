import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Plus, Eye, X } from 'lucide-react';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const MyGrievances: React.FC = () => {
  useDocumentTitle('My Grievances', 'Search and track your submitted grievance cases.');
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedGrievance, setSelectedGrievance] = useState<Grievance | null>(null);

  const statusParam = searchParams.get('status') || 'ALL';

  useEffect(() => {
    let cancelled = false;
    GrievanceService.getAllAsync()
      .then(({ items, isLive }) => {
        if (cancelled) return;
        setGrievances(isLive ? items : GrievanceService.getByStudent(user?.id, user?.email));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email]);

  useEffect(() => {
    if (!selectedGrievance) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedGrievance(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGrievance]);

  const handleStatusFilter = (status: string) => {
    const next = new URLSearchParams(searchParams);
    if (status === 'ALL') {
      next.delete('status');
    } else {
      next.set('status', status);
    }
    setSearchParams(next);
  };

  const filtered = grievances.filter((g) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      g.id.toLowerCase().includes(q) ||
      (g.trackingCode || '').toLowerCase().includes(q) ||
      g.title.toLowerCase().includes(q) ||
      g.description.toLowerCase().includes(q) ||
      g.location.toLowerCase().includes(q);

    const matchesStatus =
      statusParam === 'ALL' ||
      (statusParam === 'active' && (g.status === 'in_progress' || g.status === 'submitted')) ||
      (statusParam === 'under_review' &&
        (g.status === 'under_review' || g.status === 'information_requested')) ||
      (statusParam === 'resolved' && (g.status === 'resolved' || g.status === 'closed')) ||
      (statusParam === 'escalated' && g.status === 'escalated') ||
      g.status === statusParam;

    const matchesCat = selectedCategory === 'ALL' || g.category === selectedCategory;
    return matchesSearch && matchesStatus && matchesCat;
  });

  const categoriesList = Array.from(new Set(grievances.map((g) => g.category)));

  const statusTabs = [
    { key: 'ALL', label: 'All cases', count: grievances.length },
    {
      key: 'active',
      label: 'Active',
      count: grievances.filter((g) => g.status === 'in_progress' || g.status === 'submitted').length,
    },
    {
      key: 'under_review',
      label: 'Under review',
      count: grievances.filter(
        (g) => g.status === 'under_review' || g.status === 'information_requested'
      ).length,
    },
    {
      key: 'resolved',
      label: 'Resolved',
      count: grievances.filter((g) => g.status === 'resolved' || g.status === 'closed').length,
    },
    {
      key: 'escalated',
      label: 'Escalated',
      count: grievances.filter((g) => g.status === 'escalated').length,
    },
  ];

  return (
    <Layout userRoleLabel="Student Portal">
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>My Grievance Dockets</h1>
            <p className="text-sm text-muted mt-1">
              Search and monitor active and completed complaints filed under your account.
            </p>
          </div>
          <Link
            to="/student/submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-control bg-student hover:bg-student-hover text-surface text-sm font-medium transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>File a grievance</span>
          </Link>
        </div>

        {/* Filter Bar */}
        <div className="bg-surface border border-line rounded-panel p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="my-grievances-search" className="sr-only">
              Search cases
            </label>
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="my-grievances-search"
              type="text"
              placeholder="Search case ID, title, or location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${inputBaseClass} pl-9`}
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="my-grievances-category" className="sr-only">
              Filter by category
            </label>
            <select
              id="my-grievances-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className={`${selectBaseClass} min-w-[200px]`}
            >
              <option value="ALL">All categories</option>
              {categoriesList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-line">
          {statusTabs.map((tab) => {
            const active = statusParam === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleStatusFilter(tab.key)}
                className={`px-3.5 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition-colors flex items-center gap-2 -mb-px ${active
                  ? 'border-student text-student'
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

        {/* Table / Empty / Loading */}
        {isLoading ? (
          <LoadingSkeleton rows={5} />
        ) : grievances.length === 0 ? (
          <EmptyState
            title="You have not filed any grievances yet"
            description="Submit a complaint to receive a tracking code and monitor resolution progress."
            actionText="File a grievance"
            onAction={() => {
              window.location.assign('/student/submit');
            }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching cases found"
            description="Adjust your search keyword, category, or status tab to see other records."
            actionText="Clear filters"
            onAction={() => {
              setSearchQuery('');
              setSelectedCategory('ALL');
              handleStatusFilter('ALL');
            }}
          />
        ) : (
          <div className="bg-surface border border-line rounded-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead>
                  <tr className="border-b border-line bg-subtle/50 text-xs font-medium text-muted">
                    <th className="py-3 px-5">Case ID and title</th>
                    <th className="py-3 px-4">Department and category</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Filed</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filtered.map((g) => (
                    <tr key={g.id} className="hover:bg-subtle/35 transition-colors">
                      <td className="py-3.5 px-5">
                        <Link to={`/student/grievance/${g.id}`} className="flex flex-col min-w-0 group">
                          <span className="font-mono text-xs font-medium text-student group-hover:underline">
                            {g.trackingCode || g.id}
                          </span>
                          <span className="font-medium text-ink truncate max-w-xs">{g.title}</span>
                          <span className="text-xs text-muted truncate max-w-xs">{g.location}</span>
                        </Link>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="text-ink font-medium">{g.department}</span>
                          <span className="text-xs text-muted">{g.subcategory || g.category}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <PriorityBadge priority={g.priority} />
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={g.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-muted tabular-nums whitespace-nowrap">
                        {g.createdAt.slice(0, 10)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedGrievance(g)}
                            aria-label={`Quick preview for ${g.title}`}
                            title="Quick preview"
                            className="p-2 rounded-control text-muted hover:text-ink hover:bg-subtle transition-colors"
                          >
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <Link
                            to={`/student/grievance/${g.id}`}
                            className="px-3 py-1.5 rounded-control bg-student-tint hover:bg-student text-student hover:text-surface text-xs font-medium transition-colors"
                          >
                            Track
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Quick Drawer Preview */}
      {selectedGrievance && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-ink/40"
            onClick={() => setSelectedGrievance(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Case summary: ${selectedGrievance.title}`}
            className="relative w-full max-w-lg h-full bg-surface border-l border-line p-6 overflow-y-auto flex flex-col gap-5 z-10 shadow-overlay animate-panel-enter"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div className="min-w-0">
                <span className="font-mono text-xs font-medium text-student">
                  {selectedGrievance.trackingCode || selectedGrievance.id}
                </span>
                <h2 className="text-lg font-semibold text-ink mt-1">{selectedGrievance.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGrievance(null)}
                aria-label="Close case preview"
                className="text-muted hover:text-ink p-1.5 rounded-control hover:bg-subtle"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <StatusBadge status={selectedGrievance.status} size="md" />
              <PriorityBadge priority={selectedGrievance.priority} size="md" />
            </div>

            <div className="bg-canvas border border-line rounded-panel p-4 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">Case description</span>
              <p className="text-sm text-ink leading-relaxed">{selectedGrievance.description}</p>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-canvas p-3.5 rounded-panel border border-line">
                <dt className="text-xs text-muted">Department</dt>
                <dd className="font-medium text-ink mt-1">{selectedGrievance.department}</dd>
              </div>
              <div className="bg-canvas p-3.5 rounded-panel border border-line">
                <dt className="text-xs text-muted">Location</dt>
                <dd className="font-medium text-ink mt-1">{selectedGrievance.location}</dd>
              </div>
            </dl>

            <Link
              to={`/student/grievance/${selectedGrievance.id}`}
              className="mt-auto w-full py-2.5 bg-student hover:bg-student-hover text-surface rounded-control text-sm font-medium text-center transition-colors"
            >
              Open full case record
            </Link>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default MyGrievances;
