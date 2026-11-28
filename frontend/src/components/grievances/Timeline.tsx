import React from 'react';
import {
  FileText,
  SlidersHorizontal,
  UserCheck,
  RefreshCw,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Star,
  CircleDot,
} from 'lucide-react';
import { TimelineEvent } from '../../types';

interface TimelineProps {
  events: TimelineEvent[];
}

export const Timeline: React.FC<TimelineProps> = ({ events }) => {
  const renderIcon = (type: TimelineEvent['type']) => {
    switch (type) {
      case 'submission':
        return <FileText className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'ai_analysis':
        return <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'assignment':
        return <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'status_change':
        return <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'comment':
        return <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'escalation':
        return <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'resolution':
        return <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'feedback':
        return <Star className="w-3.5 h-3.5" aria-hidden="true" />;
      default:
        return <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />;
    }
  };

  const getColor = (type: TimelineEvent['type']) => {
    switch (type) {
      case 'submission':
        return 'text-status-info bg-status-info-bg border-status-info-border';
      case 'ai_analysis':
        return 'text-authority bg-authority-tint border-[#B5DFDC]';
      case 'assignment':
        return 'text-student bg-student-tint border-[#BFD3F8]';
      case 'status_change':
        return 'text-status-warning bg-status-warning-bg border-status-warning-border';
      case 'escalation':
        return 'text-status-danger bg-status-danger-bg border-status-danger-border';
      case 'resolution':
        return 'text-status-success bg-status-success-bg border-status-success-border';
      case 'feedback':
        return 'text-status-warning bg-status-warning-bg border-status-warning-border';
      default:
        return 'text-muted bg-subtle border-line';
    }
  };

  if (events.length === 0) {
    return (
      <p className="text-sm text-muted py-4">
        No status transitions have been recorded on this docket yet.
      </p>
    );
  }

  return (
    <ol className="relative pl-7 space-y-4 before:absolute before:left-3 before:top-2 before:bottom-2 before:w-px before:bg-line">
      {events.map((ev, index) => (
        <li key={ev.id || index} className="relative flex items-start gap-3">
          <div
            className={`absolute -left-7 w-6 h-6 rounded-full border flex items-center justify-center shrink-0 z-10 ${getColor(
              ev.type
            )}`}
          >
            {renderIcon(ev.type)}
          </div>

          <div className="flex-1 bg-canvas border border-line rounded-control p-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
              <h4 className="text-sm font-semibold text-ink">{ev.title}</h4>
              <time
                dateTime={ev.timestamp}
                className="text-xs text-muted tabular-nums"
              >
                {new Date(ev.timestamp).toLocaleString()}
              </time>
            </div>
            <p className="text-sm text-ink/85 leading-relaxed max-w-[68ch]">{ev.description}</p>
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-line text-xs text-muted">
              <span>Recorded by</span>
              <span className="font-medium text-ink">{ev.actor}</span>
              <span className="capitalize">({ev.actorRole})</span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
};
