'use client';

import React, { useId } from 'react';
import { ArrowLeft, ArrowRight, ArrowLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useOverflowX } from '@/hooks/useOverflowX';

/**
 * Horizontal scroll container for the hand-rolled `<table className="responsive-table">`
 * pages. The shadcn `<Table>` component does this itself; this is the same
 * behaviour for the tables that predate it, so the pinned Actions column and
 * its edge shadow work identically everywhere.
 */
export default function TableScroll({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { ref, overflowing, canScrollLeft, canScrollRight } = useOverflowX<HTMLDivElement>();
  const scrollId = useId();
  const scroll = (direction: number) => {
    const element = ref.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth * 0.75, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  return (
    <>
    <div className="relative min-w-0">
    <div
      ref={ref}
      id={scrollId}
      data-slot="table-container"
      role={overflowing ? 'region' : undefined}
      aria-label={overflowing ? 'Table, scroll horizontally to see more' : undefined}
      tabIndex={overflowing ? 0 : undefined}
      className={cn(
        'relative w-full overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
        overflowing && 'table-scroll-x',
        className,
      )}
    >
      {children}
    </div>
    {canScrollLeft && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-gradient-to-r from-foreground/10 to-transparent" />}
    {canScrollRight && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-gradient-to-l from-foreground/10 to-transparent" />}
    </div>
    {overflowing && (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-3 py-2">
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status"><ArrowLeftRight size={14} aria-hidden="true" />{!canScrollRight ? 'Last columns · scroll left to go back' : !canScrollLeft ? 'More columns to the right' : 'More columns on both sides'}</p>
        <div className="flex gap-1">
          <button type="button" aria-label="Scroll table left" aria-controls={scrollId} disabled={!canScrollLeft} onClick={() => scroll(-1)} className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"><ArrowLeft size={16} aria-hidden="true" /></button>
          <button type="button" aria-label="Scroll table right" aria-controls={scrollId} disabled={!canScrollRight} onClick={() => scroll(1)} className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"><ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
    )}
    </>
  );
}
