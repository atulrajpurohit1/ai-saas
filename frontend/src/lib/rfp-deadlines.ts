import type { Rfp } from './rfp';

export function getRfpDeadline(rfp: Pick<Rfp, 'dueDate' | 'status'>, today: Date | null) {
  if (!today || !rfp.dueDate || rfp.status === 'AWARDED' || rfp.status === 'EVALUATED') return null;
  // Due dates are calendar dates. Compare UTC day numbers to avoid daylight
  // saving and timezone shifts turning a date-only deadline into yesterday.
  const dueDay = Date.parse(`${rfp.dueDate.slice(0, 10)}T00:00:00Z`);
  const currentDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (!Number.isFinite(dueDay)) return null;
  const days = Math.round((dueDay - currentDay) / 86_400_000);
  if (days < 0) return { kind: 'overdue' as const, label: `${Math.abs(days)}d overdue` };
  if (days <= 7) return { kind: 'soon' as const, label: days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${days} days` };
  return null;
}
