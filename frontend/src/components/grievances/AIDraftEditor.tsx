import React, { useId, useState } from 'react';
import { RefreshCw, Send, Info, CheckCircle2 } from 'lucide-react';
import { Grievance } from '../../types';
import { AIEngine } from '../../services/aiEngine';
import { GrievanceService } from '../../services/grievanceService';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { inputBaseClass } from '../ui/FormControls';

interface AIDraftEditorProps {
  grievance: Grievance;
  onApproveAndSend: (finalDraft: string) => void;
  isSubmitting?: boolean;
}

export const AIDraftEditor: React.FC<AIDraftEditorProps> = ({
  grievance,
  onApproveAndSend,
  isSubmitting = false,
}) => {
  const textareaId = useId();
  const [tone, setTone] = useState<'Formal' | 'Empathetic' | 'Direct'>('Formal');
  const [draft, setDraft] = useState(
    grievance.officialDraftResponse || AIEngine.generateOfficialDraft(grievance, 'Formal')
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const toast = useToast();

  const handleRegenerate = async (newTone: 'Formal' | 'Empathetic' | 'Direct') => {
    setTone(newTone);
    setIsGenerating(true);
    try {
      const generated = await GrievanceService.draftResponseAsync(grievance, newTone);
      setDraft(generated);
      toast.info(`Updated draft with ${newTone.toLowerCase()} tone.`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between flex-wrap gap-3 pb-3 border-b border-line">
        <div>
          <h3 className="text-base font-semibold text-ink">Official response draft</h3>
          <p className="text-xs text-muted mt-0.5">
            Review and edit before sending to {grievance.studentName}
          </p>
        </div>

        <div
          role="group"
          aria-label="Response tone"
          className="inline-flex items-center gap-1 bg-subtle p-1 rounded-control border border-line"
        >
          {(['Formal', 'Empathetic', 'Direct'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tone === t}
              disabled={isGenerating}
              onClick={() => handleRegenerate(t)}
              className={`px-3 py-1 rounded-tag text-xs font-medium transition-colors ${tone === t
                ? 'bg-surface text-ink border border-line shadow-sm'
                : 'text-muted hover:text-ink'
                }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-status-info-bg border border-status-info-border rounded-control p-3 flex items-start gap-2.5 text-xs text-status-info">
        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Verify departmental actions and timelines in this draft before dispatching to{' '}
          <span className="font-medium">{grievance.studentEmail}</span>.
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={textareaId} className="text-sm font-medium text-ink">
          Response letter
        </label>
        <textarea
          id={textareaId}
          rows={9}
          value={draft}
          disabled={isGenerating}
          onChange={(e) => setDraft(e.target.value)}
          className={`${inputBaseClass} font-mono text-xs leading-relaxed resize-y`}
        />
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-line flex-wrap gap-3">
        <div className="flex items-center gap-2 text-xs text-muted">
          <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
          <span>Recipient: {grievance.studentEmail}</span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={isGenerating}
            loadingLabel="Generating..."
            onClick={() => handleRegenerate(tone)}
          >
            <RefreshCw className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
            Regenerate
          </Button>

          <Button
            tone="authority"
            size="sm"
            loading={isSubmitting}
            loadingLabel="Sending & resolving..."
            disabled={isGenerating || isSubmitting || !draft.trim()}
            onClick={() => onApproveAndSend(draft)}
          >
            <Send className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
            Approve and send reply
          </Button>
        </div>
      </div>
    </div>
  );
};
