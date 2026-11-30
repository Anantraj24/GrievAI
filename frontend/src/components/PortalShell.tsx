import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  Bell,
  LogOut,
  ChevronDown,
  User as UserIcon,
  FolderOpen,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './ui/Avatar';
import { DemoRoleSwitcher } from './common/DemoRoleSwitcher';
import { PortalTone } from './ui/Button';

export interface PortalNavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  badgeCount?: number;
}

interface PortalShellProps {
  tone: PortalTone;
  portalLabel: string;
  navItems: PortalNavItem[];
  homeRoute: string;
  notificationsRoute?: string;
  profileRoute?: string;
  profileLinkLabel?: string;
  secondaryAccountLink?: { label: string; to: string };
  unreadCount?: number;
  sidebarAction?: React.ReactNode;
  children: React.ReactNode;
}

const activeNavClasses: Record<PortalTone, string> = {
  student: 'bg-student-tint text-student font-semibold border-l-2 border-l-student',
  authority: 'bg-authority-tint text-authority font-semibold border-l-2 border-l-authority',
  admin: 'bg-admin-tint text-admin font-semibold border-l-2 border-l-admin',
};

const logoBgClasses: Record<PortalTone, string> = {
  student: 'bg-student text-surface',
  authority: 'bg-authority text-surface',
  admin: 'bg-admin text-surface',
};

const badgeClasses: Record<PortalTone, string> = {
  student: 'bg-student text-surface',
  authority: 'bg-authority text-surface',
  admin: 'bg-admin text-surface',
};

export const PortalShell: React.FC<PortalShellProps> = ({
  tone,
  portalLabel,
  navItems,
  homeRoute,
  notificationsRoute,
  profileRoute,
  profileLinkLabel = 'Account settings',
  secondaryAccountLink,
  unreadCount = 0,
  sidebarAction,
  children,
}) => {
  const location = useLocation();
  const { user, logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const mobileCloseBtnRef = useRef<HTMLButtonElement>(null);

  const isNavActive = (to: string) => {
    if (to === homeRoute) return location.pathname === to;
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
        setShowProfileMenu(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  useEffect(() => {
    if (isMobileMenuOpen) {
      mobileCloseBtnRef.current?.focus();
    }
  }, [isMobileMenuOpen]);

  const renderSidebarContent = (onNavigate?: () => void) => (
    <>
      <Link
        to={homeRoute}
        onClick={onNavigate}
        className="flex items-center gap-3 px-2 py-1.5 mb-5 rounded-control hover:bg-subtle/60 transition-colors"
      >
        <div
          className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${logoBgClasses[tone]}`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5 7h14M5 12h9M5 17h14"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="18" cy="12" r="2" fill="currentColor" />
          </svg>
        </div>
        <div className="min-w-0">
          <span className="block text-base font-semibold text-ink tracking-tight leading-tight">
            GrievAI
          </span>
          <span className="block text-xs text-muted truncate">{portalLabel}</span>
        </div>
      </Link>

      <nav aria-label={`${portalLabel} navigation`} className="flex-1 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const active = isNavActive(item.to);
          const Icon = item.icon;
          const badge = item.badgeCount ?? 0;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-control text-sm transition-colors ${
                active
                  ? activeNavClasses[tone]
                  : 'text-muted hover:text-ink hover:bg-subtle/70'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span className="truncate">{item.label}</span>
              </span>
              {badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-tag text-[11px] font-mono font-medium tabular-nums ${badgeClasses[tone]}`}
                >
                  {badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {sidebarAction && <div className="pt-4 mt-4 border-t border-line">{sidebarAction}</div>}

      {user && (
        <div className="mt-4 pt-3 border-t border-line flex items-center justify-between gap-2">
          <Link
            to={profileRoute || homeRoute}
            onClick={onNavigate}
            className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
          >
            <Avatar name={user.name} src={user.avatar} size="sm" tone={tone} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink truncate">{user.name}</p>
              <p className="text-[11px] text-muted truncate">
                {user.studentId ||
                  user.department ||
                  (user.role === 'admin'
                    ? 'Administrator'
                    : user.role === 'authority'
                      ? 'Department Officer'
                      : 'Student Account')}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="text-muted hover:text-status-danger p-2 rounded-control hover:bg-subtle transition-colors shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 bg-surface border-r border-line flex-col p-4 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-ink/40"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`${portalLabel} menu`}
            className="relative flex flex-col w-72 max-w-[85vw] h-full bg-surface border-r border-line p-4 overflow-y-auto z-10 shadow-overlay"
          >
            <div className="flex justify-end mb-1">
              <button
                ref={mobileCloseBtnRef}
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-control text-muted hover:text-ink hover:bg-subtle min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            {renderSidebarContent(() => setIsMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="md:pl-60 flex-1 flex flex-col min-w-0">
        {/* Top Context Bar */}
        <header className="sticky top-0 z-20 h-14 bg-surface border-b border-line px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-2 rounded-control text-muted hover:text-ink hover:bg-subtle min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-xs text-muted min-w-0">
              <span className="font-medium text-ink hidden sm:inline">Institutional Registry</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-ink truncate">{portalLabel}</span>
              {user?.department && (
                <>
                  <span className="hidden lg:inline" aria-hidden="true">/</span>
                  <span className="hidden lg:inline truncate">{user.department}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {notificationsRoute && (
              <Link
                to={notificationsRoute}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                className="relative p-2 rounded-control text-muted hover:text-ink hover:bg-subtle transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-student text-surface text-[10px] font-mono font-medium flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )}

            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setShowProfileMenu((v) => !v)}
                aria-expanded={showProfileMenu}
                aria-haspopup="menu"
                aria-label="Account menu"
                className="flex items-center gap-2 px-2 py-1.5 rounded-control hover:bg-subtle transition-colors min-h-[40px]"
              >
                <Avatar name={user?.name} src={user?.avatar} size="xs" tone={tone} />
                <span className="hidden sm:inline text-xs font-medium text-ink max-w-[140px] truncate">
                  {user?.name || 'Account'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
              </button>

              {showProfileMenu && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 bg-surface border border-line rounded-panel shadow-overlay p-1.5 z-50 animate-panel-enter"
                >
                  <div className="px-3 py-2 border-b border-line mb-1">
                    <p className="text-xs font-semibold text-ink truncate">{user?.name}</p>
                    <p className="text-xs text-muted truncate">{user?.email}</p>
                  </div>
                  {profileRoute && (
                    <Link
                      role="menuitem"
                      to={profileRoute}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-2 px-3 py-2 text-xs text-ink hover:bg-subtle rounded-control transition-colors"
                    >
                      {tone === 'student' ? (
                        <UserIcon className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                      ) : (
                        <Settings className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                      )}
                      <span>{profileLinkLabel}</span>
                    </Link>
                  )}
                  {secondaryAccountLink && (
                    <Link
                      role="menuitem"
                      to={secondaryAccountLink.to}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-2 px-3 py-2 text-xs text-ink hover:bg-subtle rounded-control transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                      <span>{secondaryAccountLink.label}</span>
                    </Link>
                  )}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-status-danger hover:bg-status-danger-bg rounded-control transition-colors mt-1 border-t border-line"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Workspace Viewport */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-20 flex flex-col gap-7 focus:outline-none"
        >
          {children}
        </main>
      </div>

      {(import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true') && (
        <DemoRoleSwitcher />
      )}
    </div>
  );
};
