import React from 'react';
import { FolderOpen, BellOff, ClipboardCheck, Plus } from 'lucide-react';
import { Button } from '../ui/Button';

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => {
  return (
    <div role="status" aria-label="Loading records" className="flex flex-col gap-3 w-full">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 bg-surface border border-line rounded-panel w-full flex items-center px-4 justify-between"
        >
          <div className="flex items-center gap-3 w-1/2">
            <div className="w-8 h-8 rounded-control bg-subtle" />
            <div className="flex flex-col gap-2 flex-1">
              <div className="h-3 bg-subtle rounded w-3/4" />
              <div className="h-2.5 bg-subtle/70 rounded w-1/2" />
            </div>
          </div>
          <div className="h-6 w-20 bg-subtle rounded-tag" />
        </div>
      ))}
    </div>
  );
};

interface EmptyStateProps {
  icon?: 'folder_open' | 'notifications_off' | 'task' | string;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon = 'folder_open',
  title,
  description,
  actionText,
  onAction,
}) => {
  const IconComp =
    icon === 'notifications_off'
      ? BellOff
      : icon === 'task'
        ? ClipboardCheck
        : FolderOpen;

  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center bg-surface border border-dashed border-line-strong rounded-panel my-2">
      <div className="w-11 h-11 rounded-panel bg-subtle border border-line flex items-center justify-center text-muted mb-4">
        <IconComp className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-ink mb-1">{title}</h3>
      <p className="text-sm text-muted max-w-md mb-5 leading-relaxed">{description}</p>
      {actionText && onAction && (
        <Button onClick={onAction} size="sm">
          <Plus className="w-4 h-4 inline mr-1" aria-hidden="true" />
          {actionText}
        </Button>
      )}
    </div>
  );
};
