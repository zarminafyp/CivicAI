import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  CopyCheck,
  Cpu,
  Eye,
  FileBarChart2,
  FilePlus2,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogIn,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  SearchCheck,
  Settings,
  UserCheck,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { type ComponentType, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { BrandMark, StatusBadge } from '@/components/common';
import type { UserRole } from '@/types';
import { cn } from '@/utils';

interface PreviewNavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
}

const PREVIEW_NAV: Record<UserRole, PreviewNavItem[]> = {
  citizen: [
    { to: '/preview/citizen/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/preview/citizen/submit-complaint', label: 'Submit Complaint', icon: FilePlus2 },
    { to: '/preview/citizen/my-complaints', label: 'My Complaints', icon: ClipboardList },
    { to: '/preview/citizen/tracking', label: 'Tracking Timeline', icon: SearchCheck },
    { to: '/preview/citizen/profile', label: 'Profile', icon: UserCog },
  ],
  officer: [
    { to: '/preview/officer/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/preview/officer/assigned-complaints', label: 'Assigned Cases', icon: ClipboardList },
    { to: '/preview/officer/pending', label: 'Pending Review', icon: Clock },
    { to: '/preview/officer/in-progress', label: 'In Progress', icon: Wrench },
    { to: '/preview/officer/duplicate-review', label: 'Duplicate Review', icon: CopyCheck },
    { to: '/preview/officer/resolved', label: 'Resolved Cases', icon: CheckCircle2 },
    { to: '/preview/officer/profile', label: 'Profile', icon: UserCog },
    { to: '/preview/officer/settings', label: 'Settings', icon: Settings },
  ],
  admin: [
    { to: '/preview/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/preview/admin/complaints', label: 'Complaints', icon: FolderKanban },
    { to: '/preview/admin/users', label: 'Users', icon: Users },
    { to: '/preview/admin/officers', label: 'Officers', icon: UserCheck },
    { to: '/preview/admin/departments', label: 'Departments', icon: Building2 },
    { to: '/preview/admin/ai-intelligence', label: 'AI Intelligence', icon: Cpu },
    { to: '/preview/admin/duplicate-review', label: 'Duplicate Review', icon: CopyCheck },
    { to: '/preview/admin/hotspots', label: 'Hotspot Map', icon: MapPin },
    { to: '/preview/admin/reports', label: 'Reports', icon: FileBarChart2 },
    { to: '/preview/admin/settings', label: 'Settings', icon: Settings },
  ],
};

const ROLE_LABELS: Record<UserRole, string> = {
  citizen: 'Citizen Portal Preview',
  officer: 'Officer Portal Preview',
  admin: 'Admin Portal Preview',
};

export function PreviewDashboardLayout({ role }: { role: UserRole }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const navItems = PREVIEW_NAV[role];

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col border-r border-civic-border bg-civic-bg-secondary text-civic-text">
      <div className="flex h-16 items-center justify-between border-b border-civic-border px-4">
        <Link to="/" onClick={() => setMobileOpen(false)} className="min-w-0">
          <BrandMark showTagline={!isCompact} />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close preview menu"
          className="cursor-pointer rounded-lg p-1.5 text-civic-muted hover:bg-civic-card lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {!isCompact && (
        <div className="border-b border-civic-border px-4 py-3.5">
          <StatusBadge label="Visual Demo Only" tone="champagne" dot />
          <p className="mt-2 truncate font-display text-sm font-bold text-civic-text">
            {ROLE_LABELS[role]}
          </p>
          <p className="truncate text-[11px] text-civic-muted">Sample illustrative dataset</p>
        </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3.5" aria-label="Preview Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              title={isCompact ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all',
                  isCompact && 'justify-center px-2',
                  isActive
                    ? 'border border-civic-teal/55 bg-civic-teal/25 text-civic-text shadow-xs'
                    : 'text-civic-muted hover:bg-civic-card hover:text-civic-text',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0 text-civic-teal-muted" aria-hidden="true" />
              {!isCompact && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-1.5 border-t border-civic-border p-3">
        <Link
          to="/login"
          className={cn(
            'flex items-center gap-2.5 rounded-xl border border-civic-border bg-civic-card px-3 py-2 text-xs font-semibold text-civic-champagne transition-colors hover:border-civic-champagne',
            isCompact && 'justify-center px-2',
          )}
        >
          <LogIn className="h-4 w-4 shrink-0" />
          {!isCompact && <span>Real Auth Sign In</span>}
        </Link>
        <Link
          to="/"
          className={cn(
            'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-civic-muted transition-colors hover:bg-civic-card hover:text-civic-text',
            isCompact && 'justify-center px-2',
          )}
        >
          <Home className="h-4 w-4 shrink-0" />
          {!isCompact && <span>Back to Public Site</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-civic-bg text-civic-text">
      {/* Collapsible Desktop Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 76 : 256 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="hidden shrink-0 lg:block"
      >
        {renderSidebarContent(collapsed)}
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-civic-bg/80 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ duration: 0.22 }}
              className="relative z-10 w-68 max-w-[85vw]"
            >
              {renderSidebarContent(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar with Role Preview Switcher */}
        <header className="sticky top-0 z-30 border-b border-civic-border bg-civic-bg-secondary/95 backdrop-blur-md">
          <div className="flex h-15 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open preview navigation"
                className="cursor-pointer rounded-lg border border-civic-border bg-civic-card p-2 text-civic-text lg:hidden"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden cursor-pointer rounded-lg border border-civic-border bg-civic-card p-2 text-civic-muted transition-colors hover:border-civic-teal hover:text-civic-text lg:inline-flex"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
              <span className="font-display text-sm font-bold text-civic-text">
                {ROLE_LABELS[role]}
              </span>
              <StatusBadge label="Sample Data" tone="burgundy" />
            </div>

            {/* Quick Switch Between the 3 Previews */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'citizen', label: 'Citizen', to: '/preview/citizen/dashboard' },
                  { id: 'officer', label: 'Officer', to: '/preview/officer/dashboard' },
                  { id: 'admin', label: 'Admin', to: '/preview/admin/dashboard' },
                ] as const
              ).map((item) => (
                <Link
                  key={item.id}
                  to={item.to}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors',
                    role === item.id
                      ? 'border-civic-champagne bg-civic-champagne/20 text-civic-champagne'
                      : 'border-civic-border bg-civic-card text-civic-muted hover:text-civic-text',
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-civic-burgundy/40 bg-civic-deep-red/30 px-4 py-1.5 text-[11px] text-[#F5D6DA] sm:px-6 lg:px-8">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 shrink-0 text-civic-champagne" aria-hidden="true" />
              <span>
                <strong>Visual Design Preview Only:</strong> Displays illustrative demonstration data and does not grant real authenticated access or write to FastAPI.
              </span>
            </span>
            <Link to="/login" className="font-semibold text-civic-champagne hover:underline">
              Authenticate Live Account &rarr;
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
