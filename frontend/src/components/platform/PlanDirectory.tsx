'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Ban, CalendarClock, Search, X } from 'lucide-react';
import { type CompRow, type PlatformTenant, daysLeft } from '@/lib/platform';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import PlanBadge from './PlanBadge';

type Category = 'all' | 'paid' | 'free' | 'queued' | 'expiring';

export default function PlanDirectory({
  tenants,
  comps,
  busy,
  onCancel,
  onRevoke,
}: {
  tenants: PlatformTenant[];
  comps: CompRow[];
  busy: boolean;
  onCancel: (tenant: PlatformTenant) => void;
  onRevoke: (row: CompRow) => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const rows = useMemo(() => {
    const paid = tenants
      .filter((tenant) => tenant.plan === 'STRIPE')
      .map((tenant) => ({
        key: `paid:${tenant.tenantId}`,
        kind: 'paid' as const,
        name: tenant.name,
        detail: tenant.email ?? '',
        plan: tenant.plan,
        planName: tenant.planName,
        tenant,
        comp: null,
        days: null,
      }));
    const free = comps
      .filter((comp) => comp.active || comp.scheduled)
      .map((comp) => ({
        key: `free:${comp.tenantId}`,
        kind: comp.scheduled ? ('queued' as const) : ('free' as const),
        name: comp.tenantName ?? comp.tenantId,
        detail: comp.reason ?? 'No reason recorded',
        plan: comp.plan,
        planName: comp.planName,
        tenant: null,
        comp,
        days: comp.scheduled ? null : daysLeft(comp.expiresAt),
      }));
    return [...paid, ...free].sort((a, b) => a.name.localeCompare(b.name));
  }, [tenants, comps]);
  const categories: { key: Category; label: string; count: number }[] = [
    { key: 'all', label: 'All plans', count: rows.length },
    {
      key: 'paid',
      label: 'Paid & manual',
      count: rows.filter((r) => r.kind === 'paid').length,
    },
    {
      key: 'free',
      label: 'Free access',
      count: rows.filter((r) => r.kind === 'free').length,
    },
    {
      key: 'queued',
      label: 'Starting later',
      count: rows.filter((r) => r.kind === 'queued').length,
    },
    {
      key: 'expiring',
      label: 'Expiring soon',
      count: rows.filter((r) => r.days !== null && r.days <= 7).length,
    },
  ];
  const visible = rows.filter((row) => {
    const text = [
      row.name,
      row.detail,
      row.planName,
      row.comp?.tenantId,
      row.tenant?.tenantId,
      row.comp
        ? tenants.find((t) => t.tenantId === row.comp?.tenantId)?.email
        : '',
    ]
      .join(' ')
      .toLowerCase();
    return (
      (category === 'all' ||
        row.kind === category ||
        (category === 'expiring' && row.days !== null && row.days <= 7)) &&
      text.includes(query.trim().toLowerCase())
    );
  });

  return (
    <section
      aria-label="Subscription directory"
      className="order-first min-w-0 self-start rounded-xl border border-border bg-card shadow-sm lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1"
    >
      <div className="space-y-4 border-b border-border p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Subscription directory
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Find paid, free and queued plans in one place. Cancelling a plan
            keeps company data and credits.
          </p>
        </div>
        <div className="relative">
          <label htmlFor="plan-search" className="sr-only">
            Search subscriptions
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground"
          />
          <input
            id="plan-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, email, plan or reason"
            className="h-11 w-full min-w-0 rounded-lg border border-border bg-background pl-9 pr-11 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear subscription search"
              className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div
          className="flex flex-wrap gap-2"
          aria-label="Subscription categories"
        >
          {categories.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={category === item.key}
              onClick={() => setCategory(item.key)}
              className={cn(
                'flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-primary',
                category === item.key
                  ? 'border-primary/30 bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:bg-muted',
              )}
            >
              {item.label}
              <span className="rounded-full bg-background px-1.5 py-0.5 tabular-nums">
                {item.count}
              </span>
            </button>
          ))}
        </div>
        <p role="status" className="text-xs text-muted-foreground">
          Showing {visible.length} of {rows.length} plans
        </p>
      </div>
      {visible.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <Search className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
          <h3 className="text-sm font-semibold">
            {rows.length
              ? 'No matching subscriptions'
              : 'No active subscriptions yet'}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {rows.length
              ? 'Try another company or choose a different category.'
              : 'Grant access using the form to get started.'}
          </p>
          {(query || category !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="mt-3 min-h-11 px-3 text-sm font-semibold text-primary"
            >
              Clear plan filters
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {visible.map((row) => (
            <article key={row.key} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="min-w-0 break-words text-sm font-semibold [overflow-wrap:anywhere]">
                  {row.name}
                </h3>
                <PlanBadge plan={row.plan} planName={row.planName} />
                <span className="text-xs text-muted-foreground">
                  {row.kind === 'queued'
                    ? 'Queued free plan'
                    : row.kind === 'free'
                      ? 'Free access'
                      : row.tenant?.hasProviderSubscription
                        ? 'Stripe billing'
                        : 'Manually assigned'}
                </span>
              </div>
              <p className="break-words text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                {row.detail}
              </p>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1 text-xs text-muted-foreground">
                  {row.kind === 'free' && (
                    <>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-semibold',
                          row.days !== null && row.days <= 7
                            ? 'bg-amber-500/10 text-amber-800'
                            : 'bg-muted text-foreground',
                        )}
                      >
                        {row.days !== null && row.days <= 7 ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <CalendarClock className="h-3.5 w-3.5" />
                        )}
                        {row.days === null
                          ? 'Lifetime access'
                          : row.days <= 1
                            ? 'Expires within 24 hours'
                            : `${row.days} days left`}
                      </span>
                      {row.comp?.expiresAt && (
                        <p>Until {formatDate(row.comp.expiresAt)}</p>
                      )}
                    </>
                  )}
                  {row.kind === 'queued' && (
                    <>
                      <p className="font-semibold text-foreground">
                        {row.comp?.startsAt
                          ? `Starts ${formatDate(row.comp.startsAt)}`
                          : 'Starts when the paid plan ends'}
                      </p>
                      <p>
                        {row.comp?.days
                          ? `${row.comp.days} days after activation`
                          : 'Then lifetime access'}
                      </p>
                    </>
                  )}
                  {row.kind === 'paid' && (
                    <>
                      <p
                        className={cn(
                          'font-semibold',
                          row.tenant?.status === 'PAST_DUE'
                            ? 'text-error'
                            : 'text-foreground',
                        )}
                      >
                        {row.tenant?.status === 'PAST_DUE'
                          ? 'Payment past due'
                          : row.tenant?.status === 'TRIALING'
                            ? 'Trial period'
                            : 'Active subscription'}
                      </p>
                      {row.tenant?.currentPeriodEnd && (
                        <p>
                          {row.tenant.cancelAtPeriodEnd
                            ? 'Scheduled to end'
                            : 'Current period ends'}{' '}
                          {formatDate(row.tenant.currentPeriodEnd)}
                        </p>
                      )}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    row.tenant
                      ? onCancel(row.tenant)
                      : row.comp && onRevoke(row.comp)
                  }
                  aria-label={`${row.kind === 'queued' ? 'Cancel queued plan' : 'Cancel subscription'} for ${row.name}`}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-error/30 px-3 text-xs font-semibold text-error transition hover:bg-error-wash disabled:opacity-50"
                >
                  <Ban className="h-3.5 w-3.5" />
                  {row.kind === 'queued'
                    ? 'Cancel queued plan'
                    : 'Cancel subscription'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
