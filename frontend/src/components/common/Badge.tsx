import React from 'react';
import { AlertCircle } from 'lucide-react';
import { GrievanceStatus, PriorityLevel } from '../../types';

interface StatusBadgeProps {
  status: GrievanceStatus;
  size?: 'sm' | 'md';
}

const statusConfig: Record<
  GrievanceStatus,
  { label: string; classes: string; dot: string }
> = {
  submitted: {
    label: 'Submitted',
    classes: 'bg-status-info-bg text-status-info border-status-info-border',
    dot: 'bg-status-info',
  },
  under_review: {
    label: 'Under review',
    classes: 'bg-status-warning-bg text-status-warning border-status-warning-border',
    dot: 'bg-status-warning',
  },
  in_progress: {
    label: 'In progress',
    classes: 'bg-student-tint text-student border-[#BFD3F8]',
    dot: 'bg-student',
  },
  information_requested: {
    label: 'Info requested',
    classes: 'bg-authority-tint text-authority border-[#B5DFDC]',
    dot: 'bg-authority',
  },
  resolved: {
    label: 'Resolved',
    classes: 'bg-status-success-bg text-status-success border-status-success-border',
    dot: 'bg-status-success',
  },
  escalated: {
    label: 'Escalated',
    classes: 'bg-status-danger-bg text-status-danger border-status-danger-border',
    dot: 'bg-status-danger',
  },
  duplicate_closed: {
    label: 'Merged duplicate',
    classes: 'bg-subtle text-muted border-line',
    dot: 'bg-muted',
  },
  closed: {
    label: 'Closed',
    classes: 'bg-subtle text-muted border-line',
    dot: 'bg-muted',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const cfg = statusConfig[status] || {
    label: status,
    classes: 'bg-subtle text-muted border-line',
    dot: 'bg-muted',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-tag border font-medium whitespace-nowrap ${
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      } ${cfg.classes}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
};

interface PriorityBadgeProps {
  priority: PriorityLevel;
  size?: 'sm' | 'md';
}

const priorityConfig: Record<PriorityLevel, string> = {
  CRITICAL: 'bg-status-danger-bg text-status-danger border-status-danger-border',
  HIGH: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  MEDIUM: 'bg-status-info-bg text-status-info border-status-info-border',
  LOW: 'bg-subtle text-muted border-line',
};

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({ priority, size = 'sm' }) => {
  const styles = priorityConfig[priority] || 'bg-subtle text-muted border-line';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-tag border font-semibold whitespace-nowrap ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${styles}`}
    >
      {priority === 'CRITICAL' && (
        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
      )}
      <span>{priority}</span>
    </span>
  );
};
