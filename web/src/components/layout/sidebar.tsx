'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard, FolderKanban, Video, CheckSquare, BarChart3,
  Building2, FileText, MessageSquare, Download, Users, Shield,
  Activity, LogOut, Menu, X, Stamp, Camera, ChevronDown,
} from 'lucide-react';
import { cn, ROLE_LABELS } from '@/lib/utils';
import { canAccessNav, canApprove } from '@/lib/permissions';
import { LocalEngineBanner } from '@/components/local-engine/local-engine-banner';
import type { UserRole } from '@prisma/client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';

type BadgeKey = 'review' | 'approval';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badgeKey?: BadgeKey;
  engineerOnly?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
  /** Always visible — not collapsible */
  pinned?: boolean;
};

const navGroups: NavGroup[] = [
  {
    label: 'Overview',
    pinned: true,
    items: [{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Studies & counts',
    pinned: true,
    items: [
      { href: '/projects', label: 'Projects', icon: FolderKanban },
      { href: '/videos', label: 'Videos', icon: Video },
      { href: '/field/capture', label: 'Field capture', icon: Camera },
    ],
  },
  {
    label: 'Quality review',
    pinned: true,
    items: [
      { href: '/review', label: 'QA review', icon: CheckSquare, badgeKey: 'review' },
      {
        href: '/review?tab=approval',
        label: 'Engineer approval',
        icon: Stamp,
        badgeKey: 'approval',
        engineerOnly: true,
      },
    ],
  },
  {
    label: 'Reports & export',
    items: [
      { href: '/charts', label: 'Charts', icon: BarChart3 },
      { href: '/reports', label: 'Reports', icon: FileText },
      { href: '/comments', label: 'Comment response', icon: MessageSquare },
      { href: '/exports', label: 'Output packages', icon: Download },
    ],
  },
  {
    label: 'Reference',
    items: [
      { href: '/municipalities', label: 'Municipalities', icon: Building2 },
      { href: '/benchmark', label: 'Accuracy benchmark', icon: Activity },
    ],
  },
  {
    label: 'Organization',
    items: [
      { href: '/team', label: 'Team & settings', icon: Users },
      { href: '/audit', label: 'Audit trail', icon: Shield },
    ],
  },
];

function filterNavGroups(role: UserRole): NavGroup[] {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.engineerOnly && !canApprove(role)) return false;
        return canAccessNav(item.href.split('?')[0], role);
      }),
    }))
    .filter((group) => group.items.length > 0);
}

function isItemActive(
  item: NavItem,
  pathname: string,
  tab: string | null
) {
  const baseHref = item.href.split('?')[0];
  const isApprovalTab = item.href.includes('tab=approval');
  return pathname.startsWith(baseHref) && (
    isApprovalTab ? tab === 'approval' : tab !== 'approval'
  );
}

function groupHasActiveItem(
  group: NavGroup,
  pathname: string,
  tab: string | null
) {
  return group.items.some((item) => isItemActive(item, pathname, tab));
}

export function Sidebar({ user }: { user: { name: string; role: string; email: string } }) {
  return (
    <Suspense fallback={
      <aside className="fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-primary-900 -translate-x-full lg:translate-x-0" />
    }>
      <SidebarNav user={user} />
    </Suspense>
  );
}

