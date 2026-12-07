'use client';

import React from 'react';

export interface CategoryBarDatum {
  key: string;
  label: string;
  value: number;
  color?: string;
}

interface CategoryBarChartProps {
  data: CategoryBarDatum[];
  emptyMessage?: string;
  defaultColor?: string;
}

// Horizontal bar chart. Each row's own text label sits directly beside its
// bar, so identity never depends on color alone — no separate legend needed
// for this form.
export default function CategoryBarChart({ data, emptyMessage = 'No data yet.', defaultColor = '#4f46e5' }: CategoryBarChartProps) {
  const total = data.reduce((sum, d) => sum + d.value, 0);

  if (total === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  const maxValue = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-3">
      {data.map((datum) => {
        const widthPct = Math.max((datum.value / maxValue) * 100, datum.value > 0 ? 4 : 0);
        return (
          <div key={datum.key} className="flex items-center gap-3">
            <div className="w-28 shrink-0 break-words text-xs font-semibold leading-4 text-foreground sm:w-36" title={datum.label}>
              {datum.label}
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div
                className="h-5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
                aria-hidden="true"
              ><div className="dashboard-stage-bar h-full rounded-full transition-all duration-300" style={{ width: `${widthPct}%`, backgroundColor: datum.color || defaultColor }} /></div>
              <span className="w-8 shrink-0 text-right text-xs font-bold tabular-nums text-foreground">{datum.value}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
