import React from 'react';

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => {
  return (
    <div role="status" aria-label="Loading content" className="flex flex-col gap-3 w-full">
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

export default LoadingSkeleton;
