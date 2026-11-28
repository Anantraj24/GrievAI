import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, ListTodo, BarChart3, Bell, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationService } from '../services/notificationService';
import { PortalShell, PortalNavItem } from './PortalShell';

interface AuthorityLayoutProps {
  children: React.ReactNode;
}

const AuthorityLayout: React.FC<AuthorityLayoutProps> = ({ children }) => {
  const location = useLocation();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(() =>
    NotificationService.getUnreadCount('authority', user?.id)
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
    { icon: LayoutDashboard, label: 'Dashboard', to: '/authority/dashboard' },
    { icon: ListTodo, label: 'Grievance Queue', to: '/authority/queue' },
    { icon: BarChart3, label: 'Analytics', to: '/authority/analytics' },
    { icon: Bell, label: 'Alerts', to: '/authority/notifications', badgeCount: unreadCount },
    { icon: Settings, label: 'Settings', to: '/authority/settings' },
  ];

  return (
    <PortalShell
      tone="authority"
      portalLabel="Authority Desk"
      navItems={navItems}
      homeRoute="/authority/dashboard"
      notificationsRoute="/authority/notifications"
      profileRoute="/authority/settings"
      profileLinkLabel="Authority Settings"
      secondaryAccountLink={{ label: 'Grievance Queue', to: '/authority/queue' }}
      unreadCount={unreadCount}
      sidebarAction={
        <Link
          to="/authority/queue"
          className="w-full inline-flex items-center justify-center gap-2 rounded-control bg-authority hover:bg-authority-hover text-surface text-sm font-medium py-2.5 px-3 transition-colors"
        >
          <ListTodo className="w-4 h-4" aria-hidden="true" />
          <span>Open live queue</span>
        </Link>
      }
    >
      {children}
    </PortalShell>
  );
};

export default AuthorityLayout;
