'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface OverviewFilter {
  key: string;
  label: string;
  count: number;
  detail: string;
  icon: LucideIcon;
}

export default function OverviewFilters({ label, items, value, onChange }: {
  label: string;
  items: OverviewFilter[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <section aria-label={label} className={cn('mb-6 grid grid-cols-2 gap-3', items.length === 5 ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4')}>
      {items.map(({ key, label: title, count, detail, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cn(
            'min-w-0 cursor-pointer rounded-2xl border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-5',
            value === key ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-border',
          )}
        >
          <span className="mb-3 flex min-h-10 items-start justify-between gap-2">
            <span className="text-xs font-semibold leading-5 text-muted-foreground sm:text-sm">{title}</span>
            <Icon size={17} className="shrink-0 text-primary" aria-hidden="true" />
          </span>
          <span className="block text-3xl font-bold tabular-nums tracking-tight text-foreground">{count}</span>
          <span className="mt-2 block text-xs leading-5 text-muted-foreground">{detail}</span>
        </button>
      ))}
    </section>
  );
}
