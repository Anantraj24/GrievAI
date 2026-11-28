import React, { useState, useEffect, useId } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { GitMerge } from 'lucide-react';
import AuthorityLayout from '../components/AuthorityLayout';
import { useAuth } from '../context/AuthContext';
import { GrievanceService } from '../services/grievanceService';
import { Grievance } from '../types';
import { StatusBadge } from '../components/common/Badge';
import { LoadingSkeleton } from '../components/common/LoadingSkeleton';
import { Button } from '../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../components/ui/FormControls';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const DuplicateReview: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  useDocumentTitle('Duplicate Case Review', 'Compare and link duplicate student grievances.');
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const parentSelectId = useId();
  const noteInputId = useId();

  const [loading, setLoading] = useState(Boolean(id));
  const [merging, setMerging] = useState(false);
  const [currentGrievance, setCurrentGrievance] = useState<Grievance | null>(null);
  const [targetDuplicate, setTargetDuplicate] = useState<Grievance | null>(null);
  const [allGrievances, setAllGrievances] = useState<Grievance[]>([]);
  const [selectedParentId, setSelectedParentId] = useState<string>('');
  const [mergeNote, setMergeNote] = useState(
    'Duplicate report of active master case in this sector.'
  );
  const [liveScore, setLiveScore] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!id) {
      return;
    }

    Promise.all([
      GrievanceService.getAllAsync(),
      GrievanceService.getByIdAsync(id),
      GrievanceService.getRelatedAsync(id),
    ])
      .then(([{ items }, currItem, related]) => {
        if (cancelled) return;
        const pool = items.length > 0 ? items : GrievanceService.getAll();
        setAllGrievances(pool);
        const curr =
          currItem || pool.find((g) => g.id.toLowerCase() === id.toLowerCase()) || null;
        if (curr) {
          setCurrentGrievance(curr);
          const relatedFirst = related?.[0];
          const simId = relatedFirst?.id || curr.aiAnalysis.similarGrievances[0]?.id;
          const target =
            pool.find((g) => g.id === simId) || pool.find((g) => g.id !== curr.id) || null;
          if (target) {
            setTargetDuplicate(target);
            setSelectedParentId(target.id);
          }
          if (relatedFirst?.similarity_score !== undefined) {
            setLiveScore(Math.round(relatedFirst.similarity_score * 100));
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleSelectParent = (parentId: string) => {
    setSelectedParentId(parentId);
    const found = allGrievances.find((g) => g.id === parentId) || null;
    setTargetDuplicate(found);
  };

  const handleMerge = async () => {
    if (!currentGrievance || !user || !selectedParentId) return;
    setMerging(true);
    try {
      await GrievanceService.updateStatusAsync(
        currentGrievance.id,
        'CLOSED',
        `Merged into ${selectedParentId}: ${mergeNote}`
      );
      GrievanceService.mergeDuplicate(
        currentGrievance.id,
        selectedParentId,
        user.name,
        mergeNote
      );
      toast.success(
        `Case ${currentGrievance.trackingCode || currentGrievance.id} merged into ${selectedParentId}.`
      );
      navigate(`/authority/workspace/${selectedParentId}`);
    } finally {
      setMerging(false);
    }
  };

  const similarityScore =
    liveScore ?? currentGrievance?.aiAnalysis.similarGrievances[0]?.similarityScore ?? 85;

  if (loading) {
    return (
      <AuthorityLayout>
        <LoadingSkeleton rows={5} />
      </AuthorityLayout>
    );
  }

  return (
    <AuthorityLayout>
      <div className="flex flex-col gap-6 max-w-6xl mx-auto w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>Duplicate Complaint Review</h1>
            <p className="text-sm text-muted mt-1">
              Compare incoming grievance details against an active primary docket before linking.
            </p>
          </div>
          <Link
            to={`/authority/workspace/${id}`}
            className="text-sm font-medium text-ink px-3.5 py-2 rounded-control bg-surface border border-line hover:bg-subtle transition-colors self-start sm:self-auto"
          >
            Cancel and return
          </Link>
        </div>

        {/* Similarity Summary */}
        <div className="bg-surface border border-line rounded-panel p-5 flex items-center justify-between flex-wrap gap-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Semantic similarity estimate</h2>
            <p className="text-xs text-muted mt-0.5">
              Computed across complaint text, category, and reported campus location
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <span className="text-sm font-mono font-semibold text-authority tabular-nums">
              {similarityScore}% match
            </span>
            <div className="w-40 h-2 bg-subtle rounded-full overflow-hidden">
              <div
                className="h-full bg-authority rounded-full"
                style={{ width: `${Math.min(100, Math.max(0, similarityScore))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Side-by-Side Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-surface border border-line border-t-4 border-t-student rounded-panel p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="font-mono text-xs font-medium text-student">
                Incoming: {currentGrievance?.trackingCode || currentGrievance?.id}
              </span>
              {currentGrievance && <StatusBadge status={currentGrievance.status} />}
            </div>

            <div>
              <h3 className="text-base font-semibold text-ink">{currentGrievance?.title}</h3>
              <p className="text-xs text-muted mt-0.5">
                Filed by {currentGrievance?.studentName} on{' '}
                {currentGrievance?.createdAt.slice(0, 10)}
              </p>
            </div>

            <div className="bg-canvas border border-line rounded-control p-4 text-sm text-ink leading-relaxed min-h-[120px]">
              {currentGrievance?.description}
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-canvas p-3 rounded-control border border-line">
                <dt className="text-muted">Location</dt>
                <dd className="font-medium text-ink truncate mt-0.5">
                  {currentGrievance?.location}
                </dd>
              </div>
              <div className="bg-canvas p-3 rounded-control border border-line">
                <dt className="text-muted">Department</dt>
                <dd className="font-medium text-ink truncate mt-0.5">
                  {currentGrievance?.department}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-surface border border-line border-t-4 border-t-authority rounded-panel p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="font-mono text-xs font-medium text-authority">
                Primary case: {targetDuplicate?.trackingCode || targetDuplicate?.id || 'None selected'}
              </span>
              {targetDuplicate && <StatusBadge status={targetDuplicate.status} />}
            </div>

            <FormField id={parentSelectId} label="Target primary case">
              <select
                id={parentSelectId}
                value={selectedParentId}
                onChange={(e) => handleSelectParent(e.target.value)}
                className={selectBaseClass}
              >
                {allGrievances
                  .filter((g) => g.id !== currentGrievance?.id)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.trackingCode || g.id} — {g.title.slice(0, 50)}
                    </option>
                  ))}
              </select>
            </FormField>

            <div>
              <h3 className="text-base font-semibold text-ink">{targetDuplicate?.title}</h3>
              <p className="text-xs text-muted mt-0.5">
                {targetDuplicate
                  ? `Filed by ${targetDuplicate.studentName} on ${targetDuplicate.createdAt.slice(0, 10)}`
                  : 'Select a target case above'}
              </p>
            </div>

            <div className="bg-canvas border border-line rounded-control p-4 text-sm text-ink leading-relaxed min-h-[120px]">
              {targetDuplicate?.description || 'No description available.'}
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-canvas p-3 rounded-control border border-line">
                <dt className="text-muted">Location</dt>
                <dd className="font-medium text-ink truncate mt-0.5">
                  {targetDuplicate?.location || '—'}
                </dd>
              </div>
              <div className="bg-canvas p-3 rounded-control border border-line">
                <dt className="text-muted">Department</dt>
                <dd className="font-medium text-ink truncate mt-0.5">
                  {targetDuplicate?.department || '—'}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Merge Bar */}
        <div className="bg-surface border border-line rounded-panel p-5 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
          <div className="flex-1 max-w-xl">
            <FormField id={noteInputId} label="Merge rationale note">
              <input
                id={noteInputId}
                type="text"
                value={mergeNote}
                onChange={(e) => setMergeNote(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </div>

          <Button
            tone="authority"
            loading={merging}
            loadingLabel="Merging..."
            disabled={!currentGrievance || !selectedParentId}
            onClick={handleMerge}
          >
            <GitMerge className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
            Consolidate & link duplicate
          </Button>
        </div>
      </div>
    </AuthorityLayout>
  );
};

export default DuplicateReview;
