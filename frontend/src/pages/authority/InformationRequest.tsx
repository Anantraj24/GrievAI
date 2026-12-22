import React, { useState, useEffect, useId } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Send } from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService, isBackendGrievanceId } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const PRESET_REQUESTS = [
  'Please upload a clear photo showing the serial number and physical condition of the affected device.',
  'Please specify the exact room number, floor wing, and equipment desk ID.',
  'Please attach the official bank statement PDF showing the duplicate debit and 12-digit UTR reference.',
  'Please upload your signed midterm exam booklet and the course instructor solution key.',
  'Please provide names of any eyewitnesses or resident students affected by this incident.',
];

const InformationRequest: React.FC = () => {
  useDocumentTitle('Request Clarification', 'Request missing evidence or details from the student.');
  const [searchParams] = useSearchParams();
  const grievanceId = searchParams.get('id') || 'GRV-2024-089';
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const messageId = useId();

  const [grievance, setGrievance] = useState<Grievance | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(PRESET_REQUESTS[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    GrievanceService.getByIdAsync(grievanceId)
      .then((item) => {
        if (!cancelled) {
          setGrievance(item || GrievanceService.getById(grievanceId) || null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [grievanceId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grievance || !user || !message.trim()) return;

    setIsSubmitting(true);
    try {
      if (isBackendGrievanceId(grievance.id)) {
        const ok = await GrievanceService.updateStatusAsync(
          grievance.id,
          'NEEDS_INFORMATION',
          message.trim()
        );
        if (!ok) {
          toast.error(
            GrievanceService.getLastError() || 'Failed to send clarification request to server.'
          );
          setIsSubmitting(false);
          return;
        }
        await GrievanceService.addCommentAsync(
          grievance.id,
          `Clarification requested: ${message.trim()}`,
          false
        );
        await GrievanceService.getByIdAsync(grievance.id);
      } else {
        GrievanceService.requestInfo(grievance.id, user.name, message.trim());
      }
      toast.success(`Clarification request sent to ${grievance.studentName}.`);
      navigate(`/authority/workspace/${grievance.id}`);
    } catch {
      toast.error('Failed to send clarification request.');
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
          <p className="text-xs font-medium text-authority mb-1">Student follow-up</p>
          <h1>Request Clarification from Student</h1>
          <p className="text-sm text-muted mt-1">
            Specify the missing details or evidence needed to investigate this case.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-line rounded-panel p-6 flex flex-col gap-5"
        >
          <div className="bg-canvas border border-line rounded-control p-4 flex items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-xs text-muted block">Recipient student</span>
              <p className="font-medium text-ink">
                {grievance?.studentName} ({grievance?.studentEmail})
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-authority shrink-0">
              {grievance?.trackingCode || grievance?.id}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-ink">Common request templates</span>
            <div className="flex flex-col gap-2">
              {PRESET_REQUESTS.map((preset, idx) => {
                const selected = message === preset;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setMessage(preset)}
                    className={`p-3 rounded-control border text-left text-xs leading-relaxed transition-colors ${
                      selected
                        ? 'bg-authority-tint border-authority text-ink font-medium'
                        : 'bg-canvas border-line text-muted hover:text-ink'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <FormField id={messageId} label="Clarification message" required>
            <textarea
              id={messageId}
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Specify the exact documentation or clarification required from student..."
              className={`${inputBaseClass} resize-y leading-relaxed`}
            />
          </FormField>

          <div className="flex items-center justify-between pt-3 border-t border-line gap-3">
            <Link
              to={`/authority/workspace/${grievanceId}`}
              className="text-sm text-muted hover:text-ink transition-colors"
            >
              Cancel
            </Link>

            <Button
              type="submit"
              tone="authority"
              loading={isSubmitting}
              loadingLabel="Sending request..."
              disabled={!message.trim() || !grievance}
            >
              <Send className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
              Dispatch Request to Student
            </Button>
          </div>
        </form>
      </div>
    </AuthorityLayout>
  );
};

export default InformationRequest;
