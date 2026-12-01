import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface Crumb {
  label: string;
  /** Omit on the final (current) crumb. */
  href?: string;
}

interface BreadcrumbsProps {
  items: Crumb[];
  className?: string;
}

/**
 * Subtle navigation trail for detail pages. The last item is rendered as the
 * current page (no link). Kept deliberately understated - one line, muted,
 * `nav[aria-label]` for screen readers.
 */
export default function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={cn('min-w-0', className)}>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1">
              {index > 0 && <ChevronRight size={13} className="shrink-0 opacity-60" aria-hidden="true" />}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  title={item.label}
                  className="max-w-[12rem] truncate rounded-sm py-1 font-medium underline-offset-2 outline-none transition-colors hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none"
                >
                  {item.label}
                </Link>
              ) : (
                <span title={item.label} className={cn('max-w-[12rem] truncate', isLast && 'font-semibold text-foreground')} aria-current={isLast ? 'page' : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
