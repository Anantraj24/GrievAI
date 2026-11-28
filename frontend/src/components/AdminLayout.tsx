import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BarChart3,
  Radar,
  GitMerge,
  Building2,
  Tags,
  Users,
  Clock,
  ScrollText,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationService } from '../services/notificationService';
import { PortalShell, PortalNavItem } from './PortalShell';

interface AdminLayoutProps {
  children: React.ReactNode;
}

const adminNavItems: PortalNavItem[] = [
  { icon: LayoutDashboard, label: 'Overview', to: '/admin/dashboard' },
  { icon: BarChart3, label: 'Analytics', to: '/admin/analytics' },
  { icon: Radar, label: 'Pattern Insights', to: '/admin/insights' },
  { icon: GitMerge, label: 'Issue Clusters', to: '/admin/issues' },
  { icon: Building2, label: 'Departments', to: '/admin/departments' },
  { icon: Tags, label: 'Categories', to: '/admin/categories' },
  { icon: Users, label: 'Users', to: '/admin/users' },
  { icon: Clock, label: 'SLA Policies', to: '/admin/sla' },
  { icon: ScrollText, label: 'Audit Logs', to: '/admin/audit-logs' },
  { icon: Settings, label: 'System Settings', to: '/admin/settings' },
];

const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const location = useLocation();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(() =>
    NotificationService.getUnreadCount('admin', user?.id)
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

  return (
    <PortalShell
      tone="admin"
      portalLabel="Ombudsman Admin"
      navItems={adminNavItems}
      homeRoute="/admin/dashboard"
      profileRoute="/admin/settings"
      profileLinkLabel="System Settings"
      secondaryAccountLink={{ label: 'Audit Logs', to: '/admin/audit-logs' }}
      unreadCount={unreadCount}
    >
      {children}
    </PortalShell>
  );
};

export default AdminLayout;
