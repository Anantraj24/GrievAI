import React from 'react';

interface PanelProps {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}

/**
 * Crisp bordered surface container following the institutional ledger palette.
 */
export const Panel: React.FC<PanelProps> = ({ children, className = '', padded = true }) => {
  return (
    <div
      className={`bg-surface border border-line rounded-panel ${padded ? 'p-5 sm:p-6' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

interface SummaryItem {
  label: string;
  value: string | number;
  note?: string;
  tone?: 'default' | 'info' | 'warning' | 'danger' | 'success';
  to?: string;
}

const toneColor: Record<NonNullable<SummaryItem['tone']>, string> = {
  default: 'text-ink',
  info: 'text-status-info',
  warning: 'text-status-warning',
  danger: 'text-status-danger',
  success: 'text-status-success',
};

/**
 * Grouped horizontal ledger summary strip separated by hairline rules instead of repetitive card grids.
 */
export const SummaryStrip: React.FC<{
  items: SummaryItem[];
  renderItemWrapper?: (item: SummaryItem, content: React.ReactNode) => React.ReactNode;
}> = ({ items, renderItemWrapper }) => {
  return (
    <div className="bg-surface border border-line rounded-panel grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
      {items.map((item) => {
        const inner = (
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-2 h-full">
            <span className="text-xs font-medium text-muted">{item.label}</span>
            <div className={`text-2xl font-semibold tabular-nums tracking-tight ${toneColor[item.tone || 'default']}`}>
              {item.value}
            </div>
            {item.note && <span className="text-xs text-muted">{item.note}</span>}
          </div>
        );

        return (
          <div key={item.label} className="min-w-0">
            {renderItemWrapper ? renderItemWrapper(item, inner) : inner}
          </div>
        );
      })}
    </div>
  );
};
