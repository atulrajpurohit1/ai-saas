'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Activity, AlertTriangle, ArrowUpRight, CalendarClock, CheckCircle2, Clock3, MapPinOff, Radio, Siren, UserX } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import LoadingState from '@/components/LoadingState';
import ErrorState from '@/components/ErrorState';
import PatrolMap, { MapPoint, PatrolMapLegend } from '@/components/PatrolMap';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/lib/api-error';
import { CommandCenterSnapshot, getCommandCenter, recordShiftCallOff } from '@/lib/command-center';
import { ADMIN_LOCATION_POLL_INTERVAL_MS, LOCATION_STALE_THRESHOLD_MS } from '@/lib/guard-tracking.constants';

function time(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function since(value: string, nowMs: number) {
  const minutes = Math.max(0, Math.floor((nowMs - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return new Date(value).toLocaleDateString();
}

function Metric({ label, value, icon: Icon, attention = false }: {
  label: string; value: number; icon: typeof Activity; attention?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-4 shadow-sm ${attention && value > 0 ? 'border-destructive/30 bg-destructive/5' : 'border-border bg-card'}`}>
      <div className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <span>{label}</span><Icon size={17} className={attention && value > 0 ? 'text-destructive' : 'text-primary'} />
      </div>
      <div className={`mt-2 text-3xl font-bold tabular-nums ${attention && value > 0 ? 'text-destructive' : 'text-foreground'}`}>{value}</div>
    </div>
  );
}

export default function CommandCenterPage() {
  const { can } = useAuth();
  const [data, setData] = useState<CommandCenterSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [callOff, setCallOff] = useState<{ shiftId: string; guardId: string; guardName: string } | null>(null);
  const [reason, setReason] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const [nowMs, setNowMs] = useState(0);

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    try {
      setData(await getCommandCenter());
      setNowMs(Date.now());
      setError('');
    } catch (cause) {
      setError(getApiErrorMessage(cause, 'Could not load the command center.'));
      setNowMs(Date.now());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
    const timer = window.setInterval(() => void load(), ADMIN_LOCATION_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const points: MapPoint[] = useMemo(() => (data?.patrols.activeRuns ?? [])
    .filter((run) => run.location?.latitude != null && run.location.longitude != null)
    .map((run) => {
      const location = run.location!;
      const stale = !location.at || nowMs - new Date(location.at).getTime() > LOCATION_STALE_THRESHOLD_MS;
      return {
        id: run.id,
        latitude: location.latitude!,
        longitude: location.longitude!,
        label: run.guard?.name ?? 'Unknown guard',
        sublabel: `${run.site?.name ?? 'Unknown site'} · ${run.checkpoints.scanned}/${run.checkpoints.total} checkpoints · ${location.at ? since(location.at, nowMs) : 'time unknown'}`,
        tone: stale ? 'issue' : 'guard',
        pulse: !stale,
      };
    }), [data, nowMs]);

  async function submitCallOff() {
    if (!callOff) return;
    setBusy(true);
    try {
      await recordShiftCallOff(callOff.shiftId, callOff.guardId, reason);
      toast.success(`${callOff.guardName}'s call-off recorded`);
      setCallOff(null);
      setReason('');
      await load();
    } catch (cause) {
      toast.error(getApiErrorMessage(cause, 'Could not record call-off.'));
    } finally {
      setBusy(false);
    }
  }

  const activeShifts = data?.shifts.filter((shift) => new Date(shift.startTime).getTime() <= nowMs) ?? [];
  const coverageGaps = data?.shifts.filter((shift) => shift.assignedGuards < shift.requiredGuards).length ?? 0;
  const overdue = data?.shifts.reduce((count, shift) => count + shift.assignments.filter((assignment) => assignment.overdue).length, 0) ?? 0;
  const openIncidents = data?.incidents.filter((incident) => incident.status === 'submitted' || incident.status === 'under_review') ?? [];

  return (
    <DashboardLayout requiredModule="GUARD_TOUR" requiredPermissions={['shifts.view', 'incidents.view', 'patrols.view']}>
      <PageHeader title="Command Center" description="Shift coverage, field activity, and urgent events in one live view." />
      {loading && !data ? <LoadingState label="Loading operations…" /> : error && !data ? <ErrorState message={error} onRetry={() => load(true)} /> : data ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-success" />Updated {since(data.generatedAt, nowMs)} · refreshes every 15 seconds</span>
            <span>Coverage window: now through {new Date(data.windowEndsAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </div>
          {error && <div role="status" className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">Refresh failed: {error}. Showing the last successful snapshot.</div>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Metric label="Active shifts" value={activeShifts.length} icon={CalendarClock} />
            <Metric label="Coverage gaps" value={coverageGaps} icon={AlertTriangle} attention />
            <Metric label="Late check-ins" value={overdue} icon={Clock3} attention />
            <Metric label="Emergency alerts" value={data.alerts.length} icon={Siren} attention />
            <Metric label="Open incidents" value={data.openIncidentCount} icon={Activity} attention />
            <Metric label="Active patrols" value={data.patrols.summary.activeRuns} icon={Radio} />
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
            <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-section-title">Coverage and check-ins</h2><Link href="/shifts" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Manage shifts <ArrowUpRight size={14} /></Link></div>
              {data.shifts.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No shifts active or starting in the next 24 hours.</p> : (
                <div className="max-h-[520px] space-y-3 overflow-y-auto pr-1">
                  {data.shifts.map((shift) => {
                    const isActive = new Date(shift.startTime).getTime() <= nowMs;
                    const gap = Math.max(0, shift.requiredGuards - shift.assignedGuards);
                    return <div key={shift.id} className="rounded-lg border border-border p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div><div className="font-semibold text-foreground">{shift.site.name}</div><div className="text-xs text-muted-foreground">{isActive ? 'On duty' : 'Upcoming'} · {time(shift.startTime)}–{time(shift.endTime)}</div></div>
                        <div className="flex flex-wrap gap-2 text-xs font-semibold"><span className={gap ? 'rounded-full bg-destructive/10 px-2 py-1 text-destructive' : 'rounded-full bg-success/10 px-2 py-1 text-success'}>{shift.assignedGuards}/{shift.requiredGuards} staffed{gap ? ` · ${gap} open` : ''}</span><span className="rounded-full bg-primary/10 px-2 py-1 text-primary">{shift.checkedInGuards} checked in</span></div>
                      </div>
                      {shift.assignments.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{shift.assignments.map((assignment) => <div key={assignment.guardId} className="inline-flex items-center gap-2 rounded-md bg-muted px-2.5 py-1.5 text-xs"><span className="font-medium">{assignment.guardName}</span><span className={assignment.overdue ? 'text-destructive' : 'text-muted-foreground'}>{assignment.checkOutAt ? 'checked out' : assignment.checkInAt ? `in ${time(assignment.checkInAt)}` : assignment.overdue ? 'late' : 'awaiting check-in'}</span>{can('shifts.assign') && !assignment.checkInAt && <button type="button" onClick={() => { setCallOff({ shiftId: shift.id, guardId: assignment.guardId, guardName: assignment.guardName }); setReason(''); }} className="font-semibold text-primary hover:underline">Call-off</button>}</div>)}</div>}
                    </div>;
                  })}
                </div>
              )}
            </section>
            <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-section-title">Needs attention</h2><div className="flex gap-3"><Link href="/emergency-alerts" className="text-sm font-semibold text-primary hover:underline">Alerts</Link><Link href="/incidents" className="text-sm font-semibold text-primary hover:underline">Incidents</Link></div></div>
              <div className="max-h-[520px] space-y-2 overflow-y-auto">
                {data.alerts.map((alert) => <Link key={alert.id} href="/emergency-alerts" className="block rounded-lg border border-destructive/25 bg-destructive/5 p-3 hover:border-destructive/50"><div className="flex items-center gap-2 font-semibold text-destructive"><Siren size={16} />{alert.status === 'ACTIVE' ? 'Unacknowledged emergency' : 'Emergency in progress'}</div><div className="mt-1 text-sm">{alert.guardName}{alert.siteName ? ` · ${alert.siteName}` : ''}</div><div className="mt-1 text-xs text-muted-foreground">{since(alert.triggeredAt, nowMs)}</div></Link>)}
                {openIncidents.slice(0, 8).map((incident) => <Link key={incident.id} href={`/incidents/${incident.id}`} className="block rounded-lg border border-border p-3 hover:border-primary/40"><div className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{incident.title}</span><span className="text-xs uppercase text-warning">{incident.severity}</span></div><div className="mt-1 text-xs text-muted-foreground">{incident.site.name} · {incident.guard.name} · {since(incident.createdAt, nowMs)}</div></Link>)}
                {data.alerts.length === 0 && data.openIncidentCount === 0 && <div className="flex items-center gap-2 rounded-lg bg-success/10 p-4 text-sm text-success"><CheckCircle2 size={17} />No active alerts or open incidents.</div>}
              </div>
            </section>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
            <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between"><div><h2 className="text-section-title">Patrol positions</h2><p className="mt-1 text-xs text-muted-foreground">Positions only appear while a patrol is active.</p></div><Link href="/patrol/monitor" className="text-sm font-semibold text-primary hover:underline">Patrol monitor</Link></div>
              <PatrolMap points={points} focusId={focusId} focusNonce={focusNonce} missingCoordinatesCount={data.patrols.activeRuns.length - points.length} heightClassName="h-[360px]" emptyTitle="No active patrol positions" emptyHint="Guards appear after starting a patrol and reporting a position." />
              <PatrolMapLegend className="mt-3" items={[{ tone: 'guard', label: 'Recent patrol position' }, { tone: 'issue', label: 'Last known (stale)' }]} />
              {data.patrols.activeRuns.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{data.patrols.activeRuns.map((run) => <button key={run.id} type="button" disabled={!points.some((point) => point.id === run.id)} onClick={() => { setFocusId(run.id); setFocusNonce((value) => value + 1); }} className="rounded-md border border-border px-2.5 py-1.5 text-xs hover:border-primary disabled:opacity-50">{run.guard?.name ?? 'Guard'} · {run.checkpoints.scanned}/{run.checkpoints.total} checkpoints{!run.location?.at && <MapPinOff size={12} className="ml-1 inline" />}</button>)}</div>}
            </section>
            <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="mb-4 flex items-center justify-between"><h2 className="text-section-title">Call-offs</h2><span className="text-xs text-muted-foreground">Last 24 hours</span></div>
              {data.callOffs.length === 0 ? <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">No call-offs recorded recently.</p> : <div className="max-h-[400px] space-y-2 overflow-y-auto">{data.callOffs.map((item) => <Link key={item.id} href="/shifts" className="block rounded-lg border border-border p-3 hover:border-primary/40"><div className="flex items-center gap-2 font-semibold"><UserX size={16} className="text-warning" />{item.guardName}</div><div className="mt-1 text-sm">{item.siteName} · shift {time(item.shiftStartTime)}</div>{item.reason && <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>}<div className="mt-1 text-xs text-muted-foreground">Reported {since(item.reportedAt, nowMs)}</div></Link>)}</div>}
            </section>
          </div>

          <p className="text-xs text-muted-foreground">Emergency alerts can include a location snapshot captured during a patrol. This map shows only active patrol positions; it does not track guards between patrols.</p>
        </div>
      ) : null}
      {callOff && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setCallOff(null); }}><div role="dialog" aria-modal="true" aria-labelledby="call-off-title" className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-xl"><h2 id="call-off-title" className="text-lg font-bold">Record call-off</h2><p className="mt-1 text-sm text-muted-foreground">Remove {callOff.guardName} from this shift and reopen their coverage slot.</p><label htmlFor="call-off-reason" className="mt-4 block text-sm font-medium">Reason (optional)</label><textarea id="call-off-reason" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /><div className="mt-4 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setCallOff(null)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button type="button" disabled={busy} onClick={() => void submitCallOff()} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? 'Recording…' : 'Record call-off'}</button></div></div></div>}
    </DashboardLayout>
  );
}
