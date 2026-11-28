import React from 'react';

interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Accessible labeled form field wrapper with visible sentence-case label and error association.
 */
export const FormField: React.FC<FormFieldProps> = ({
  id,
  label,
  hint,
  error,
  required,
  rightSlot,
  children,
}) => {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
          {required && (
            <span className="text-status-danger ml-0.5" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {rightSlot}
      </div>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-status-danger">
          {error}
        </p>
      )}
    </div>
  );
};

export const inputBaseClass =
  'w-full rounded-control border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-student focus:outline-none focus:ring-1 focus:ring-student disabled:bg-subtle disabled:text-muted disabled:cursor-not-allowed';

export const selectBaseClass =
  'w-full rounded-control border border-line bg-surface px-3 py-2.5 text-sm text-ink transition-colors focus:border-student focus:outline-none focus:ring-1 focus:ring-student disabled:bg-subtle disabled:text-muted cursor-pointer';
