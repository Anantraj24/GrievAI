import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type PortalTone = 'student' | 'authority' | 'admin';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  tone?: PortalTone;
  size?: 'sm' | 'md';
  loading?: boolean;
  loadingLabel?: string;
}

const primaryTone: Record<PortalTone, string> = {
  student: 'bg-student hover:bg-student-hover text-surface border-transparent',
  authority: 'bg-authority hover:bg-authority-hover text-surface border-transparent',
  admin: 'bg-admin hover:bg-admin-hover text-surface border-transparent',
};

const variantStyles: Record<ButtonVariant, string> = {
  primary: '',
  secondary: 'bg-surface hover:bg-subtle text-ink border-line hover:border-line-strong',
  ghost: 'bg-transparent hover:bg-subtle text-muted hover:text-ink border-transparent',
  danger: 'bg-status-danger-bg hover:bg-[#FEE2E2] text-status-danger border-status-danger-border',
};

const sizeStyles: Record<'sm' | 'md', string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs gap-1.5',
  md: 'min-h-[42px] px-4 py-2 text-sm gap-2',
};

/**
 * Accessible button primitive with uniform transitions, disabled, and loading states.
 */
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  tone = 'student',
  size = 'md',
  loading = false,
  loadingLabel,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  const toneClass = variant === 'primary' ? primaryTone[tone] : variantStyles[variant];
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-control border font-medium transition-colors duration-150 disabled:opacity-55 disabled:cursor-not-allowed ${toneClass} ${sizeStyles[size]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
      <span>{loading && loadingLabel ? loadingLabel : children}</span>
    </button>
  );
};
