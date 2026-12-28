import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Building2,
  ClipboardList,
  CopyCheck,
  Cpu,
  FileBarChart2,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  SearchCheck,
  ServerOff,
  ShieldAlert,
  Tags,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { type ComponentType, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BrandMark, StatusBadge } from '@/components/common';
import { useAuth } from '@/hooks';
import { notificationService } from '@/services/api';
import type { UserRole } from '@/types';
import { cn } from '@/utils';

interface SidebarNavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
}

const ROLE_NAV_ITEMS: Record<UserRole, SidebarNavItem[]> = {
  citizen: [
    { to: '/citizen/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/citizen/complaints/new', label: 'Submit Complaint', icon: FilePlus2 },
    { to: '/citizen/complaints', label: 'My Complaints', icon: ClipboardList, end: true },
    { to: '/citizen/track', label: 'Track Complaint', icon: SearchCheck },
    { to: '/citizen/notifications', label: 'Notifications', icon: Bell },
    { to: '/citizen/profile', label: 'Profile & Settings', icon: UserCog },
  ],
  officer: [
    { to: '/officer/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/officer/assigned-complaints', label: 'Assigned Complaints', icon: ClipboardList },
    { to: '/officer/department-complaints', label: 'Department Queue', icon: Building2 },
    { to: '/officer/duplicates', label: 'Duplicate Review', icon: CopyCheck },
    { to: '/officer/notifications', label: 'Notifications', icon: Bell },
    { to: '/officer/profile', label: 'Profile & Settings', icon: UserCog },
  ],
  admin: [
    { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/complaints', label: 'Complaint Management', icon: FolderKanban },
    { to: '/admin/ai-center', label: 'AI Intelligence Center', icon: Cpu },
    { to: '/admin/duplicates', label: 'Duplicate Review', icon: CopyCheck },
    { to: '/admin/analytics', label: 'Hotspot Analytics', icon: MapPin },
    { to: '/admin/escalations', label: 'Priority & Escalations', icon: ShieldAlert },
    { to: '/admin/reports', label: 'Reports & Feedback', icon: FileBarChart2 },
    { to: '/admin/users', label: 'User Management', icon: Users },
    { to: '/admin/officers', label: 'Officer Management', icon: UserCheck },
    { to: '/admin/departments', label: 'Departments', icon: Building2 },
    { to: '/admin/categories', label: 'Categories', icon: Tags },
    { to: '/admin/notifications', label: 'Notifications', icon: Bell },
    { to: '/admin/profile', label: 'Profile & Settings', icon: UserCog },
  ],
};

const PORTAL_TITLE: Record<UserRole, string> = {
  citizen: 'Citizen Portal',
  officer: 'Officer Portal',
  admin: 'Admin Governance Portal',
};

export function DashboardLayout() {
  const { user, logout, backendConfigured } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    if (!backendConfigured || !user) return;
    const refreshUnread = () => {
      notificationService
        .getUnreadCount()
        .then((count) => setUnreadCount(count))
        .catch(() => {
          // Non-blocking unread badge check
        });
    };
    refreshUnread();
    window.addEventListener('civicai:notifications-updated', refreshUnread);
    return () => {
      window.removeEventListener('civicai:notifications-updated', refreshUnread);
    };
  }, [backendConfigured, user]);

  if (!user) return null;

  const navItems = ROLE_NAV_ITEMS[user.role];
  const notificationsPath = `/${user.role}/notifications`;
  const profilePath = `/${user.role}/profile`;

  const handleLogout = () => {
    const role = user.role;
    logout();
    if (role === 'admin') {
      navigate('/admin/login', { replace: true });
    } else if (role === 'officer') {
      navigate('/officer/login', { replace: true });
    } else {
      navigate('/login', { replace: true });
    }
  };

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col border-r border-[#123B32]/12 bg-white/80 text-civic-text shadow-[4px_0_24px_-8px_rgba(18,59,50,0.06)] backdrop-blur-xl">
      <div className="flex h-17 items-center justify-between border-b border-civic-border px-4">
        <Link to="/" onClick={() => setSidebarOpen(false)} className="min-w-0">
          <BrandMark variant="light" showTagline={!isCompact} />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="cursor-pointer rounded-lg p-1.5 text-civic-muted hover:bg-civic-surface lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {!isCompact && (
        <div className="border-b border-civic-border px-5 py-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-civic-copper-light">
            {PORTAL_TITLE[user.role]}
          </p>
          <p className="mt-1 truncate font-display text-sm font-bold text-civic-text">
            {user.full_name}
          </p>
          <p className="truncate text-xs text-civic-muted">{user.email}</p>
        </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Portal Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isNotif = item.to.endsWith('/notifications');
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={isCompact ? item.label : undefined}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-colors',
                  isCompact && 'justify-center px-2',
                  isActive
                    ? 'border border-[#16866A]/25 bg-[#DFEAE0]/85 font-semibold text-[#123B32] shadow-xs backdrop-blur-xs'
                    : 'text-civic-muted hover:bg-[#EFF4EF]/85 hover:text-civic-text',
                )
              }
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon className="h-4 w-4 shrink-0 text-[#16866A]" aria-hidden="true" />
                {!isCompact && <span className="truncate">{item.label}</span>}
              </span>
              {!isCompact && isNotif && unreadCount > 0 && (
                <span className="rounded-full bg-[#C9E76A] px-1.5 py-0.5 text-[10px] font-bold text-[#123B32]">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-civic-border p-3">
        <button
          type="button"
          onClick={handleLogout}
          className={cn(
            'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium text-civic-muted transition-colors hover:bg-civic-surface hover:text-civic-text',
            isCompact && 'justify-center px-2',
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!isCompact && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="civic-ambient-bg flex min-h-screen text-civic-text">
      <motion.aside
        animate={{ width: collapsed ? 76 : 256 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="hidden shrink-0 lg:block"
      >
        {renderSidebarContent(collapsed)}
      </motion.aside>

      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-civic-bg/80 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-72 max-w-[85vw]"
            >
              {renderSidebarContent(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#123B32]/10 bg-white/78 shadow-[0_4px_20px_-6px_rgba(18,59,50,0.06)] backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open portal navigation"
                className="cursor-pointer rounded-lg border border-civic-border bg-civic-surface p-2 text-civic-text hover:border-civic-accent lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden cursor-pointer rounded-lg border border-civic-border bg-civic-surface p-2 text-civic-muted hover:border-civic-accent hover:text-civic-text lg:inline-flex"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
              <div className="flex items-center gap-2.5">
                <span className="font-display text-sm font-bold text-civic-text sm:text-base">
                  {PORTAL_TITLE[user.role]}
                </span>
                <StatusBadge role={user.role} />
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {!backendConfigured && (
                <span className="hidden items-center gap-1.5 rounded-full border border-civic-copper/40 bg-civic-copper/15 px-3 py-1 text-[11px] font-semibold text-civic-copper-light sm:inline-flex">
                  <ServerOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Backend Offline
                </span>
              )}

              <Link
                to={notificationsPath}
                aria-label="Notifications"
                className="relative rounded-lg border border-civic-border bg-civic-surface p-2 text-civic-muted transition-colors hover:border-civic-accent hover:text-civic-text"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-civic-copper" />
                )}
              </Link>

              <Link
                to={profilePath}
                className="flex items-center gap-2 rounded-xl border border-civic-border bg-civic-surface px-3 py-1.5 text-xs font-semibold text-civic-text transition-colors hover:border-civic-accent"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#123B32] text-[11px] font-bold text-[#C9E76A]">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline">{user.full_name}</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
