'use client';

import React, { Suspense, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import Sidebar from '@/components/Sidebar';
import { useAuth, type User } from '@/context/AuthContext';
import { getBranding } from '@/lib/branding';
import BrandMark from '@/components/BrandMark';
import { BRAND_NAME } from '@/lib/brand';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, Search, LogOut, ChevronDown, Loader2, ShieldCheck } from 'lucide-react';
import ModuleLockedState from '@/components/ModuleLockedState';
import PlanActionDialog from '@/components/PlanActionDialog';
import PlanRequiredDialog from '@/components/PlanRequiredDialog';
import ModuleWelcomeDialog from '@/components/ModuleWelcomeDialog';
import {
  ServiceModuleKey,
  isRouteAllowedWithoutPlan,
  serviceForPath,
} from '@/lib/entitlements';
import { DASHBOARD_LINK, NAV_GROUPS } from '@/lib/nav-links';

const CommandPalette = dynamic(() => import('@/components/CommandPalette'));

interface DashboardLayoutProps {
  children: React.ReactNode;
  allowedRoles?: User['role'][];
  requiredPermissions?: string | string[];
  /**
   * The service this page belongs to. When the tenant has not bought it the
   * page renders an explanation instead of redirecting, so a stale bookmark
   * or shared link does not bounce silently to the dashboard.
   */
  requiredModule?: ServiceModuleKey;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function UserMenu() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Account menu"
        className="group flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 transition hover:bg-black/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-95 motion-reduce:active:scale-100"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary ring-1 ring-inset ring-primary/15 transition-shadow group-hover:ring-primary/40">
          {user?.name?.charAt(0) || 'U'}
        </div>
        <span className="hidden max-w-32 truncate text-sm font-semibold text-foreground xl:block">{user?.name}</span>
        <ChevronDown
          size={14}
          className={`text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 top-full z-40 mt-2 w-56 origin-top-right animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 rounded-lg border border-border bg-card p-1.5 shadow-lg">
          <div className="border-b border-border px-2.5 py-2">
            <p className="truncate text-sm font-semibold text-foreground" title={user?.name || undefined}>{user?.name}</p>
            <p className="truncate text-xs text-muted-foreground" title={user?.email || undefined}>{user?.email}</p>
            {user?.role && (
              <span className="mt-1.5 inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {user.role}
              </span>
            )}
          </div>
          <Link
            href="/settings/security"
            onClick={() => setOpen(false)}
            className="mt-1 flex min-h-10 items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
          >
            <ShieldCheck size={15} aria-hidden="true" />
            Account security
          </Link>
          <button
            type="button"
            onClick={logout}
            className="mt-1 flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-medium text-error transition-colors hover:bg-error-wash focus-visible:outline-2 focus-visible:outline-error"
          >
            <LogOut size={15} />
            Logout
          </button>
        </div>
      )}
    </div>
  );
}

const SIDEBAR_COLLAPSED_KEY = 'ai-saas-sidebar-collapsed';

export default function DashboardLayout({ children, allowedRoles, requiredPermissions, requiredModule }: DashboardLayoutProps) {
  const { user, loading, can, canAny, hasModule, hasPlan } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [planAction, setPlanAction] = useState<{ feature: string; service: ServiceModuleKey | null } | null>(null);
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  // Matches the (⌘K | Ctrl+K) binding below. Resolved after mount
  // from the real platform so the hint matches the key the viewer presses,
  // rather than always showing the Mac glyph. Defaults to the Ctrl form so
  // SSR and the first paint agree (no hydration mismatch).
  const [isMac, setIsMac] = useState(false);
  const closeMobileNavigation = () => {
    setSidebarOpen(false);
    window.requestAnimationFrame(() => mobileMenuButton.current?.focus());
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setSidebarCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1');
    setIsMac(/mac|iphone|ipad|ipod/i.test(navigator.userAgent));
  }, []);

  // Keep the shortcut available before the search dialog's code is loaded.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        mobileMenuButton.current?.focus();
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      }
      return next;
    });
  };

  useEffect(() => {
    getBranding()
      .then((branding) => {
        setCompanyName(branding.company_name || null);
        setLogoUrl(branding.logo_url || null);
      })
      .catch(() => {
        // Roles without branding.view just keep the tenant-name fallback below.
      });
  }, []);
  // Preview pages remain navigable without a plan. Their actions are caught
  // below; Prospect Search and the account/billing screens remain usable.
  const planPreview = Boolean(
    user && !hasPlan && !isRouteAllowedWithoutPlan(pathname),
  );

  const moduleLocked = Boolean(user && hasPlan && requiredModule && !hasModule(requiredModule));

  // The one-time welcome for whichever service this route belongs to.
  //
  // Gated on the tenant actually owning it and on the screen being usable:
  // congratulating someone on their "first step" into Guard Tour while they
  // are looking at a locked screen or a plan prompt would be worse than
  // staying quiet. The dialog itself handles the show-once bookkeeping.
  const routeService = serviceForPath(pathname);
  const welcomeModule =
    user && !planPreview && !moduleLocked && routeService && hasModule(routeService)
      ? routeService
      : null;
  const permissionsBlocked = Boolean(user && requiredPermissions && !can(requiredPermissions));
  const isBlocked = Boolean(
    user &&
      !moduleLocked &&
      ((allowedRoles && !allowedRoles.includes(user.role)) || permissionsBlocked),
  );

  const showPlanAction = (label: string) => {
    const page = [DASHBOARD_LINK, ...NAV_GROUPS.flatMap((group) => group.links)]
      .filter((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0]?.label ?? 'this page';
    setPlanAction({ feature: `${label} in ${page}`, service: routeService });
  };

  const onPreviewClick = (event: React.MouseEvent<HTMLElement>) => {
    if (!planPreview || !(event.target instanceof Element)) return;
    const control = event.target.closest('button, a, [role="button"]');
    if (!control || !event.currentTarget.contains(control)) return;
    if (control instanceof HTMLAnchorElement) {
      const destination = new URL(control.href, window.location.href);
      const navPaths = [DASHBOARD_LINK.href, ...NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href))];
      if (destination.origin === window.location.origin && navPaths.includes(destination.pathname) && !destination.search) return;
      if (destination.origin === window.location.origin && isRouteAllowedWithoutPlan(destination.pathname)) return;
    }
    event.preventDefault();
    event.stopPropagation();
    showPlanAction(control.getAttribute('aria-label') || control.textContent?.trim() || 'This feature');
  };

  const onPreviewSubmit = (event: React.FormEvent<HTMLElement>) => {
    if (!planPreview) return;
    event.preventDefault();
    event.stopPropagation();
    showPlanAction('This action');
  };

  const fallbackPath = () => {
    const permissions = new Set(user?.permissions || []);
    if (user?.role === 'client') return '/client/dashboard';
    if (permissions.has('dashboard.view')) return '/';
    if (permissions.has('shifts.view')) return '/shifts';
    if (permissions.has('finance.view')) return '/finance';
    if (permissions.has('invoices.view')) return '/invoices';
    if (permissions.has('leads.view')) return '/leads';
    if (permissions.has('integrations.view')) return '/integrations';
    return '/login';
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!loading && user && isBlocked) {
      router.push(fallbackPath());
    }
  }, [isBlocked, loading, router, user]);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="flex h-dvh w-full flex-col items-center justify-center gap-4 bg-background"
      >
        <BrandMark size="md" showWordmark={false} className="animate-pulse opacity-90 motion-reduce:animate-none" />
        <Loader2 className="animate-spin text-primary motion-reduce:animate-none" size={22} aria-hidden="true" />
        <span className="sr-only">Loading your workspace…</span>
      </div>
    );
  }

  if (!user || isBlocked) return null;

  const firstName = user.name?.split(' ')[0] || user.email;
  const currentPage = [DASHBOARD_LINK, ...NAV_GROUPS.flatMap((group) => group.links)]
    .filter((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.label ?? 'Workspace';
  const currentSection = NAV_GROUPS.find((group) =>
    group.links.some((link) => pathname === link.href || pathname.startsWith(`${link.href}/`)),
  )?.label ?? 'Workspace';
  const isOverview = pathname === '/';
  const mobileQuickLinks = [DASHBOARD_LINK, ...NAV_GROUPS.flatMap((group) => group.links)]
    .filter((link) => ['/', '/shifts', '/incidents', '/emergency-alerts'].includes(link.href))
    .filter((link) => link.permissions.length === 0 || canAny(link.permissions));

  return (
    <div className="min-h-dvh bg-background">
      <a href="#main-content" className="sr-only fixed left-3 top-3 z-[60] rounded-lg bg-card px-4 py-2 font-semibold text-foreground shadow-lg focus:not-sr-only">
        Skip to main content
      </a>
      <div className="lg:hidden">
        {sidebarOpen && (
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
            onClick={closeMobileNavigation}
          />
        )}
        <header className="sticky top-0 z-30 border-b border-border bg-card/95 px-3 py-3 backdrop-blur sm:px-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                ref={mobileMenuButton}
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card text-foreground transition hover:bg-muted active:scale-95 motion-reduce:active:scale-100"
                aria-label="Open navigation"
                aria-controls="workspace-navigation"
                aria-expanded={sidebarOpen}
              >
                <Menu size={22} />
              </button>
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground active:scale-95 motion-reduce:active:scale-100"
                aria-label="Search pages and actions"
              >
                <Search size={20} />
              </button>
            </div>
            <div className="min-w-0 flex-1 text-center">
              <div className="truncate text-sm font-bold text-foreground">{currentPage}</div>
              <div className="truncate text-xs text-muted-foreground">{companyName || user?.tenantName || BRAND_NAME}</div>
            </div>
            <UserMenu />
          </div>
        </header>
      </div>

      <Sidebar
        companyName={companyName}
        logoUrl={logoUrl}
        isOpen={sidebarOpen}
        onClose={closeMobileNavigation}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={toggleSidebarCollapsed}
      />

      <div className={sidebarCollapsed ? 'lg:ml-[4.5rem]' : 'lg:ml-64'}>
        <header className="sticky top-0 z-30 hidden border-b border-border bg-card/80 px-8 py-4 backdrop-blur lg:block">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-6">
            <div className="min-w-0">
              <p className="mb-0.5 truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                {isOverview ? 'Overview' : currentSection}
              </p>
              <h1 className="truncate text-base font-semibold text-foreground">
                {isOverview ? `${greeting()}, ${firstName}` : currentPage}
              </h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-muted-foreground transition hover:border-primary/30 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98] motion-reduce:active:scale-100"
              >
                <Search size={14} />
                <span className="hidden sm:inline">Search pages and actions</span>
                <kbd className="ml-1 hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground shadow-sm sm:inline">
                  {isMac ? '⌘K' : 'Ctrl K'}
                </kbd>
              </button>
              <UserMenu />
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} onClickCapture={onPreviewClick} onSubmitCapture={onPreviewSubmit} className="min-w-0 px-3 py-4 pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none sm:px-6 sm:py-7 sm:pb-[calc(5rem+env(safe-area-inset-bottom))] lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-7xl">
            {moduleLocked && requiredModule ? (
              <ModuleLockedState module={requiredModule} />
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      {mobileQuickLinks.length > 0 && (
        <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-20px_rgba(17,24,39,0.35)] backdrop-blur lg:hidden">
          <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${mobileQuickLinks.length}, minmax(0, 1fr))` }}>
            {mobileQuickLinks.map((link) => {
              const Icon = link.icon;
              const active = pathname === link.href || (link.href !== '/' && pathname.startsWith(`${link.href}/`));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${active ? 'text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className="max-w-full truncate">{link.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {paletteOpen && <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onPlanAction={(feature, href) => setPlanAction({ feature, service: serviceForPath(href) })}
      />}
      <ModuleWelcomeDialog module={welcomeModule} />
      <PlanActionDialog action={planAction} onClose={() => setPlanAction(null)} />
      {/* useSearchParams suspends on statically prerendered pages. */}
      <Suspense fallback={null}>
        <PlanRequiredDialog />
      </Suspense>
    </div>
  );
}
