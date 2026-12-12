import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, X, Search, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getBranding } from '@/lib/branding';
import { cn } from '@/lib/utils';
import { DASHBOARD_LINK, NAV_GROUPS, type NavLink } from '@/lib/nav-links';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import BrandMark from '@/components/BrandMark';
import { BRAND_NAME } from '@/lib/brand';

const SIDEBAR_SCROLL_KEY = 'ai-saas-sidebar-scroll-top';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

export default function Sidebar({ isOpen = false, onClose, collapsed = false, onToggleCollapsed }: SidebarProps) {
  const pathname = usePathname();
  const { user, logout, canAny } = useAuth();
  const navRef = useRef<HTMLElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [navQuery, setNavQuery] = useState('');

  useEffect(() => {
    setNavQuery('');
  }, [pathname]);

  useEffect(() => {
    const focusNavigationSearch = (event: KeyboardEvent) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
      if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || isTyping) return;
      if (window.innerWidth >= 1024 && collapsed) return;
      if (window.innerWidth < 1024 && !isOpen) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', focusNavigationSearch);
    return () => window.removeEventListener('keydown', focusNavigationSearch);
  }, [collapsed, isOpen]);

  useEffect(() => {
    if (isOpen) searchRef.current?.focus({ preventScroll: true });
  }, [isOpen]);

  const keepFocusInMobileDrawer = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!isOpen || event.key !== 'Tab' || window.innerWidth >= 1024) return;
    const focusable = Array.from(asideRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])') ?? [])
      .filter((element) => element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  useEffect(() => {
    getBranding()
      .then((branding) => {
        setLogoUrl(branding.logo_url || null);
        setCompanyName(branding.company_name || null);
      })
      .catch(() => {
        // Roles without branding.view (or a network hiccup) just keep the
        // default wordmark below - not worth surfacing an error for this.
      });
  }, []);

  const toggleCollapsed = () => {
    setNavQuery('');
    onToggleCollapsed?.();
  };

  const visibleDashboardLink = canAny(DASHBOARD_LINK.permissions)
    ? DASHBOARD_LINK
    : null;
  const visibleNavGroups = NAV_GROUPS
    // A link with no permissions is self-service (e.g. account Security): show
    // it to every signed-in user. canAny([]) is false, so it needs this guard.
    .map((group) => ({ ...group, links: group.links.filter((link) => link.permissions.length === 0 || canAny(link.permissions)) }))
    .filter((group) => group.links.length > 0);
  const searchTerm = navQuery.trim().toLowerCase();
  const filteredNavGroups = searchTerm
    ? visibleNavGroups.map((group) => ({
        ...group,
        links: group.links.filter((link) =>
          `${group.label} ${link.label}`.toLowerCase().includes(searchTerm),
        ),
      })).filter((group) => group.links.length > 0)
    : visibleNavGroups;
  const showDashboard = visibleDashboardLink && (!searchTerm || visibleDashboardLink.label.toLowerCase().includes(searchTerm));
  const resultCount = (showDashboard ? 1 : 0) + filteredNavGroups.reduce((count, group) => count + group.links.length, 0);
  const links = [
    ...(visibleDashboardLink ? [visibleDashboardLink] : []),
    ...visibleNavGroups.flatMap((group) => group.links),
  ];

  // Exactly one link is highlighted: the most specific one whose path the
  // current URL falls under. A plain `startsWith` lit up every ancestor too,
  // so visiting /guards/compliance highlighted both "Guards" and "Guard
  // Compliance" (and /clients/insurance would light up "Clients"). Picking the
  // longest matching href leaves only the deepest match active.
  const activeHref = links.reduce<string | null>((best, link) => {
    const matches =
      pathname === link.href || pathname.startsWith(`${link.href}/`);
    if (!matches) return best;
    if (!best || link.href.length > best.length) return link.href;
    return best;
  }, null);

  const saveScrollPosition = () => {
    if (typeof window === 'undefined' || !navRef.current) return;
    sessionStorage.setItem(SIDEBAR_SCROLL_KEY, String(navRef.current.scrollTop));
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const restoreScroll = () => {
      const storedScrollTop = sessionStorage.getItem(SIDEBAR_SCROLL_KEY);
      const nextScrollTop = storedScrollTop ? Number(storedScrollTop) : 0;

      if (navRef.current && Number.isFinite(nextScrollTop)) {
        navRef.current.scrollTop = nextScrollTop;
      }
    };

    const frame = window.requestAnimationFrame(restoreScroll);
    return () => window.cancelAnimationFrame(frame);
  }, [links.length, pathname]);

  const renderLink = (link: NavLink) => {
    const isActive = link.href === activeHref;
    const Icon = link.icon;
    const linkEl = (
      <Link
        key={link.href}
        href={link.href}
        onClick={() => {
          saveScrollPosition();
          onClose?.();
        }}
        aria-current={isActive ? 'page' : undefined}
        aria-label={collapsed ? link.label : undefined}
        className={cn(
          'group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm transition-[color,background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary motion-reduce:transition-none',
          collapsed && 'lg:justify-center lg:px-2',
          isActive
            ? 'bg-primary/10 font-semibold text-primary shadow-[inset_0_0_0_1px_rgba(224,34,31,0.10)]'
            : 'font-medium text-muted-foreground hover:translate-x-0.5 hover:bg-black/[0.03] hover:text-foreground motion-reduce:hover:translate-x-0',
        )}
      >
        {isActive && (
          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary animate-in fade-in-0 slide-in-from-left-1" aria-hidden="true" />
        )}
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors', isActive ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground group-hover:bg-muted group-hover:text-foreground')}>
          <Icon size={18} aria-hidden="true" />
        </span>
        <span className={cn('truncate', collapsed && 'lg:hidden')}>{link.label}</span>
      </Link>
    );

    // On the collapsed desktop rail the label is hidden, so a hover tooltip is
    // the only way to read a destination. Uses the shared styled Tooltip (same
    // as the collapse button below) rather than the browser's slow, unstyled
    // native title. Guarded to the lg rail so it never doubles up with the
    // always-visible labels in the mobile drawer.
    if (collapsed) {
      return (
        <Tooltip key={link.href}>
          <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
          <TooltipContent side="right" className="hidden lg:block">
            {link.label}
          </TooltipContent>
        </Tooltip>
      );
    }

    return linkEl;
  };

  return (
    <aside
      ref={asideRef}
      id="workspace-navigation"
      role={isOpen ? 'dialog' : undefined}
      aria-modal={isOpen ? true : undefined}
      aria-label="Workspace navigation"
      onKeyDown={keepFocusInMobileDrawer}
      className={cn(
        'fixed left-0 top-0 z-50 flex h-dvh w-[min(18rem,calc(100vw-1.5rem))] flex-col border-r border-border bg-card transition-[transform,width] duration-200 lg:translate-x-0',
        collapsed ? 'lg:w-[4.5rem]' : 'lg:w-64',
        isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible',
      )}
    >
      <div className={cn('flex items-start justify-between gap-4 px-4 pb-3 pt-4 sm:px-5 sm:pt-5', collapsed && 'lg:justify-center lg:px-3')}>
        {/* Collapsed rail has no room for the lockup, so show a square icon:
            the tenant's own logo where one is set, otherwise the AegisLead mark. */}
        {collapsed && (
          <Link href="/" className="hidden lg:block" aria-label={companyName || BRAND_NAME}>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={companyName || user?.tenantName || 'Company logo'}
                className="h-8 w-8 object-contain"
              />
            ) : (
              <BrandMark size="sm" showWordmark={false} />
            )}
          </Link>
        )}
        {/* flex-1 lets this claim the header's free width, so the logo is sized
            by the sidebar rather than by a `truncate` paragraph that
            contributes no intrinsic width of its own. */}
        <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
          {logoUrl ? (
            /* A tenant's own logo was capped at h-8 (32px tall). Most uploads
               are wide lockups rather than square marks, so a 32px cap left
               them rendering at well under half the sidebar's width -- small
               enough to read as an afterthought next to the company name
               beneath. Sized by width instead, with a height ceiling, so a
               wide lockup fills the space and a tall or square mark still
               cannot push the header out of shape. */
            <img
              src={logoUrl}
              alt={companyName || user?.tenantName || 'Company logo'}
              className="max-h-14 w-full object-contain object-left"
            />
          ) : (
            <BrandMark
              variant="lockup"
              lockupWidth={208}
              className="h-auto w-full"
            />
          )}
          {/* The tenant name sits between the brand lockup (which already
              carries its own tagline) and the nav. A clear gap above, plus a
              hairline divider, keeps it from reading as crammed under the logo
              while staying visually distinct from the first menu item below. */}
          <p className="mt-3 truncate border-t border-border pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {companyName || user?.tenantName || 'Management'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-black/[0.04] hover:text-foreground lg:hidden"
          aria-label="Close navigation"
        >
          <X size={20} />
        </button>
      </div>

      <div className={cn('px-3 pb-2', collapsed && 'lg:hidden')}>
        <div className="relative">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchRef}
            type="search"
            value={navQuery}
            onChange={(event) => setNavQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && navQuery) {
                setNavQuery('');
                event.preventDefault();
              }
            }}
            placeholder="Find a page…"
            aria-label="Filter navigation"
            className="h-11 w-full rounded-lg border border-border bg-background pl-9 pr-10 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/50"
          />
          {navQuery && (
            <button
              type="button"
              onClick={() => { setNavQuery(''); searchRef.current?.focus(); }}
              aria-label="Clear navigation search"
              className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {!searchTerm && <p className="hidden px-1 pt-1.5 text-[11px] text-muted-foreground lg:block">Press / to find a page</p>}
        {searchTerm && (
          <p className="px-1 pt-2 text-xs text-muted-foreground" role="status" aria-live="polite">
            {resultCount} {resultCount === 1 ? 'page' : 'pages'} found
          </p>
        )}
      </div>

      <nav
        ref={navRef}
        onScroll={saveScrollPosition}
        className="sidebar-scroll flex-1 space-y-1 overflow-y-auto px-3 py-2"
      >
        {showDashboard && visibleDashboardLink && (
          <div className="mb-2">
            {renderLink(visibleDashboardLink)}
          </div>
        )}

        {filteredNavGroups.map((group) => (
          <div key={group.label} className="mb-2">
            <p className={cn(
              'px-3 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground',
              collapsed && 'lg:hidden',
            )}>
              {group.label}
            </p>
            <div className="space-y-0.5">{group.links.map(renderLink)}</div>
          </div>
        ))}
        {searchTerm && !showDashboard && filteredNavGroups.length === 0 && (
          <div className="px-3 py-6 text-center">
            <p className="text-sm font-medium text-foreground">No matching pages</p>
            <p className="mt-1 text-xs text-muted-foreground">Try a different name or section.</p>
            <button type="button" onClick={() => { setNavQuery(''); searchRef.current?.focus(); }} className="mt-3 min-h-10 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/8 focus-visible:outline-2 focus-visible:outline-primary">Clear search</button>
          </div>
        )}
      </nav>

      <div className="hidden border-t border-border p-2 lg:block">
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggleCollapsed}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold text-muted-foreground transition hover:bg-black/[0.03] hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen size={17} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand sidebar</TooltipContent>
          </Tooltip>
        ) : (
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold text-muted-foreground transition hover:bg-black/[0.03] hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={17} />
            <span>Collapse</span>
          </button>
        )}
      </div>

      <div className="mt-auto border-t border-border p-3">
        <div className={cn('mb-1 flex items-center gap-3 rounded-lg px-2 py-2', collapsed && 'lg:justify-center')}>
          {/* On the collapsed rail the name and role are hidden, so the avatar
              is all that is left - a hover tooltip (same styled one as the nav
              links) is the only way to confirm who is signed in. */}
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary ring-1 ring-inset ring-primary/15">
                  {user?.name?.charAt(0) || 'U'}
                </div>
              </TooltipTrigger>
              <TooltipContent side="right" className="hidden lg:block">
                {user?.name}
                {user?.role ? ` · ${user.role}` : ''}
              </TooltipContent>
            </Tooltip>
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary ring-1 ring-inset ring-primary/15">
              {user?.name?.charAt(0) || 'U'}
            </div>
          )}
          <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
            <p className="truncate text-sm font-semibold text-foreground" title={user?.name || undefined}>{user?.name}</p>
            <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {user?.role}
            </span>
          </div>
        </div>
        {(() => {
          const logoutButton = (
            <button
              onClick={logout}
              aria-label="Logout"
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium text-error transition-colors hover:bg-error-wash active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100',
                collapsed && 'lg:justify-center',
              )}
            >
              <LogOut size={18} />
              <span className={cn(collapsed && 'lg:hidden')}>Logout</span>
            </button>
          );
          // Same styled tooltip as the collapsed nav links, instead of the
          // browser's slow native title. Guarded to the lg rail so it never
          // doubles up with the visible label in the mobile drawer.
          return collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>{logoutButton}</TooltipTrigger>
              <TooltipContent side="right" className="hidden lg:block">
                Logout
              </TooltipContent>
            </Tooltip>
          ) : (
            logoutButton
          );
        })()}
      </div>
    </aside>
  );
}
