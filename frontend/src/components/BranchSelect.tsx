'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { GitBranch, Loader2 } from 'lucide-react';
import { Branch, getBranches } from '@/lib/branches';
import { cn } from '@/lib/utils';

interface BranchSelectProps {
  value: string;
  onChange: (branchId: string) => void;
  includeAll?: boolean;
  label?: string;
  className?: string;
}

export default function BranchSelect({
  value,
  onChange,
  includeAll = true,
  label = 'Branch',
  className = '',
}: BranchSelectProps) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const selectId = useId();
  const errorId = useId();
  const requestId = useRef(0);

  const loadBranches = useCallback(() => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    getBranches()
      .then((result) => { if (requestId.current === currentRequest) setBranches(result); })
      .catch(() => { if (requestId.current === currentRequest) setLoadError(true); })
      .finally(() => { if (requestId.current === currentRequest) setLoading(false); });
  }, []);

  useEffect(() => {
    loadBranches();
    return () => { requestId.current += 1; };
  }, [loadBranches]);

  return (
    <div className={cn('block space-y-1', className)}>
      <label htmlFor={selectId} className="text-eyebrow block">{label}</label>
      <div className="relative">
        <GitBranch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} aria-hidden="true" />
        <select
          id={selectId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={loading || loadError}
          aria-invalid={loadError || undefined}
          aria-describedby={loadError ? errorId : undefined}
          className="h-10 w-full rounded-lg border border-input bg-card pl-10 pr-9 text-sm text-foreground shadow-xs outline-none transition hover:border-ring/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60"
        >
          {includeAll && <option value="">All branches</option>}
          {!includeAll && <option value="">Unassigned</option>}
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
        {loading && <Loader2 className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground motion-reduce:animate-none" size={15} aria-hidden="true" />}
      </div>
      {loadError && <div id={errorId} className="flex flex-wrap items-center gap-x-2 text-xs text-error" role="alert">Could not load branches. <button type="button" onClick={loadBranches} className="min-h-8 font-semibold underline underline-offset-2">Retry</button></div>}
    </div>
  );
}

export function BranchBadge({ branch }: { branch?: { name?: string | null } | null }) {
  if (!branch?.name) {
    return (
      <span className="inline-flex rounded-full border border-border bg-muted px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        Unassigned
      </span>
    );
  }

  return (
    <span className="inline-flex max-w-full rounded-full border border-info/20 bg-info-wash px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-info">
      {branch.name}
    </span>
  );
}
