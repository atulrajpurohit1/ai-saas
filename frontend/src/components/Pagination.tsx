'use client';

import React, { useId, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Optional "Showing 1-20 of 84" summary text. */
  summary?: string;
  className?: string;
}

/**
 * Build a compact page window with ellipses, e.g. [1, '…', 4, 5, 6, '…', 20].
 * Always shows the first and last page plus the current page and its
 * neighbours, so the control stays a fixed width however large the set is.
 */
function pageItems(page: number, pageCount: number): (number | 'ellipsis')[] {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }
  const items: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  if (start > 2) items.push('ellipsis');
  for (let p = start; p <= end; p++) items.push(p);
  if (end < pageCount - 1) items.push('ellipsis');
  items.push(pageCount);
  return items;
}

/**
 * Shared client-side pagination control. Purely presentational - the parent
 * owns the page state and slices its own data. Keyboard-accessible (real
 * buttons), disabled at the ends, with numbered page jumps on wider screens.
 */
export default function Pagination({ page, pageCount, onPageChange, summary, className }: PaginationProps) {
  const [jumpPage, setJumpPage] = useState('');
  const jumpId = useId();
  const jumpToPage = () => {
    const target = Number(jumpPage);
    if (!Number.isInteger(target) || target < 1 || target > pageCount) return;
    onPageChange(target);
    setJumpPage('');
  };
  if (pageCount <= 1) return null;

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-border px-2 py-3 sm:px-4',
        className,
      )}
    >
      <p className="text-sm tabular-nums text-muted-foreground" aria-live="polite">
        {summary ?? (
          <>
            Page <span className="font-semibold text-foreground">{page}</span> of {pageCount}
          </>
        )}
      </p>
      {summary && <span className="sr-only" aria-live="polite">Page {page} of {pageCount}</span>}
      <div className="flex max-w-full items-center gap-1 sm:gap-2">
        {/* Jump to the first page - reaches the start in one click when the
            numbered jumps are hidden (narrow screens) or far away. */}
        {pageCount > 2 && (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
            onClick={() => onPageChange(1)}
            disabled={page <= 1}
            aria-label="First page"
          >
            <ChevronsLeft size={14} />
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
          <span className="hidden min-[400px]:inline">Previous</span>
        </Button>

        {/* Numbered jumps - hidden on narrow screens where the arrows suffice. */}
        <div className="hidden items-center gap-1 sm:flex">
          {pageItems(page, pageCount).map((item, index) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${index}`}
                aria-hidden="true"
                className="px-1.5 text-sm text-muted-foreground"
              >
                …
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                variant={item === page ? 'default' : 'ghost'}
                size="icon-sm"
                onClick={() => onPageChange(item)}
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
                className={cn('text-xs font-semibold tabular-nums', item === page && 'shadow-sm ring-1 ring-inset ring-primary/30')}
              >
                {item}
              </Button>
            ),
          )}
        </div>
        <span className="min-w-16 text-center text-sm font-semibold tabular-nums text-foreground sm:hidden" aria-hidden="true">
          {page} / {pageCount}
        </span>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
        >
          <span className="hidden min-[400px]:inline">Next</span>
          <ChevronRight size={14} />
        </Button>
        {/* Jump to the last page. */}
        {pageCount > 2 && (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
            onClick={() => onPageChange(pageCount)}
            disabled={page >= pageCount}
            aria-label="Last page"
          >
            <ChevronsRight size={14} />
          </Button>
        )}
      </div>
      {pageCount > 7 && (
        <div className="flex w-full items-center justify-end gap-2 border-t border-border/60 pt-3 text-sm">
          <label htmlFor={jumpId} className="text-muted-foreground">Go to page</label>
          <input
            id={jumpId}
            type="number"
            inputMode="numeric"
            min={1}
            max={pageCount}
            value={jumpPage}
            placeholder={String(page)}
            onChange={(event) => setJumpPage(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); jumpToPage(); } }}
            className="h-11 w-20 rounded-lg border border-input bg-card px-2 text-base tabular-nums text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
          <span className="text-muted-foreground">of {pageCount}</span>
          <Button type="button" variant="outline" className="min-h-11" onClick={jumpToPage} disabled={!jumpPage || !Number.isInteger(Number(jumpPage)) || Number(jumpPage) < 1 || Number(jumpPage) > pageCount}>Go</Button>
        </div>
      )}
    </nav>
  );
}
