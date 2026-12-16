'use client';

import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDate as fmtDate } from '@/lib/format';
import StatusBadge from '@/components/StatusBadge';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export interface CalendarShift {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
  requiredGuards: number;
  site?: { name?: string | null } | null;
  assignments?: { id: string; guard: { name: string } }[];
}

interface ShiftsCalendarProps {
  shifts: CalendarShift[];
  onSelectShift?: (shiftId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const timeLabel = (value: string) => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const missingGuards = (shift: CalendarShift) => Math.max(0, shift.requiredGuards - (shift.assignments?.length ?? 0));
const needsStaff = (shift: CalendarShift) => missingGuards(shift) > 0 && !['cancelled', 'completed'].includes(shift.status.toLowerCase());

export default function ShiftsCalendar({ shifts, onSelectShift }: ShiftsCalendarProps) {
  const [monthAnchor, setMonthAnchor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const today = new Date();
  const monthLabel = monthAnchor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const days = useMemo(() => {
    const start = new Date(monthAnchor);
    start.setDate(1 - start.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [monthAnchor]);
  const shiftsByDay = useMemo(() => {
    const map = new Map<string, CalendarShift[]>();
    for (const shift of shifts) {
      const date = new Date(shift.startTime);
      if (Number.isNaN(date.getTime())) continue;
      const key = dayKey(date);
      const bucket = map.get(key) ?? [];
      bucket.push(shift);
      map.set(key, bucket);
    }
    for (const bucket of map.values()) bucket.sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
    return map;
  }, [shifts]);
  const monthDays = days.filter((date) => date.getMonth() === monthAnchor.getMonth());
  const scheduledDays = monthDays.filter((date) => shiftsByDay.has(dayKey(date)));
  const monthShifts = monthDays.flatMap((date) => shiftsByDay.get(dayKey(date)) ?? []);
  const understaffedCount = monthShifts.filter(needsStaff).length;

  const renderShiftDetails = (shift: CalendarShift) => (
    <div key={shift.id} className="rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 break-words font-semibold text-foreground">{shift.site?.name || 'Shift'}</p>
        <StatusBadge status={shift.status} />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{timeLabel(shift.startTime)} – {timeLabel(shift.endTime)}{dayKey(new Date(shift.endTime)) !== dayKey(new Date(shift.startTime)) && ` (${fmtDate(shift.endTime)})`}</p>
      <p className={cn('mt-2 flex items-center gap-1.5 text-sm font-medium', needsStaff(shift) ? 'text-error' : 'text-muted-foreground')}>
        <Users size={15} aria-hidden="true" />{shift.assignments?.length ?? 0} / {shift.requiredGuards} guards assigned
      </p>
      {!!shift.assignments?.length && <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{shift.assignments.map((assignment) => assignment.guard.name).join(', ')}</p>}
      {needsStaff(shift) && <p className="mt-1 text-xs font-semibold text-error">{missingGuards(shift)} more {missingGuards(shift) === 1 ? 'guard needed' : 'guards needed'}</p>}
      {needsStaff(shift) && onSelectShift && <Button type="button" variant="outline" size="sm" className="mt-3 min-h-11 w-full sm:w-auto" onClick={() => { setSelectedDay(null); onSelectShift(shift.id); }}>Assign guards</Button>}
    </div>
  );

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <h3 className="text-lg font-bold text-foreground" aria-live="polite">{monthLabel}</h3>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" className="size-11" onClick={() => setMonthAnchor(new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft size={18} aria-hidden="true" /></Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setMonthAnchor(new Date(today.getFullYear(), today.getMonth(), 1))}>Today</Button>
          <Button type="button" variant="outline" size="icon" className="size-11" onClick={() => setMonthAnchor(new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight size={18} aria-hidden="true" /></Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3 text-sm" role="status">
        <span className="text-muted-foreground">{monthShifts.length} {monthShifts.length === 1 ? 'shift' : 'shifts'} this month</span>
        <span className={cn('font-semibold', understaffedCount ? 'text-error' : 'text-muted-foreground')}>{understaffedCount ? `${understaffedCount} ${understaffedCount === 1 ? 'shift needs' : 'shifts need'} more guards` : monthShifts.length ? 'No staffing gaps in active shifts' : 'No shifts scheduled'}</span>
      </div>
      <div className="hidden md:block">
        <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-center text-xs font-semibold text-muted-foreground">{WEEKDAYS.map((day) => <div key={day} className="py-3">{day}</div>)}</div>
        <div className="grid grid-cols-7">
          {days.map((date, index) => {
            const inMonth = date.getMonth() === monthAnchor.getMonth();
            const isToday = dayKey(date) === dayKey(today);
            const dayShifts = shiftsByDay.get(dayKey(date)) ?? [];
            return (
              <div key={dayKey(date)} className={cn('min-w-0 min-h-32 border-b border-border p-2', index % 7 !== 6 && 'border-r', !inMonth && 'bg-muted/40')}>
                <span aria-current={isToday ? 'date' : undefined} className={cn('mb-2 inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold', isToday ? 'bg-primary text-primary-foreground' : inMonth ? 'text-foreground' : 'text-muted-foreground')}>{date.getDate()}</span>
                <div className="space-y-1">
                  {dayShifts.slice(0, 3).map((shift) => (
                    <button key={shift.id} type="button" onClick={() => setSelectedDay(date)} aria-label={`View ${shift.site?.name || 'shift'} on ${fmtDate(date)}, ${shift.assignments?.length ?? 0} of ${shift.requiredGuards} guards assigned`} className={cn('flex min-h-9 w-full min-w-0 items-center gap-1 rounded-md border px-1.5 py-1 text-left text-xs focus-visible:outline-2 focus-visible:outline-primary', needsStaff(shift) ? 'border-error/20 bg-error-wash text-error hover:bg-error/10' : 'border-border bg-muted/50 text-foreground hover:bg-muted')}>
                      <span className="min-w-0 flex-1 truncate">{timeLabel(shift.startTime)} {shift.site?.name || 'Shift'}</span><span className="shrink-0 tabular-nums">{shift.assignments?.length ?? 0}/{shift.requiredGuards}</span>
                    </button>
                  ))}
                  {dayShifts.length > 3 && <button type="button" onClick={() => setSelectedDay(date)} aria-label={`View all ${dayShifts.length} shifts on ${fmtDate(date)}`} className="min-h-9 w-full rounded-md px-1.5 text-left text-xs font-semibold text-primary hover:bg-primary/8 focus-visible:outline-2 focus-visible:outline-primary">+{dayShifts.length - 3} more · View all</button>}
                </div>
              </div>
            );
          })}
        </div>
        <p className="px-4 py-3 text-xs text-muted-foreground">Red shifts need more guards. Select a shift to view times, assigned guards, and staffing details.</p>
      </div>
      <div className="space-y-5 p-4 md:hidden" aria-label="Monthly shift agenda">
        {scheduledDays.length ? scheduledDays.map((date) => (
          <section key={dayKey(date)} aria-label={`Shifts on ${fmtDate(date)}`}>
            <h4 className="mb-2 flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">{date.toLocaleDateString('en-GB', { weekday: 'long' })} · {fmtDate(date)}{dayKey(date) === dayKey(today) && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">Today</span>}</h4>
            <div className="space-y-2">{(shiftsByDay.get(dayKey(date)) ?? []).map(renderShiftDetails)}</div>
          </section>
        )) : <EmptyState icon={CalendarDays} title="No shifts this month" description="Try another month, or adjust the filters above to see more shifts." />}
      </div>
      <Dialog open={selectedDay !== null} onOpenChange={(open) => { if (!open) setSelectedDay(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Shifts on {selectedDay ? fmtDate(selectedDay) : ''}</DialogTitle><DialogDescription>Review every shift for this day and fill any staffing gaps.</DialogDescription></DialogHeader>
          <div className="space-y-3">{selectedDay && (shiftsByDay.get(dayKey(selectedDay)) ?? []).map(renderShiftDetails)}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
