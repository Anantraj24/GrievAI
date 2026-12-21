import React from 'react';
import { ShieldCheck, GitBranch, Copy } from 'lucide-react';
import { AIAnalysisResult } from '../../types';
import { PriorityBadge } from './Badge';

interface AIInsightCardProps {
  analysis: AIAnalysisResult;
  showDuplicates?: boolean;
  compact?: boolean;
}

export const AIInsightCard: React.FC<AIInsightCardProps> = ({
  analysis,
  showDuplicates = true,
  compact = false,
}) => {
  return (
    <div className="bg-surface border border-line border-l-4 border-l-student rounded-panel p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3 pb-3 border-b border-line">
        <div>
          <h3 className="text-base font-semibold text-ink">
            {analysis.previewMode === 'rule_based_preliminary' ||
            analysis.previewMode === 'local_offline_rule' ||
            analysis.previewMode === 'rule_fallback'
              ? 'Preliminary rule-based suggestion'
              : 'Advisory triage assessment'}
          </h3>
          <p className="text-xs text-muted mt-0.5">
            {analysis.previewMode === 'rule_based_preliminary' ||
            analysis.previewMode === 'local_offline_rule'
              ? 'Deterministic MCDM & keyword rules (not Ollama LLM inference)'
              : analysis.previewMode === 'ollama_live'
                ? 'Live Ollama LLM preview (confirmable post-submission)'
                : 'Automated classification and routing recommendation'}
          </p>
        </div>

        {analysis.confidenceScore > 0 ? (
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-muted">Confidence</span>
              <span className="font-mono font-medium text-ink tabular-nums">
                {analysis.confidenceScore}%
              </span>
            </div>
            <div className="w-28 h-1.5 bg-subtle rounded-full overflow-hidden">
              <div
                className="h-full bg-student rounded-full"
                style={{ width: `${Math.min(100, Math.max(0, analysis.confidenceScore))}%` }}
              />
            </div>
          </div>
        ) : (
          <span className="text-xs px-2.5 py-1 rounded-tag bg-canvas border border-line text-muted">
            {analysis.previewMode === 'local_offline_rule'
              ? 'Offline rule suggestion'
              : 'Rule-based suggestion'}
          </span>
        )}
      </div>

      {/* Pending / Unavailable Notice */}
      {(analysis.aiStatus === 'PENDING' || analysis.fallback) && (
        <div className="bg-canvas border border-line rounded-control p-3 text-xs text-muted flex items-center justify-between gap-2">
          <span>
            {analysis.aiStatus === 'PENDING'
              ? 'AI triage is pending in the background.'
              : `AI model unavailable (${analysis.fallbackReason || 'fallback active'}); deterministic rules applied.`}
          </span>
          {analysis.provider && (
            <span className="font-mono text-ink/70">source: {analysis.provider}</span>
          )}
        </div>
      )}

      {/* Summary */}
      <div className="bg-subtle/60 border border-line rounded-control p-3.5">
        <div className="flex items-center justify-between gap-2 mb-1">
          <p className="text-xs font-medium text-muted">Summary</p>
          {analysis.provider && analysis.aiStatus !== 'PENDING' && !analysis.fallback && (
            <span className="text-[11px] font-mono text-muted">
              {analysis.provider}{analysis.modelName ? ` / ${analysis.modelName}` : ''}
            </span>
          )}
        </div>
        <p className="text-sm text-ink leading-relaxed">{analysis.summary}</p>
      </div>

      {/* Priority Breakdown & Reasons */}
      {(analysis.scoringBreakdown || (analysis.priorityReasons && analysis.priorityReasons.length > 0)) && (
        <div className="bg-canvas border border-line rounded-control p-3.5 flex flex-col gap-2">
          {analysis.scoringBreakdown && typeof analysis.scoringBreakdown.p_prime === 'number' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-ink">
                Priority score: P = {Number(analysis.scoringBreakdown.p_score ?? 0).toFixed(2)}, P&apos; ={' '}
                {Number(analysis.scoringBreakdown.p_prime).toFixed(2)}
              </span>
              {analysis.scoringBreakdown.weighted_contributions && (
                <span className="font-mono text-muted">
                  S:{Number(analysis.scoringBreakdown.weighted_contributions.S ?? 0).toFixed(2)} · U:
                  {Number(analysis.scoringBreakdown.weighted_contributions.U ?? 0).toFixed(2)} · I:
                  {Number(analysis.scoringBreakdown.weighted_contributions.I ?? 0).toFixed(2)} · R:
                  {Number(analysis.scoringBreakdown.weighted_contributions.R ?? 0).toFixed(2)}
                </span>
              )}
            </div>
          )}
          {analysis.priorityReasons && analysis.priorityReasons.length > 0 && (
            <ul className="text-xs text-muted list-disc pl-4 space-y-0.5">
              {analysis.priorityReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Findings grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-canvas border border-line rounded-control p-3 flex flex-col justify-between gap-1.5">
          <span className="text-xs text-muted">Predicted category</span>
          <div>
            <p className="text-sm font-medium text-ink truncate">{analysis.category}</p>
            {analysis.subcategory && (
              <p className="text-xs text-muted truncate">{analysis.subcategory}</p>
            )}
          </div>
        </div>

        <div className="bg-canvas border border-line rounded-control p-3 flex flex-col justify-between gap-1.5">
          <span className="text-xs text-muted">Assessed priority</span>
          <div className="flex items-center justify-between gap-2">
            <PriorityBadge priority={analysis.priority} />
            <span className="text-xs text-muted tabular-nums">
              Urgency {analysis.urgencyScore}/10
            </span>
          </div>
        </div>

        <div className="bg-canvas border border-line rounded-control p-3 flex flex-col justify-between gap-1.5">
          <span className="text-xs text-muted">Tone signal</span>
          <p className="text-sm font-medium text-ink">{analysis.sentiment}</p>
        </div>
      </div>

      {/* Recommended Department Routing */}
      <div className="bg-student-tint/50 border border-[#C7D7F6] rounded-control p-3.5 flex flex-col gap-1">
        <div className="flex items-center gap-2 text-student">
          <GitBranch className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold">
            Recommended department: {analysis.recommendedDepartment}
          </span>
        </div>
        <p className="text-xs text-ink/80 pl-6 leading-relaxed">{analysis.routingReason}</p>
      </div>

      {/* Extracted Entities */}
      {analysis.extractedEntities && analysis.extractedEntities.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted">Extracted context</span>
          <div className="flex flex-wrap gap-2">
            {analysis.extractedEntities.map((ent, i) => (
              <span
                key={`${ent.label}-${i}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-tag bg-canvas border border-line text-xs text-ink"
              >
                <span className="text-muted">{ent.label}:</span>
                <span className="font-medium">{ent.value}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Duplicate / Similar Complaints Warning */}
      {showDuplicates && analysis.similarGrievances && analysis.similarGrievances.length > 0 && (
        <div className="bg-status-warning-bg border border-status-warning-border rounded-control p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-status-warning">
              <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold">
                Potential related case ({analysis.similarGrievances.length} match)
              </span>
            </div>
            <span className="text-xs font-mono font-medium text-status-warning tabular-nums">
              {analysis.similarGrievances[0].similarityScore}% match
            </span>
          </div>
          <div className="text-xs text-ink bg-surface p-3 rounded-control border border-status-warning-border">
            <div className="flex items-center justify-between text-xs text-muted mb-1">
              <span className="font-mono font-medium text-ink">
                {analysis.similarGrievances[0].id}
              </span>
              <span className="tabular-nums">{analysis.similarGrievances[0].submittedDate}</span>
            </div>
            <p className="font-medium text-ink">{analysis.similarGrievances[0].title}</p>
            <p className="text-muted mt-1">{analysis.similarGrievances[0].snippet}</p>
          </div>
        </div>
      )}

      {!compact && (
        <div className="text-xs text-muted flex items-center gap-2 pt-3 border-t border-line">
          <ShieldCheck className="w-4 h-4 text-authority shrink-0" aria-hidden="true" />
          <span>
            Advisory output only. Department officers confirm final category, priority, and action.
          </span>
        </div>
      )}
    </div>
  );
};
