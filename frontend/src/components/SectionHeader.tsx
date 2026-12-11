import React from 'react';
import { cn } from '@/lib/utils';

interface SectionHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * In-page section heading (h2) with an optional right-aligned action.
 * Uses the shared `.text-section-title` scale so every section header across
 * the app is visually identical.
 */
export default function SectionHeader({ title, description, actions, className }: SectionHeaderProps) {
  return (
    <div className={cn('mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between', className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-section-title">
          <span aria-hidden="true" className="h-4 w-1 shrink-0 rounded-full bg-primary" />
          {title}
        </h2>
        {/* pl-3 = the accent bar (w-1) + gap-2, so the description lines up
            with the title text rather than sitting under the bar. */}
        {description && <p className="mt-0.5 pl-3 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 [&>*]:min-h-10 max-[479px]:[&>*]:flex-1 max-[479px]:[&>*]:justify-center sm:w-auto sm:shrink-0 sm:justify-end">{actions}</div>}
    </div>
  );
}