function NavLink({
  item,
  active,
  count,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  count: number;
  onNavigate: () => void;
}) {
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        className={cn(
          'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors',
          active
            ? 'bg-primary-700 text-white shadow-sm'
            : 'text-primary-100 hover:bg-primary-800/80'
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon className="h-4 w-4 shrink-0 opacity-90" />
          <span className="truncate">{item.label}</span>
        </span>
        {count > 0 && (
          <span className={cn(
            'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none',
            active ? 'bg-white text-primary-900' : 'bg-primary-600 text-white'
          )}>
            {count}
          </span>
        )}
      </Link>
    </li>
  );
}

function SidebarNav({ user }: { user: { name: string; role: string; email: string } }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [badges, setBadges] = useState({ review: 0, approval: 0 });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const role = user.role as UserRole;
  const tab = searchParams.get('tab');
  const visibleGroups = useMemo(() => filterNavGroups(role), [role]);
  const pinnedGroups = useMemo(() => visibleGroups.filter((g) => g.pinned), [visibleGroups]);
  const collapsibleGroups = useMemo(() => visibleGroups.filter((g) => !g.pinned), [visibleGroups]);

  useEffect(() => {
    fetch('/api/dashboard')
      .then((r) => r.json())
      .then((d) => {
        if (d?.stats) {
          setBadges({
            review: d.stats.pendingReview ?? 0,
            approval: d.stats.awaitingApproval ?? 0,
          });
        }
      })
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const group of collapsibleGroups) {
        if (groupHasActiveItem(group, pathname, tab)) {
          next[group.label] = true;
        }
      }
      return next;
    });
  }, [pathname, tab, collapsibleGroups]);

  function toggleGroup(label: string) {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  function renderItems(items: NavItem[]) {
    return (
      <ul className="space-y-0.5">
        {items.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            active={isItemActive(item, pathname, tab)}
            count={item.badgeKey ? badges[item.badgeKey] : 0}
            onNavigate={() => setMobileOpen(false)}
          />
        ))}
      </ul>
    );
  }

  const content = (
    <>
      <div className="hidden border-b border-primary-800 px-5 py-4 lg:block">
        <h1 className="text-base font-bold text-white">TrafficFlow AI</h1>
        <p className="text-[11px] text-primary-300">Engineer-verified counts</p>
      </div>

      <nav className="sidebar-scroll flex-1 overflow-y-auto overscroll-contain px-3 py-3">
        {pinnedGroups.map((group, groupIndex) => (
          <div key={group.label} className={cn(groupIndex > 0 && 'mt-4 border-t border-primary-800 pt-3')}>
            <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-primary-400">
              {group.label}
            </p>
            {renderItems(group.items)}
          </div>
        ))}

        {collapsibleGroups.length > 0 && (
          <div className="mt-4 border-t border-primary-800 pt-3">
            {collapsibleGroups.map((group) => {
              const open = openGroups[group.label] ?? false;
              const activeInside = groupHasActiveItem(group, pathname, tab);

              return (
                <div key={group.label} className="mb-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.label)}
                    aria-expanded={open}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider transition-colors',
                      activeInside
                        ? 'text-primary-200'
                        : 'text-primary-400 hover:bg-primary-800/50 hover:text-primary-300'
                    )}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
                        open ? 'rotate-0' : '-rotate-90'
                      )}
                    />
                  </button>
                  {open && <div className="mt-0.5">{renderItems(group.items)}</div>}
                </div>
              );
            })}
          </div>
        )}
      </nav>

      <div className="border-t border-primary-800 p-3">
        <div className="mb-2 rounded-lg bg-primary-800/60 px-3 py-2">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="text-[11px] text-primary-300">{ROLE_LABELS[user.role] ?? user.role}</p>
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-primary-100 hover:bg-primary-800"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </>
  );

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center gap-3 border-b border-primary-800 bg-primary-900 px-4 lg:hidden">
        <button
          type="button"
          className="rounded-lg p-2 text-white hover:bg-primary-800"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">TrafficFlow AI</p>
          <p className="truncate text-[10px] text-primary-300">Engineer-verified counts</p>
        </div>
      </header>

      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          aria-label="Close menu"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-primary-900 shadow-xl transition-transform duration-200 ease-out lg:translate-x-0 lg:shadow-none',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {content}
      </aside>
    </>
  );
}

export function AppShell({ user, children }: { user: { name: string; role: string; email: string }; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar user={user} />
      <main className="lg:pl-64">
        <div className="max-lg:pt-14">
          <LocalEngineBanner userRole={user.role} />
          <div className="p-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
