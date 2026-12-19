import { User, UserRole } from '../types';

export interface ApiUserPayload {
  id: string;
  email: string;
  full_name?: string;
  role?: string | null;
  department?: string | null;
  student_id?: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  created_at?: string | null;
}

/**
 * Normalize a backend UserResponse payload into the frontend User domain model.
 */
export function mapApiUserToUser(
  raw: ApiUserPayload,
  options?: {
    fallbackRole?: UserRole;
    fallbackDepartment?: string;
    nameFallbackFromEmail?: boolean;
  }
): User {
  const role = (raw.role?.toLowerCase() as UserRole) || options?.fallbackRole || 'student';
  const fallbackName = options?.nameFallbackFromEmail
    ? raw.email?.split('@')[0] || 'User'
    : 'User';

  return {
    id: raw.id,
    name: raw.full_name || fallbackName,
    email: raw.email,
    role,
    department: raw.department || options?.fallbackDepartment,
    studentId: raw.student_id || undefined,
    avatar: raw.avatar_url || '',
    status: raw.is_active ? 'active' : 'suspended',
    isActive: raw.is_active,
    joinedDate: raw.created_at
      ? raw.created_at.slice(0, 10)
      : new Date().toISOString().slice(0, 10),
  };
}
