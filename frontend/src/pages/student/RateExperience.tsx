import React, { useState, useEffect, useId } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Star, CheckCircle2 } from 'lucide-react';
import Layout from '../../components/Layout';
import { GrievanceService } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const AVAILABLE_TAGS = [
  'Prompt Resolution',
  'Helpful Authority',
  'Clear Communication',
  'Satisfactory Workmanship',
  'Fast Response',
  'Courteous Staff',
];

const RateExperience: React.FC = () => {
  useDocumentTitle('Rate Resolution', 'Share feedback on how your grievance was resolved.');
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const commentsId = useId();

  const [grievance, setGrievance] = useState<Grievance | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [rating, setRating] = useState<number>(5);
  const [easeOfUse, setEaseOfUse] = useState<number>(5);
  const [accessibilityRating, setAccessibilityRating] = useState<number>(5);
  const [responseTimeRating, setResponseTimeRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([
    'Prompt Resolution',
    'Clear Communication',
  ]);
  const [feedbackText, setFeedbackText] = useState('');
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
        if (resolved?.feedback) {
          setRating(resolved.feedback.rating);
          setSelectedTags(resolved.feedback.tags);
          setFeedbackText(resolved.feedback.feedbackText);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grievance) return;

    const note = feedbackText.trim() || 'Thank you for resolving this issue promptly.';
    setIsSubmitting(true);
    try {
      await GrievanceService.submitFeedbackAsync(grievance.id, rating, note, selectedTags, {
        easeOfUse,
        accessibilityRating,
        responseTimeRating,
      });
      GrievanceService.submitFeedback(grievance.id, {
        rating,
        tags: selectedTags,
        feedbackText: note,
        submittedAt: new Date().toISOString(),
      });
      toast.success('Feedback recorded. Thank you for reviewing your case resolution.');
      navigate(`/student/grievance/${grievance.id}`);
    } catch {
      toast.error('Could not save your rating. Please try again.');
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Layout userRoleLabel="Student Portal">
        <div className="max-w-xl mx-auto w-full my-6">
          <LoadingSkeleton rows={4} />
        </div>
      </Layout>
    );
  }

  return (
    <Layout userRoleLabel="Student Portal">
      <div className="max-w-xl mx-auto w-full my-4 flex flex-col gap-6">
        <div>
          <h1>Rate Your Resolution Experience</h1>
          <p className="text-sm text-muted mt-1">
            Your feedback is used to evaluate departmental response quality and service standards.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-6"
        >
          <div className="bg-canvas border border-line rounded-control p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs text-muted block">Case docket</span>
              <p className="text-sm font-semibold text-ink truncate">
                {grievance?.title || 'Case resolution'}
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-student shrink-0">
              {grievance?.trackingCode || grievance?.id || id}
            </span>
          </div>

          <div className="flex flex-col items-center gap-2.5 py-4 border-y border-line">
            <span className="text-sm font-medium text-ink">Overall satisfaction</span>
            <div role="group" aria-label="Star rating" className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = (hoverRating || rating) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Rate ${star} out of 5 stars`}
                    aria-pressed={rating === star}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-1.5 rounded-control hover:bg-subtle transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                  >
                    <Star
                      className={`w-7 h-7 ${filled ? 'text-[#B45309] fill-[#F59E0B]' : 'text-line-strong'
                        }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-medium text-status-warning">
              {rating === 5
                ? 'Exceptional resolution'
                : rating === 4
                  ? 'Satisfactory'
                  : rating === 3
                    ? 'Neutral'
                    : 'Needs improvement'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                { label: 'Ease of use', val: easeOfUse, setVal: setEaseOfUse },
                { label: 'Accessibility', val: accessibilityRating, setVal: setAccessibilityRating },
                { label: 'Perceived response time', val: responseTimeRating, setVal: setResponseTimeRating },
              ] as const
            ).map((dim) => (
              <div key={dim.label} className="bg-canvas border border-line rounded-control p-3 flex flex-col gap-2">
                <span className="text-xs font-medium text-ink">{dim.label}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      aria-pressed={dim.val === score}
                      onClick={() => dim.setVal(score)}
                      className={`flex-1 py-1 rounded-tag text-xs font-mono border transition-colors ${
                        dim.val === score
                          ? 'bg-student text-surface border-student'
                          : 'bg-surface text-muted border-line hover:text-ink'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-ink">What went well?</span>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_TAGS.map((tag) => {
                const selected = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-control text-xs font-medium border transition-colors ${selected
                      ? 'bg-student text-surface border-student'
                      : 'bg-canvas text-muted hover:text-ink border-line'
                      }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <FormField id={commentsId} label="Additional comments (optional)">
            <textarea
              id={commentsId}
              rows={4}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Share any specific notes about response speed, staff conduct, or resolution quality..."
              className={`${inputBaseClass} resize-y leading-relaxed`}
            />
          </FormField>

          <div className="flex items-center justify-between pt-3 border-t border-line gap-3">
            <Link
              to={`/student/grievance/${id}`}
              className="text-sm text-muted hover:text-ink transition-colors"
            >
              Skip for now
            </Link>

            <Button
              type="submit"
              tone="student"
              loading={isSubmitting}
              loadingLabel="Saving feedback..."
              disabled={!grievance}
            >
              <CheckCircle2 className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
              Submit Official Rating
            </Button>
          </div>
        </form>
      </div>
    </Layout>
  );
};

export default RateExperience;
