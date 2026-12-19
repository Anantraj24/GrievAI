import React, { useState, useEffect, useId, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { GitMerge, XCircle } from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { StatusBadge } from '../../components/common/Badge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

interface DuplicateEvaluationData {
  decision?: {
    similarity_score?: number | null;
    explanation?: string;
    outcome?: string;
    proposed_relation?: string | null;
    conflicts?: string[];
    missing_inputs?: string[];
  };
  review_state?: string | null;
  relation_type?: string | null;
  primary_grievance_id?: string | null;
}

const DuplicateReview: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  useDocumentTitle('Duplicate Case Review', 'Compare and link duplicate student grievances.');
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const parentSelectId = useId();
  const noteInputId = useId();

  const [loading, setLoading] = useState(Boolean(id));
  const [evaluating, setEvaluating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [currentGrievance, setCurrentGrievance] = useState<Grievance | null>(null);
  const [targetDuplicate, setTargetDuplicate] = useState<Grievance | null>(null);
  const [allGrievances, setAllGrievances] = useState<Grievance[]>([]);
  const [selectedParentId, setSelectedParentId] = useState<string>('');
  const [mergeNote, setMergeNote] = useState(
    'Confirmed duplicate report of active primary case.'
  );
  const [evaluation, setEvaluation] = useState<DuplicateEvaluationData | null>(null);
  const evalSeqRef = useRef(0);

  const loadPairEvaluation = async (sourceId: string, targetId: string) => {
    const seq = ++evalSeqRef.current;
    setEvaluating(true);
    try {
      const data = await GrievanceService.evaluateDuplicateAsync(sourceId, targetId);
      if (seq === evalSeqRef.current) {
        setEvaluation(data);
      }
    } catch {
      if (seq === evalSeqRef.current) {
        setEvaluation(null);
      }
    } finally {
      if (seq === evalSeqRef.current) {
        setEvaluating(false);
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!id) return;

    Promise.all([
      GrievanceService.getAllAsync(),
      GrievanceService.getByIdAsync(id),
      GrievanceService.getRelatedAsync(id),
    ])
      .then(([{ items }, currItem, related]) => {
        if (cancelled) return;
        setAllGrievances(items);
        if (currItem) {
          setCurrentGrievance(currItem);
          const relatedFirst = related?.[0];
          const simId = relatedFirst?.id;
          const target = simId ? items.find((g) => g.id === simId) || null : null;
          if (target) {
            setTargetDuplicate(target);
            setSelectedParentId(target.id);
            void loadPairEvaluation(currItem.id, target.id);
          } else {
            setTargetDuplicate(null);
            setSelectedParentId('');
            setEvaluation(null);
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
    setEvaluation(null);
    if (currentGrievance && parentId) {
      void loadPairEvaluation(currentGrievance.id, parentId);
    }
  };

  const handleDecision = async (decision: 'CONFIRMED' | 'REJECTED') => {
    if (!currentGrievance || !user || !selectedParentId || evaluating) return;
    if (!mergeNote.trim() || mergeNote.trim().length < 3) {
      toast.error('Please enter a rationale of at least 3 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await GrievanceService.submitDuplicateReviewAsync(currentGrievance.id, {
        target_id: selectedParentId,
        decision,
        primary_id: decision === 'CONFIRMED' ? selectedParentId : undefined,
        reason: mergeNote.trim(),
        relation_type: decision === 'CONFIRMED' ? 'DUPLICATE' : 'UNRELATED',
      });
      toast.success(
        decision === 'CONFIRMED'
          ? `Linked ${currentGrievance.trackingCode || currentGrievance.id} as duplicate of ${targetDuplicate?.trackingCode || selectedParentId}.`
          : 'Marked pair as unrelated.'
      );
      if (decision === 'CONFIRMED') {
        navigate(`/authority/workspace/${selectedParentId}`);
      } else {
        await loadPairEvaluation(currentGrievance.id, selectedParentId);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not save duplicate review decision.');
    } finally {
      setSubmitting(false);
    }
  };

  const rawScore = evaluation?.decision?.similarity_score;
  const similarityPercent =
    typeof rawScore === 'number' ? Math.round(rawScore * 100) : null;
  const pairReady = Boolean(currentGrievance && targetDuplicate && selectedParentId && !evaluating);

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
              Compare incoming grievance details against an active primary docket before linking. Both student records and evidence remain intact.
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
            <h2 className="text-sm font-semibold text-ink">Contextual similarity assessment</h2>
            <p className="text-xs text-muted mt-0.5">
              {evaluating
                ? 'Evaluating selected pair...'
                : evaluation?.decision?.explanation ||
                  'Select a target case to evaluate semantic similarity and context compatibility.'}
            </p>
            {evaluation?.review_state && (
              <p className="text-xs font-medium text-authority mt-1">
                Review state: {evaluation.review_state} ({evaluation.relation_type})
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <span className="text-sm font-mono font-semibold text-authority tabular-nums">
              {similarityPercent !== null ? `${similarityPercent}% match` : 'Similarity unavailable'}
            </span>
            <div className="w-40 h-2 bg-subtle rounded-full overflow-hidden">
              <div
                className="h-full bg-authority rounded-full"
                style={{ width: `${Math.min(100, Math.max(0, similarityPercent ?? 0))}%` }}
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
                  {currentGrievance?.location || 'Unknown'}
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
                <option value="">-- Select a candidate case --</option>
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
              <h3 className="text-base font-semibold text-ink">
                {targetDuplicate?.title || 'No comparison target selected'}
              </h3>
              <p className="text-xs text-muted mt-0.5">
                {targetDuplicate
                  ? `Filed by ${targetDuplicate.studentName} on ${targetDuplicate.createdAt.slice(0, 10)}`
                  : 'Choose a grievance from the dropdown above to compare.'}
              </p>
            </div>

            <div className="bg-canvas border border-line rounded-control p-4 text-sm text-ink leading-relaxed min-h-[120px]">
              {targetDuplicate?.description || 'No target case loaded.'}
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-canvas p-3 rounded-control border border-line">
                <dt className="text-muted">Location</dt>
                <dd className="font-medium text-ink truncate mt-0.5">
                  {targetDuplicate?.location || 'Unknown'}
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

        {/* Persistent Review Action Bar */}
        <div className="bg-surface border border-line rounded-panel p-5 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
          <div className="flex-1 max-w-xl">
            <FormField id={noteInputId} label="Review rationale note">
              <input
                id={noteInputId}
                type="text"
                value={mergeNote}
                onChange={(e) => setMergeNote(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              loading={submitting}
              disabled={!pairReady}
              onClick={() => handleDecision('REJECTED')}
            >
              <XCircle className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
              Mark unrelated
            </Button>
            <Button
              tone="authority"
              loading={submitting}
              loadingLabel="Saving..."
              disabled={!pairReady}
              onClick={() => handleDecision('CONFIRMED')}
            >
              <GitMerge className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
              Confirm duplicate link
            </Button>
          </div>
        </div>
      </div>
    </AuthorityLayout>
  );
};

export default DuplicateReview;
