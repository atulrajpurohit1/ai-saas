import React from 'react';
import { LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
}

// Shared page-header pattern used across every Phase 2 list page - title +
// optional subtitle on the left, primary/secondary actions on the right.
//
// `icon` is optional because the finance-side pages (Timesheets, Rate Cards,
// Invoices...) grew their own hand-rolled icon titles while the rest of the
// app used this component without one. Supporting it here lets those pages
// move onto the shared header instead of keeping a second pattern alive.
export default function PageHeader({ title, description, icon: Icon, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 max-w-3xl">
        <h1 className="flex items-start gap-3 text-page-title break-words">
          {Icon && (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
              <Icon size={20} aria-hidden="true" />
            </span>
          )}
          {title}
        </h1>
        {description && <p className="mt-2 text-sm leading-6 text-pretty text-muted-foreground sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex w-full flex-col gap-2 [&>*]:min-h-10 [&>*]:min-w-0 [&>*]:w-full [&>*]:justify-center [&>div]:flex-wrap [&>div]:gap-2 [&>div>*]:min-h-10 [&>div>*]:flex-1 min-[480px]:flex-row sm:w-auto sm:shrink-0 sm:flex-wrap sm:items-center sm:justify-end sm:[&>*]:w-auto sm:[&>div>*]:flex-none">{actions}</div>}
    </div>
  );
}
