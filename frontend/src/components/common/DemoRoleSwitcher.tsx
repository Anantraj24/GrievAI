import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, ShieldCheck, Scale, ChevronUp, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';
import { useToast } from '../../context/ToastContext';
import { api } from '../../api/api';

const IS_DEMO_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

const ROLE_DEMO_MAP: Record<UserRole, { email: string; label: string; targetRoute: string }> =
  IS_DEMO_ENABLED
    ? {
        student: {
          email: 'student@example.com',
          label: 'Student',
          targetRoute: '/student/dashboard',
        },
        authority: {
          email: 'anindya.biswas@institution.edu',
          label: 'Authority',
          targetRoute: '/authority/dashboard',
        },
        admin: {
          email: 'admin@example.com',
          label: 'Admin',
          targetRoute: '/admin/dashboard',
        },
      }
    : ({} as Record<UserRole, { email: string; label: string; targetRoute: string }>);

const DemoRoleSwitcherPanel: React.FC = () => {
  const { userRole, switchRole, user, login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [expanded, setExpanded] = useState(false);
  const [switching, setSwitching] = useState<UserRole | null>(null);

  const handleSwitch = async (role: UserRole) => {
    const target = ROLE_DEMO_MAP[role];
    if (!target) return;
    setSwitching(role);
    try {
      const res = await api.post('/auth/login', {
        email: target.email,
        password: 'password123',
      });
      if (res.data?.access_token) {
        await login(res.data.access_token, role);
      } else {
        switchRole(role);
      }
      setExpanded(false);
      window.location.assign(target.targetRoute);
    } catch {
      switchRole(role);
      setExpanded(false);
      toast.info(`Switched local session role to ${target.label}.`);
      navigate(target.targetRoute, { replace: true });
    } finally {
      setSwitching(null);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end">
      {expanded && (
        <div className="mb-2 bg-surface border border-line rounded-panel shadow-overlay p-2 flex flex-col gap-1 min-w-[210px] animate-panel-enter">
          <div className="px-2.5 py-1.5 border-b border-line text-xs text-muted">
            Demo account switcher
          </div>
          {(['student', 'authority', 'admin'] as const).map((role) => {
            const active = userRole === role;
            const Icon =
              role === 'student' ? GraduationCap : role === 'authority' ? ShieldCheck : Scale;
            return (
              <button
                key={role}
                type="button"
                disabled={switching !== null}
                onClick={() => handleSwitch(role)}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-control text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-subtle text-ink font-semibold'
                    : 'text-muted hover:text-ink hover:bg-canvas'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{ROLE_DEMO_MAP[role].label}</span>
                </span>
                {active && <span className="text-[11px] text-student">Active</span>}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-2 px-3 py-2 rounded-control bg-surface border border-line hover:border-line-strong text-xs font-medium text-ink shadow-overlay transition-colors"
      >
        <span className="text-muted">Role:</span>
        <span className="capitalize font-semibold">{userRole || 'student'}</span>
        {user?.name && (
          <span className="hidden sm:inline text-muted truncate max-w-[110px]">
            ({user.name})
          </span>
        )}
        {expanded ? (
          <ChevronDown className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
        )}
      </button>
    </div>
  );
};

export const DemoRoleSwitcher: React.FC = () => {
  if (!IS_DEMO_ENABLED) return null;
  return <DemoRoleSwitcherPanel />;
};
