import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, FolderKanban, Bell, User, PlusCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationService } from '../services/notificationService';
import { PortalShell, PortalNavItem } from './PortalShell';

interface LayoutProps {
  children: React.ReactNode;
  userRoleLabel?: string;
}

const Layout: React.FC<LayoutProps> = ({
  children,
  userRoleLabel = 'Student Portal',
}) => {
  const location = useLocation();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(() =>
    NotificationService.getUnreadCount('student', user?.id)
  );

  useEffect(() => {
    let cancelled = false;
    NotificationService.getAllAsync()
      .then((items) => {
        if (!cancelled) {
          setUnreadCount(items.filter((n) => !n.read).length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [location.pathname, user?.id]);

  const navItems: PortalNavItem[] = [
    { icon: LayoutDashboard, label: 'Dashboard', to: '/student/dashboard' },
    { icon: FolderKanban, label: 'My Grievances', to: '/student/grievances' },
    { icon: Bell, label: 'Notifications', to: '/student/notifications', badgeCount: unreadCount },
    { icon: User, label: 'Profile & Settings', to: '/student/profile' },
  ];

  return (
    <PortalShell
      tone="student"
      portalLabel={userRoleLabel}
      navItems={navItems}
      homeRoute="/student/dashboard"
      notificationsRoute="/student/notifications"
      profileRoute="/student/profile"
      profileLinkLabel="Profile & Settings"
      secondaryAccountLink={{ label: 'My Grievances', to: '/student/grievances' }}
      unreadCount={unreadCount}
      sidebarAction={
        <Link
          to="/student/submit"
          className="w-full inline-flex items-center justify-center gap-2 rounded-control bg-student hover:bg-student-hover text-surface text-sm font-medium py-2.5 px-3 transition-colors"
        >
          <PlusCircle className="w-4 h-4" aria-hidden="true" />
          <span>File a grievance</span>
        </Link>
      }
    >
      {children}
    </PortalShell>
  );
};

export default Layout;
