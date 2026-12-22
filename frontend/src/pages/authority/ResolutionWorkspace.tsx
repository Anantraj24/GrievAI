import React, { useState, useEffect, useId } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService, isBackendGrievanceId } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const ROOT_CAUSE_CATEGORIES = [
  'Equipment Failure / Aging Infrastructure',
  'Network / ISP Outage',
  'Software Bug / Configuration Error',
  'Administrative / Procedural Oversight',
  'Catering / Vendor Compliance',
  'Resource / Capacity Shortage',
  'Severe Weather / External Event',
];

const ResolutionWorkspace: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  useDocumentTitle(`Resolve Case #${id || ''}`, 'Certify case resolution and notify the student.');
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const rootCauseId = useId();
  const summaryId = useId();
  const responseId = useId();

  const [grievance, setGrievance] = useState<Grievance | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [rootCause, setRootCause] = useState(ROOT_CAUSE_CATEGORIES[0]);
  const [officialResponse, setOfficialResponse] = useState('');
  const [notifyStudent, setNotifyStudent] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!id) {
      return;
    }

    GrievanceService.getByIdAsync(id)
      .then((item) => {
        if (cancelled) return;
        const resolved = item || GrievanceService.getById(id) || null;
        setGrievance(resolved);
        if (resolved) {
          setResolutionSummary(
            `Remedial maintenance and corrective protocol completed for ${resolved.location}.`
          );
          setOfficialResponse(resolved.officialDraftResponse || '');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grievance || !user || !resolutionSummary.trim()) return;

    setIsSubmitting(true);
    try {
      if (isBackendGrievanceId(grievance.id)) {
        const ok = await GrievanceService.resolveAsync(
          grievance.id,
          user.name,
          resolutionSummary.trim(),
          rootCause,
          notifyStudent ? officialResponse.trim() || undefined : undefined
        );
        if (!ok) {
          toast.error(
            GrievanceService.getLastError() || 'Failed to mark grievance as resolved on server.'
          );
          setIsSubmitting(false);
          return;
        }
      } else {
        GrievanceService.resolve(
          grievance.id,
          user.name,
          resolutionSummary.trim(),
          rootCause,
          notifyStudent ? officialResponse.trim() || undefined : undefined
        );
      }
      toast.success(`Case ${grievance.trackingCode || grievance.id} marked as RESOLVED.`);
      navigate(`/authority/workspace/${grievance.id}`);
    } catch {
      toast.error('Failed to mark grievance as resolved. Please try again.');
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AuthorityLayout>
        <div className="max-w-2xl mx-auto w-full my-4">
          <LoadingSkeleton rows={4} />
        </div>
      </AuthorityLayout>
    );
  }

  return (
    <AuthorityLayout>
      <div className="max-w-2xl mx-auto w-full my-2 flex flex-col gap-6">
        <div>
          <p className="text-xs font-medium text-status-success mb-1">Resolution certification</p>
          <h1>Resolve Case #{id}</h1>
          <p className="text-sm text-muted mt-1">
            Record the corrective action taken and send an official resolution notice to the student.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-5"
        >
          <div className="bg-canvas border border-line rounded-control p-4 flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted">Case headline</span>
            <p className="font-semibold text-ink">{grievance?.title || 'Grievance docket'}</p>
            <span className="text-xs text-muted">
              {grievance?.studentName} — {grievance?.location}
            </span>
          </div>

          <FormField id={rootCauseId} label="Root cause classification" required>
            <select
              id={rootCauseId}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              className={selectBaseClass}
            >
              {ROOT_CAUSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </FormField>

          <FormField id={summaryId} label="Remedial actions executed" required>
            <textarea
              id={summaryId}
              required
              rows={3}
              value={resolutionSummary}
              onChange={(e) => setResolutionSummary(e.target.value)}
              placeholder="Describe physical or administrative actions taken to solve the root problem..."
              className={`${inputBaseClass} resize-y leading-relaxed`}
            />
          </FormField>

          <FormField
            id={responseId}
            label="Official resolution message to student"
            rightSlot={
              <label className="flex items-center gap-1.5 text-xs font-medium text-status-success cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyStudent}
                  onChange={(e) => setNotifyStudent(e.target.checked)}
                  className="rounded border-line-strong text-status-success focus:ring-status-success"
                />
                <span>Dispatch Email Notice</span>
              </label>
            }
          >
            <textarea
              id={responseId}
              rows={4}
              value={officialResponse}
              onChange={(e) => setOfficialResponse(e.target.value)}
              placeholder="Official letter explaining the completed solution to the student..."
              className={`${inputBaseClass} font-mono text-xs resize-y leading-relaxed`}
            />
          </FormField>

          <div className="flex items-center justify-between pt-3 border-t border-line gap-3">
            <Link
              to={`/authority/workspace/${id}`}
              className="text-sm text-muted hover:text-ink transition-colors"
            >
              Cancel
            </Link>

            <Button
              type="submit"
              tone="authority"
              loading={isSubmitting}
              loadingLabel="Certifying..."
              disabled={!resolutionSummary.trim() || !grievance}
            >
              <CheckCircle2 className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
              Authorize Case Resolution
            </Button>
          </div>
        </form>
      </div>
    </AuthorityLayout>
  );
};

export default ResolutionWorkspace;
