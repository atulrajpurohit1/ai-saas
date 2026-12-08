'use client';

import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import DateField from '@/components/DateField';
import ErrorState from '@/components/ErrorState';
import LoadingState from '@/components/LoadingState';
import TableScroll from '@/components/TableScroll';
import TrendAreaChart from '@/components/charts/TrendAreaChart';
import {
  getPerformanceOptions,
  getPerformanceReport,
  PerformanceMetrics,
  PerformanceOptions,
  PerformanceReport,
} from '@/lib/guard-performance';
import { getApiErrorMessage } from '@/lib/api-error';
import { useAuth } from '@/context/AuthContext';
import { ChartNoAxesCombined, RotateCcw } from 'lucide-react';

function localIsoDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function defaultStart() {
  const date = new Date();
  date.setDate(date.getDate() - 29);
  return localIsoDate(date);
}

function dayBoundary(date: string, nextDay = false) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day + (nextDay ? 1 : 0)).toISOString();
}

function percent(value: number | null) {
  return value === null ? '—' : `${value.toFixed(1)}%`;
}

function weekLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${value}T00:00:00Z`));
}

function MetricCard({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-foreground">{value}</p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
    </div>
  );
}

const selectClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

export default function GuardPerformancePage() {
  const { user } = useAuth();
  const [fromDate, setFromDate] = useState(defaultStart);
  const [toDate, setToDate] = useState(() => localIsoDate(new Date()));
  const [branchId, setBranchId] = useState('');
  const [siteId, setSiteId] = useState('');
  const [guardId, setGuardId] = useState('');
  const [options, setOptions] = useState<PerformanceOptions | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [reportError, setReportError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    getPerformanceOptions()
      .then((data) => { if (active) setOptions(data); })
      .catch((error) => { if (active) setOptionsError(getApiErrorMessage(error, 'Could not load filters.')); });
    return () => { active = false; };
  }, [retry]);

  const rangeError = useMemo(() => {
    if (!fromDate || !toDate) return 'Enter both dates.';
    const start = new Date(dayBoundary(fromDate));
    const end = new Date(dayBoundary(toDate, true));
    if (end <= start) return 'The end date must be on or after the start date.';
    if (end.getTime() - start.getTime() > 366 * 86_400_000 + 2 * 60 * 60_000) return 'Choose a range of at most 366 days.';
    return '';
  }, [fromDate, toDate]);

  useEffect(() => {
    if (rangeError) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    setReportError('');
    getPerformanceReport({
      from: dayBoundary(fromDate),
      to: dayBoundary(toDate, true),
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      ...(branchId ? { branch_id: branchId } : {}),
      ...(siteId ? { site_id: siteId } : {}),
      ...(guardId ? { guard_id: guardId } : {}),
    })
      .then((data) => { if (active) setReport(data); })
      .catch((error) => { if (active) setReportError(getApiErrorMessage(error, 'Could not load officer performance.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fromDate, toDate, branchId, siteId, guardId, rangeError, retry]);

  const sites = options?.sites.filter((site) => !branchId || !site.branchId || site.branchId === branchId) ?? [];
  const guards = options?.guards.filter((guard) => !branchId || !guard.branchId || guard.branchId === branchId) ?? [];
  const summary: PerformanceMetrics | null = report?.summary ?? null;
  const selectedGuard = options?.guards.find((guard) => guard.id === guardId);

  return (
    <DashboardLayout requiredModule="GUARD_TOUR" requiredPermissions="guards.view">
      <PageHeader
        title="Officer Performance"
        description="See attendance and field activity across the firm or for one officer. Figures follow the shift start date in your local time zone."
        icon={ChartNoAxesCombined}
      />

      <section aria-label="Performance filters" className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="block space-y-1.5 text-sm font-medium text-foreground">
            <span>From</span>
            <DateField value={fromDate} onChange={setFromDate} required />
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-foreground">
            <span>To</span>
            <DateField value={toDate} onChange={setToDate} required />
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-foreground">
            <span>Branch</span>
            <select className={selectClass} value={branchId} onChange={(event) => { setBranchId(event.target.value); setSiteId(''); setGuardId(''); }}>
              <option value="">All branches</option>
              {options?.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-foreground">
            <span>Site</span>
            <select className={selectClass} value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">All sites</option>
              {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-foreground">
            <span>Officer</span>
            <select className={selectClass} value={guardId} onChange={(event) => setGuardId(event.target.value)}>
              <option value="">All officers</option>
              {guards.map((guard) => <option key={guard.id} value={guard.id}>{guard.name}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Date fields use DD-MM-YYYY. The selected range includes both dates.</p>
          <button type="button" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline" onClick={() => { setFromDate(defaultStart()); setToDate(localIsoDate(new Date())); setBranchId(''); setSiteId(''); setGuardId(''); }}>
            <RotateCcw size={15} aria-hidden="true" /> Reset filters
          </button>
        </div>
        {rangeError && <p role="alert" className="mt-3 text-sm text-destructive">{rangeError}</p>}
        {optionsError && <p role="alert" className="mt-3 text-sm text-destructive">{optionsError}</p>}
      </section>

      <div className="mt-6">
        {loading ? <LoadingState label="Loading performance report…" /> : reportError ? (
          <ErrorState message={reportError} onRetry={() => setRetry((value) => value + 1)} />
        ) : report && summary && !rangeError ? (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-foreground">{selectedGuard ? `${selectedGuard.name}'s results` : user?.isSuperAdmin ? 'Firm-wide results' : 'Accessible operations'}</h2>
              <p className="text-sm text-muted-foreground">{fromDate} through {toDate} · {report.officers.length} officers shown</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <MetricCard label="Attendance rate" value={percent(summary.attendanceRate)} detail={`${summary.attended} attended / ${summary.scheduled} scheduled`} />
              <MetricCard label="On-time rate" value={percent(summary.onTimeRate)} detail={`${summary.onTime} on time / ${summary.attended} attended`} />
              <MetricCard label="No-shows" value={summary.noShows} detail="Due shifts without a check-in" />
              <MetricCard label="Late check-ins" value={summary.late} detail="More than 5 minutes after shift start" />
              <MetricCard label="Completed patrols" value={summary.completedPatrols} detail="Runs marked completed" />
              <MetricCard label="Missed checkpoints" value={summary.missedCheckpoints} detail="Checkpoint events marked missed" />
              <MetricCard label="Incident reports" value={summary.incidentsFiled} detail="Reports filed, not a penalty" />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
                <h3 className="font-semibold text-foreground">Weekly attended shifts</h3>
                <p className="mb-4 text-xs text-muted-foreground">Check-ins for due assignments each week</p>
                <TrendAreaChart points={report.trend.map((week) => ({ label: weekLabel(week.weekStart), value: week.attended }))} seriesColor="#4f46e5" emptyMessage="No attended shifts in this range." />
              </section>
              <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
                <h3 className="font-semibold text-foreground">Weekly completed patrols</h3>
                <p className="mb-4 text-xs text-muted-foreground">Completed runs on shifts starting each week</p>
                <TrendAreaChart points={report.trend.map((week) => ({ label: weekLabel(week.weekStart), value: week.completedPatrols }))} seriesColor="#059669" emptyMessage="No completed patrols in this range." />
              </section>
            </div>

            <section className="rounded-xl border border-border bg-card shadow-sm">
              <div className="border-b border-border p-4 sm:p-5">
                <h3 className="font-semibold text-foreground">Weekly trend detail</h3>
                <p className="text-xs text-muted-foreground">Counts alongside the charts, including missed checkpoints and incident reports.</p>
              </div>
              <TableScroll>
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>
                    {['Week of', 'Scheduled', 'Attended', 'Attendance', 'Late', 'Patrols', 'Missed checkpoints', 'Incidents'].map((label) => <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {report.trend.map((week) => <tr key={week.weekStart}>
                      <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium text-foreground">{weekLabel(week.weekStart)}</th>
                      <td className="px-4 py-3 tabular-nums">{week.scheduled}</td><td className="px-4 py-3 tabular-nums">{week.attended}</td>
                      <td className="px-4 py-3 tabular-nums">{percent(week.attendanceRate)}</td><td className="px-4 py-3 tabular-nums">{week.late}</td>
                      <td className="px-4 py-3 tabular-nums">{week.completedPatrols}</td><td className="px-4 py-3 tabular-nums">{week.missedCheckpoints}</td>
                      <td className="px-4 py-3 tabular-nums">{week.incidentsFiled}</td>
                    </tr>)}
                  </tbody>
                </table>
              </TableScroll>
            </section>

            <section className="rounded-xl border border-border bg-card shadow-sm">
              <div className="border-b border-border p-4 sm:p-5">
                <h3 className="font-semibold text-foreground">Officer results</h3>
                <p className="text-xs text-muted-foreground">Select an officer to view their trend. A dash means no eligible shifts for that rate.</p>
              </div>
              {report.officers.length ? <TableScroll>
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>
                    {['Officer', 'Scheduled', 'Attended', 'Attendance', 'On time', 'No-shows', 'Patrols', 'Missed checkpoints', 'Incidents'].map((label) => <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {report.officers.map((officer) => <tr key={officer.id}>
                      <th scope="row" className="px-4 py-3 font-medium"><button type="button" className="text-left text-primary hover:underline" onClick={() => setGuardId(officer.id)}>{officer.name}</button></th>
                      <td className="px-4 py-3 tabular-nums">{officer.scheduled}</td><td className="px-4 py-3 tabular-nums">{officer.attended}</td>
                      <td className="px-4 py-3 tabular-nums">{percent(officer.attendanceRate)}</td><td className="px-4 py-3 tabular-nums">{percent(officer.onTimeRate)}</td>
                      <td className="px-4 py-3 tabular-nums">{officer.noShows}</td><td className="px-4 py-3 tabular-nums">{officer.completedPatrols}</td>
                      <td className="px-4 py-3 tabular-nums">{officer.missedCheckpoints}</td><td className="px-4 py-3 tabular-nums">{officer.incidentsFiled}</td>
                    </tr>)}
                  </tbody>
                </table>
              </TableScroll> : <p className="p-5 text-sm text-muted-foreground">No officers match these filters.</p>}
            </section>

            <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <h3 className="font-semibold text-foreground">How these metrics are calculated</h3>
              <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
                {Object.entries(report.definitions).map(([key, definition]) => <div key={key}>
                  <dt className="font-medium text-foreground">{({ period: 'Reporting period', scheduled: 'Scheduled shifts', attendanceRate: 'Attendance rate', onTimeRate: 'On-time rate', late: 'Late check-ins', noShows: 'No-shows', completedPatrols: 'Completed patrols', missedCheckpoints: 'Missed checkpoints', incidentsFiled: 'Incident reports' } as Record<string, string>)[key] ?? key}</dt>
                  <dd className="mt-1 leading-6 text-muted-foreground">{definition}</dd>
                </div>)}
              </dl>
            </section>
          </div>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
