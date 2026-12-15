'use client';

import React, { useState } from 'react';
import { CalendarDays, Filter, RotateCcw } from 'lucide-react';
import { FinanceClient, FinanceFilters } from '@/lib/finance';
import { formatEnumLabel } from '@/lib/format';
import DateField from '@/components/DateField';
import { Button } from '@/components/ui/button';

interface FinanceFiltersProps {
  filters: FinanceFilters;
  clients: FinanceClient[];
  statusOptions?: string[];
  statusLabel?: string;
  onChange: (filters: FinanceFilters) => void;
  onApply: () => void;
  onReset: () => void;
}

export default function FinanceFiltersBar({ filters, clients, statusOptions = [], statusLabel = 'Status', onChange, onApply, onReset }: FinanceFiltersProps) {
  const [resetKey, setResetKey] = useState(0);
  const invalidRange = Boolean(filters.start_date && filters.end_date && filters.start_date > filters.end_date);
  const selectClass = 'h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground shadow-xs outline-none transition hover:border-ring/50 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 sm:text-sm';

  return (
    <form aria-label="Finance report filters" onSubmit={(event) => { event.preventDefault(); if (!invalidRange) onApply(); }} className="mb-6 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-[150px_150px_minmax(0,1fr)_180px_auto_auto]">
        <label className="block space-y-2">
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground"><CalendarDays size={15} className="text-primary" aria-hidden="true" />Start date</span>
          <DateField key={`start-${resetKey}`} value={filters.start_date || ''} onChange={(value) => onChange({ ...filters, start_date: value })} className="h-11 text-base sm:text-sm" />
        </label>
        <label className="block space-y-2">
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground"><CalendarDays size={15} className="text-primary" aria-hidden="true" />End date</span>
          <DateField key={`end-${resetKey}`} value={filters.end_date || ''} onChange={(value) => onChange({ ...filters, end_date: value })} aria-invalid={invalidRange} aria-describedby={invalidRange ? 'finance-date-range-error' : undefined} className="h-11 text-base sm:text-sm" />
        </label>
        <label className="block space-y-2">
          <span className="block text-sm font-semibold text-foreground">Client</span>
          <select value={filters.client_id || ''} onChange={(event) => onChange({ ...filters, client_id: event.target.value })} className={selectClass}>
            <option value="">All clients</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.companyName || client.name}</option>)}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="block text-sm font-semibold text-foreground">{statusLabel}</span>
          <select value={filters.status || ''} onChange={(event) => onChange({ ...filters, status: event.target.value })} disabled={statusOptions.length === 0} className={selectClass}>
            <option value="">{statusOptions.length ? 'All statuses' : 'Not applicable'}</option>
            {statusOptions.map((status) => <option key={status} value={status}>{formatEnumLabel(status)}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={invalidRange} className="mt-1 min-h-11 md:mt-7"><Filter size={16} aria-hidden="true" />Apply filters</Button>
        <Button type="button" variant="outline" onClick={() => { setResetKey((key) => key + 1); onReset(); }} className="mt-1 min-h-11 md:mt-7"><RotateCcw size={16} aria-hidden="true" />Reset</Button>
      </div>
      {invalidRange && <p id="finance-date-range-error" role="alert" className="mt-3 text-sm font-medium text-error">End date must be on or after start date.</p>}
    </form>
  );
}
