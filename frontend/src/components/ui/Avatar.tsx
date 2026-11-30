import React from 'react';
import { isSafeDirectUrl } from '../../utils/urlSecurity';

interface AvatarProps {
  name?: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'student' | 'authority' | 'admin' | 'neutral';
}

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name
    .trim()
    .replace(/^(Dr\.|Prof\.|Col\.|Mr\.|Ms\.)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const sizeClasses: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
};

const toneClasses: Record<NonNullable<AvatarProps['tone']>, string> = {
  student: 'bg-student-tint text-student border-line',
  authority: 'bg-authority-tint text-authority border-line',
  admin: 'bg-admin-tint text-admin border-line',
  neutral: 'bg-subtle text-ink border-line',
};

function isSafeAvatarSrc(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (trimmed.includes('dicebear.com') || trimmed.includes('unsplash.com') || trimmed.startsWith('blob:')) {
    return false;
  }
  return isSafeDirectUrl(trimmed, true);
}

/**
 * Deterministic initials avatar avoiding external avatar API dependencies.
 * Renders an image only when a non-external or valid custom avatar URL is supplied.
 */
export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  size = 'sm',
  tone = 'neutral',
}) => {
  const [imgError, setImgError] = React.useState(false);
  const hasUsableSrc = Boolean(isSafeAvatarSrc(src) && !imgError);

  if (hasUsableSrc) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setImgError(true)}
        className={`${sizeClasses[size]} rounded-full object-cover border border-line shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClasses[size]} ${toneClasses[tone]} rounded-full border font-semibold inline-flex items-center justify-center shrink-0 select-none`}
    >
      {getInitials(name)}
    </span>
  );
};
