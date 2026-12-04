'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/context/AuthContext';
import { DashboardSummary, getDashboardSummary, getRecentActivity } from '@/lib/dashboard';
import { getApiErrorMessage } from '@/lib/api-error';
import { DEAL_STAGE_COLORS } from '@/lib/deals';
import { formatEnumLabel, formatDate as fmtDate, formatDateTime } from '@/lib/format';
import TrendAreaChart from '@/components/charts/TrendAreaChart';
import CategoryBarChart from '@/components/charts/CategoryBarChart';
import StatDelta from '@/components/charts/StatDelta';
import GettingStartedCard from '@/components/GettingStartedCard';
import ErrorState from '@/components/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Users,
  Briefcase,
  FileText,
  Clock,
  TrendingUp,
  GitBranch,
  UserPlus,
  Radar,
  FilePlus2,
  Upload,
  PhoneCall,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  UserX,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

interface ActivityItem {
  id: string;
  kind: 'lead' | 'deal' | 'proposal';
  title: string;
  subject: string;
  timestamp: number;
}

const getTimestamp = (value?: string | null) => {
  if (!value) return 0;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const formatRelativeTime = (timestamp: number) => {
  if (!timestamp) return 'recently';

  const elapsedMs = Date.now() - timestamp;
  if (elapsedMs < 60_000) return 'just now';

  const minutes = Math.floor(elapsedMs / 60_000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;

  return fmtDate(timestamp);
};

const formatWeekLabel = (isoDate: string) =>
  new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T00:00:00Z`));

const ACTIVITY_ICON: Record<ActivityItem['kind'], React.ComponentType<{ size?: number; className?: string }>> = {
  lead: UserPlus,
  deal: Briefcase,
  proposal: FileText,
};

const ACTIVITY_BASE_PATH: Record<ActivityItem['kind'], string> = {
  lead: '/leads',
  deal: '/deals',
  proposal: '/proposals',
};

const QUICK_ACTIONS = [
  { href: '/leads?new=1', label: 'Add Lead', detail: 'Grow your pipeline', icon: UserPlus, permissions: ['leads.view', 'leads.create'] },
  { href: '/prospect-search', label: 'Find Prospects', detail: 'Discover opportunities', icon: Radar, permissions: ['prospect_search.view'] },
  { href: '/proposals', label: 'View Proposals', detail: 'Move deals forward', icon: FilePlus2, permissions: ['proposals.view'] },
  { href: '/leads?import=1', label: 'Import Leads', detail: 'Bring contacts in', icon: Upload, permissions: ['leads.view', 'leads.create'] },
  { href: '/sales-calls', label: 'Review Calls', detail: 'Stay in touch', icon: PhoneCall, permissions: ['deals.view'] },
];

// Real-data insight copy, derived entirely from the same deltaPct/count
// figures the KPI cards already show - not an AI-generated sentence, so
// this is labeled "Insights" rather than "AI Insights". Only speaks up when
// there's an honest, real signal worth surfacing (a real move up/down, or a
// real 0-lead week) - stays silent rather than inventing filler otherwise.
function buildInsights(summary: DashboardSummary | null) {
  if (!summary) return [];
  const insights: { icon: 'up' | 'down'; text: string }[] = [];

  if (summary.leads.deltaPct !== null && Math.abs(summary.leads.deltaPct) >= 1) {
    const up = summary.leads.deltaPct > 0;
    insights.push({
      icon: up ? 'up' : 'down',
      text: `Leads are trending ${up ? 'up' : 'down'} ${Math.abs(summary.leads.deltaPct)}% vs. the prior 7 days.`,
    });
  }
  if (summary.deals.deltaPct !== null && Math.abs(summary.deals.deltaPct) >= 1) {
    const up = summary.deals.deltaPct > 0;
    insights.push({
      icon: up ? 'up' : 'down',
      text: `Active deals are ${up ? 'up' : 'down'} ${Math.abs(summary.deals.deltaPct)}% week over week.`,
    });
  }
  if (summary.proposals.deltaPct !== null && Math.abs(summary.proposals.deltaPct) >= 1) {
    const up = summary.proposals.deltaPct > 0;
    insights.push({
      icon: up ? 'up' : 'down',
      text: `Proposal activity is ${up ? 'up' : 'down'} ${Math.abs(summary.proposals.deltaPct)}% vs. last week.`,
    });
  }
  return insights.slice(0, 2);
}

export default function DashboardPage() {
  const { user, hasModule, can } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summaryLoaded, setSummaryLoaded] = useState(false);
  const [activityLoaded, setActivityLoaded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [trendRange, setTrendRange] = useState<4 | 8>(8);
  const [activityKind, setActivityKind] = useState<'all' | ActivityItem['kind']>('all');

  useEffect(() => {
    const fetchDashboard = async () => {
      setLoading(true);
      setError('');
      try {
        const [summaryRes, activityRes] = await Promise.allSettled([
          getDashboardSummary(),
          getRecentActivity(),
        ]);

        if (summaryRes.status === 'fulfilled') {
          setSummary(summaryRes.value);
          setSummaryLoaded(true);
        } else {
          setSummaryLoaded(false);
        }

        if (activityRes.status === 'fulfilled') {
          setActivityLoaded(true);
          setActivityKind('all');
          setActivities(
            activityRes.value
              .map((activity) => ({
                id: activity.id,
                kind: activity.kind,
                title: activity.title,
                subject: activity.subject,
                timestamp: getTimestamp(activity.createdAt),
              }))
              .filter((activity) => activity.timestamp > 0),
          );
        } else {
          setActivityLoaded(false);
        }

        if (summaryRes.status === 'rejected') {
          setError(getApiErrorMessage(summaryRes.reason, 'Dashboard analytics could not be loaded.'));
        } else if (activityRes.status === 'rejected') {
          setError(getApiErrorMessage(activityRes.reason, 'Recent activity could not be loaded.'));
        } else {
          setError('');
        }
      } catch (err) {
        console.error('Failed to fetch dashboard', err);
        setError(getApiErrorMessage(err, 'Dashboard stats could not be loaded.'));
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, [retryCount]);

  const retryDashboard = useCallback(() => setRetryCount((count) => count + 1), []);
  const visibleQuickActions = QUICK_ACTIONS.filter((action) => action.permissions.every(can));
  const visibleActivities = useMemo(
    () => activityKind === 'all' ? activities : activities.filter((activity) => activity.kind === activityKind),
    [activities, activityKind],
  );
  const activityFilters = [
    { kind: 'all', label: 'All', count: activities.length },
    { kind: 'lead', label: 'Leads', count: activities.filter((activity) => activity.kind === 'lead').length },
    { kind: 'deal', label: 'Deals', count: activities.filter((activity) => activity.kind === 'deal').length },
    { kind: 'proposal', label: 'Proposals', count: activities.filter((activity) => activity.kind === 'proposal').length },
  ] as const;

  const statCards = summary
    ? [
        {
          label: 'Total Leads',
          value: summary.leads.total,
          icon: Users,
          href: '/leads',
          deltaPct: summary.leads.deltaPct,
          hasActivity: summary.leads.last7Days > 0,
        },
        {
          label: 'Active Deals',
          value: summary.deals.active,
          icon: Briefcase,
          href: '/deals',
          deltaPct: summary.deals.deltaPct,
          hasActivity: summary.deals.last7Days > 0,
        },
        {
          label: 'Proposals Sent',
          value: summary.proposals.sent,
          icon: FileText,
          href: '/proposals',
          deltaPct: summary.proposals.deltaPct,
          hasActivity: summary.proposals.last7Days > 0,
        },
      ]
    : [];

  const dealStageData = (summary?.deals.byStage || [])
    .slice()
    .sort((a, b) => b.count - a.count)
    .map((s) => ({
      key: s.stage,
      label: formatEnumLabel(s.stage),
      value: s.count,
      color: DEAL_STAGE_COLORS[s.stage] || '#4f46e5',
    }));

  const weeklyTrend = useMemo(() => summary?.leads.weeklyTrend || [], [summary]);
  const trendPoints = useMemo(
    () =>
      weeklyTrend
        .slice(trendRange === 4 ? -4 : 0)
        .map((w) => ({ label: formatWeekLabel(w.weekStart), value: w.count })),
    [weeklyTrend, trendRange],
  );

  const insights = useMemo(() => buildInsights(summary), [summary]);

  return (
    <DashboardLayout>
      <section className="dashboard-enter dashboard-hero relative mb-6 overflow-hidden rounded-[1.5rem] border border-[#30262a] px-5 py-7 text-white shadow-[0_18px_40px_-26px_rgba(42,20,23,0.7)] sm:px-8 sm:py-9">
        <div className="dashboard-hero-glow" aria-hidden="true" />
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/85">
              <Sparkles size={13} aria-hidden="true" /> Pipeline overview
            </p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl">
              Welcome back, {user?.name?.split(' ')[0] || 'there'}.
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-white/80 sm:text-base">
              Your leads, deals, and next steps in one place.
            </p>
            {!loading && summaryLoaded && summary && (
              <p className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white/90">
                <span className="size-2 rounded-full bg-emerald-300" aria-hidden="true" />
                {summary.leads.last7Days.toLocaleString()} new lead{summary.leads.last7Days === 1 ? '' : 's'} in the last 7 days
              </p>
            )}
          </div>
          {(can(['leads.view', 'leads.create']) || can('deals.view')) && (
            <div className="flex flex-wrap gap-2">
              {can(['leads.view', 'leads.create']) && <Link href="/leads?new=1" className="dashboard-hero-action inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#201b20] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
                <UserPlus size={16} aria-hidden="true" /> Add a lead <ArrowRight size={15} aria-hidden="true" />
              </Link>}
              {can('deals.view') && <Link href="/deals" className="dashboard-hero-action inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
                View deals <ArrowUpRight size={15} aria-hidden="true" />
              </Link>}
            </div>
          )}
        </div>
      </section>

      <GettingStartedCard />

      {error && <div className="mb-6"><ErrorState message={error} onRetry={retryDashboard} /></div>}

      <div className="dashboard-enter mb-3 flex flex-wrap items-end justify-between gap-2" style={{ animationDelay: '70ms' }}>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">At a glance</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Your pipeline</h2>
        </div>
        <span className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">Compared with the previous 7 days</span>
      </div>
      {/* KPI cards */}
      {loading ? (
        <div className="mb-7 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Keep the loaded cards' proportions while the summary arrives. */}
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-[1.25rem] border border-border bg-card p-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <Skeleton className="h-11 w-11 rounded-xl" />
                <Skeleton className="h-4 w-12 rounded-full" />
              </div>
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-2 h-10 w-20" />
              <Skeleton className="mt-5 h-px w-full" />
              <Skeleton className="mt-3 h-3 w-28" />
            </div>
          ))}
        </div>
      ) : !summaryLoaded ? (
        <div className="mb-7 rounded-xl border border-dashed border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
          Pipeline totals are unavailable. Try loading them again.
        </div>
      ) : (
        <div className="mb-7 grid grid-cols-1 gap-4 md:grid-cols-3">
          {statCards.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <Link
                key={stat.label}
                href={stat.href}
                className="dashboard-enter dashboard-kpi group relative overflow-hidden rounded-[1.25rem] border border-border bg-card p-6 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                style={{ animationDelay: `${100 + index * 75}ms` }}
              >
                <span className="dashboard-kpi-accent" aria-hidden="true" />
                <div className="mb-5 flex items-center justify-between">
                  <div className="dashboard-kpi-icon flex h-11 w-11 items-center justify-center rounded-xl bg-primary/8 text-primary ring-1 ring-inset ring-primary/15">
                    <Icon size={20} />
                  </div>
                  <StatDelta deltaPct={stat.deltaPct} hasActivity={stat.hasActivity} />
                </div>
                <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                <h3 className="mt-1 text-4xl font-semibold tracking-tight text-foreground tabular-nums">{stat.value.toLocaleString()}</h3>
                <div className="mt-5 flex items-center justify-between border-t border-border/80 pt-3 text-xs font-semibold text-primary">
                  <span>View {stat.label.toLowerCase()}</span>
                  <ArrowUpRight size={15} className="dashboard-kpi-arrow" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* No-shows. Rendered as an alert rather than a stat tile: the tiles
          carry a 7-day delta that means nothing here, and a guard company
          needs this the moment it is true, not as another number to read.
          Hidden entirely at zero, and for tenants without the shifts module. */}
      {!loading && hasModule('FINANCE') && (summary?.noShowsToday ?? 0) > 0 && (
        <Link
          href="/shifts"
          className="dashboard-enter group mb-7 flex items-center gap-4 rounded-[1.25rem] border border-error/30 bg-error-wash p-5 shadow-sm transition hover:border-error/50 hover:shadow-md active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-error/10 text-error ring-1 ring-inset ring-error/20">
            <UserX size={21} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-error">
              {summary?.noShowsToday} no-show{summary?.noShowsToday === 1 ? '' : 's'} today
            </p>
            <p className="text-xs text-muted-foreground">
              An assigned guard has not checked in. Open Shifts to see who.
            </p>
          </div>
          <ChevronRight
            size={18}
            className="ml-auto shrink-0 -translate-x-1 text-error opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:translate-x-0"
            aria-hidden="true"
          />
        </Link>
      )}

      {/* Insights strip - real deltaPct-derived copy only, never shown empty-handed */}
      {!loading && insights.length > 0 && (
        <div className="mb-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {insights.map((insight, i) => (
            <div key={i} className="dashboard-enter flex items-start gap-3 rounded-[1.25rem] border border-primary/15 bg-gradient-to-br from-primary/[0.07] to-card p-5 shadow-sm" style={{ animationDelay: `${220 + i * 65}ms` }}>
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                {insight.icon === 'up' ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">Insight</p>
                <p className="text-sm text-foreground">{insight.text}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quick actions */}
      {visibleQuickActions.length > 0 && <section className="dashboard-enter mb-7 rounded-[1.25rem] border border-border bg-card p-5 shadow-sm sm:p-6" style={{ animationDelay: '260ms' }}>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Get moving</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">Quick actions</h2>
          </div>
          <p className="text-xs text-muted-foreground">Your most common next steps</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visibleQuickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className="dashboard-action group relative flex min-h-24 flex-col items-start justify-between rounded-xl border border-border bg-background p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <div className="flex w-full items-start justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/8 text-primary"><Icon size={17} /></span>
                  <ArrowUpRight size={15} className="dashboard-action-arrow text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="mt-3">
                  <p className="text-sm font-semibold text-foreground">{action.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{action.detail}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>}

      <div className="mb-7 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="dashboard-enter dashboard-chart rounded-[1.25rem] border border-border bg-card p-5 shadow-sm sm:p-6 xl:col-span-3" style={{ animationDelay: '320ms' }}>
          <div className="mb-5 flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary"><TrendingUp size={18} /></span>
            <div>
              <h3 className="text-base font-semibold text-foreground">Lead trend</h3>
              <p className="text-xs text-muted-foreground">New leads, week by week</p>
            </div>
            {weeklyTrend.length > 4 && (
              <div className="ml-auto flex items-center gap-1 rounded-lg bg-muted p-0.5" role="group" aria-label="Lead trend period">
                {([4, 8] as const).map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setTrendRange(range)}
                    aria-label={`Show ${range} weeks`}
                    aria-pressed={trendRange === range}
                    className={`min-h-10 min-w-10 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                      trendRange === range ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {range} weeks
                  </button>
                ))}
              </div>
            )}
          </div>
          {loading ? (
            <div className="flex h-[220px] items-end gap-2" aria-hidden="true">
              {[55, 40, 70, 48, 85, 62, 78, 50].map((h, i) => (
                <Skeleton key={i} className="flex-1 rounded-md" style={{ height: `${h}%` }} />
              ))}
            </div>
          ) : !summaryLoaded ? (
            <p className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">Lead trend is unavailable.</p>
          ) : (
            <TrendAreaChart
              points={trendPoints}
              emptyMessage="No leads created in this period."
              seriesColor="#e0221f"
            />
          )}
        </div>

        <div className="dashboard-enter dashboard-stages rounded-[1.25rem] border border-border bg-card p-5 shadow-sm sm:p-6 xl:col-span-2" style={{ animationDelay: '380ms' }}>
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary"><GitBranch size={18} /></span>
            <div>
              <h3 className="text-base font-semibold text-foreground">Deals by stage</h3>
              <p className="text-xs text-muted-foreground">Where opportunities stand</p>
            </div>
          </div>
          {loading ? (
            <div className="space-y-3" aria-hidden="true">
              {[80, 60, 45, 30].map((w, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-3 w-20 shrink-0" />
                  <Skeleton className="h-3 rounded-full" style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          ) : !summaryLoaded ? (
            <p className="flex h-32 items-center justify-center text-sm text-muted-foreground">Deal stages are unavailable.</p>
          ) : (
            <CategoryBarChart data={dealStageData} emptyMessage="No deals in the pipeline yet." />
          )}
        </div>
      </div>

      <section className="dashboard-enter rounded-[1.25rem] border border-border bg-card p-5 shadow-sm sm:p-6" style={{ animationDelay: '440ms' }}>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary"><Clock size={18} /></span>
          <div>
            <h3 className="text-base font-semibold text-foreground">Recent activity</h3>
            <p className="text-xs text-muted-foreground">The latest movement in your pipeline</p>
          </div>
        </div>
        {!loading && activityLoaded && activities.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter recent activity">
            {activityFilters.filter((filter) => filter.kind === 'all' || filter.count > 0).map((filter) => (
              <button
                key={filter.kind}
                type="button"
                onClick={() => setActivityKind(filter.kind)}
                aria-pressed={activityKind === filter.kind}
                className={`min-h-10 rounded-full border px-3 text-xs font-semibold transition-colors ${activityKind === filter.kind ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'}`}
              >
                {filter.label} <span className="ml-1 tabular-nums opacity-75">{filter.count}</span>
              </button>
            ))}
          </div>
        )}
        <div className="space-y-2">
          {loading ? (
            <div className="space-y-2" aria-label="Loading recent activity">
              {[1, 2, 3].map((item) => <Skeleton key={item} className="h-16 w-full rounded-xl" />)}
            </div>
          ) : !activityLoaded ? (
            <p className="rounded-xl border border-dashed border-border bg-background px-5 py-8 text-center text-sm text-muted-foreground">Recent activity is unavailable. Use Retry above to load it.</p>
          ) : activities.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-background px-5 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/8 text-primary">
                <Clock size={20} aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-foreground">No recent activity yet</p>
              <p className="text-xs text-muted-foreground">New leads, deals, and proposals will appear here as they come in.</p>
              <Link href="/leads" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Explore leads <ArrowRight size={13} aria-hidden="true" /></Link>
            </div>
          ) : (
            visibleActivities.map((activity, index) => {
              const Icon = ACTIVITY_ICON[activity.kind];
              return (
                <Link
                  key={activity.id}
                  href={`${ACTIVITY_BASE_PATH[activity.kind]}/${activity.id}`}
                  className="dashboard-activity group flex items-center gap-3 rounded-xl border border-border/70 bg-background px-3 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:px-4"
                  style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary">
                    <Icon size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">{activity.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{activity.subject}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground sm:hidden">{formatRelativeTime(activity.timestamp)}</p>
                  </div>
                  {activity.timestamp ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="hidden shrink-0 cursor-default text-xs text-muted-foreground sm:inline">
                          {formatRelativeTime(activity.timestamp)}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top">{formatDateTime(activity.timestamp)}</TooltipContent>
                    </Tooltip>
                  ) : (
                    <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                      {formatRelativeTime(activity.timestamp)}
                    </span>
                  )}
                  <ChevronRight
                    size={15}
                    className="shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:translate-x-0"
                    aria-hidden="true"
                  />
                </Link>
              );
            })
          )}
        </div>
      </section>
    </DashboardLayout>
  );
}
