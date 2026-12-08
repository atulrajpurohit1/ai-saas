import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActiveUser } from '../auth/interfaces/active-user.interface';
import { branchWhere } from '../branches/branch-scope';
import { NO_SHOW_GRACE_MINUTES } from '../shifts/shift-staffing';

const LATE_MINUTES = 5;
const MAX_DAYS = 366;
const DAY_MS = 86_400_000;

type ReportQuery = {
  from: string;
  to: string;
  timeZone: string;
  branchId?: string;
  siteId?: string;
  guardId?: string;
};

type Counts = {
  scheduled: number;
  attended: number;
  onTime: number;
  late: number;
  completedPatrols: number;
  missedCheckpoints: number;
  incidentsFiled: number;
};

function emptyCounts(): Counts {
  return {
    scheduled: 0,
    attended: 0,
    onTime: 0,
    late: 0,
    completedPatrols: 0,
    missedCheckpoints: 0,
    incidentsFiled: 0,
  };
}

function metrics(counts: Counts) {
  return {
    ...counts,
    noShows: counts.scheduled - counts.attended,
    attendanceRate: counts.scheduled
      ? Math.round((counts.attended / counts.scheduled) * 1000) / 10
      : null,
    onTimeRate: counts.attended
      ? Math.round((counts.onTime / counts.attended) * 1000) / 10
      : null,
  };
}

function addCounts(target: Counts, source: Counts) {
  for (const key of Object.keys(target) as (keyof Counts)[]) {
    target[key] += source[key];
  }
}

function weekStart(localDate: string) {
  const date = new Date(`${localDate}T00:00:00.000Z`);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceMonday);
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class GuardPerformanceService {
  constructor(private readonly prisma: PrismaService) {}

  async options(user: ActiveUser) {
    const [branches, sites, guards] = await Promise.all([
      this.prisma.branch.findMany({
        where: {
          tenantId: user.tenantId,
          ...(user.isSuperAdmin ? {} : { id: user.branchId || '__none__' }),
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.site.findMany({
        where: { tenantId: user.tenantId, ...branchWhere(user) },
        select: { id: true, name: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.guard.findMany({
        where: { tenantId: user.tenantId, ...branchWhere(user) },
        select: { id: true, name: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { branches, sites, guards };
  }

  async report(user: ActiveUser, query: ReportQuery) {
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (
      !query.from ||
      !query.to ||
      !Number.isFinite(from.getTime()) ||
      !Number.isFinite(to.getTime()) ||
      to <= from ||
      to.getTime() - from.getTime() > MAX_DAYS * DAY_MS + 2 * 60 * 60_000
    ) {
      throw new BadRequestException(
        'Choose a valid date range of at most 366 days.',
      );
    }

    const timeZone = query.timeZone || 'UTC';
    try {
      new Intl.DateTimeFormat('en-US', { timeZone });
    } catch {
      throw new BadRequestException('Choose a valid time zone.');
    }
    const dateParts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const localDate = (at: Date) => {
      const parts = dateParts.formatToParts(at);
      const value = (type: string) =>
        parts.find((part) => part.type === type)!.value;
      return `${value('year')}-${value('month')}-${value('day')}`;
    };

    // Apply the user's access scope first; an explicit branch narrows it further.
    const branchScope = branchWhere(user, query.branchId);
    const shiftWhere = {
      tenantId: user.tenantId,
      startTime: { gte: from, lt: to },
      status: { not: 'cancelled' },
      ...(query.siteId ? { siteId: query.siteId } : {}),
      ...(query.guardId
        ? {
            OR: [
              { assignments: { some: { guardId: query.guardId } } },
              { patrolRuns: { some: { guardId: query.guardId } } },
              { incidents: { some: { guardId: query.guardId } } },
            ],
          }
        : {}),
      AND: [
        branchScope,
        ...(query.branchId ? [{ branchId: query.branchId }] : []),
      ],
    };

    const [guards, shifts] = await Promise.all([
      this.prisma.guard.findMany({
        where: { tenantId: user.tenantId, ...branchWhere(user) },
        select: { id: true, name: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.shift.findMany({
        where: shiftWhere,
        select: {
          id: true,
          startTime: true,
          assignments: {
            ...(query.guardId ? { where: { guardId: query.guardId } } : {}),
            select: { guardId: true },
          },
          attendanceEvents: {
            where: {
              type: 'CHECK_IN',
              ...(query.guardId ? { guardId: query.guardId } : {}),
            },
            select: { guardId: true, timestamp: true },
          },
          patrolRuns: {
            ...(query.guardId ? { where: { guardId: query.guardId } } : {}),
            select: {
              guardId: true,
              status: true,
              events: { select: { status: true } },
            },
          },
          incidents: {
            ...(query.guardId ? { where: { guardId: query.guardId } } : {}),
            select: { guardId: true },
          },
        },
        orderBy: { startTime: 'asc' },
      }),
    ]);

    const visibleGuards = new Map(guards.map((guard) => [guard.id, guard]));
    if (query.guardId && !visibleGuards.has(query.guardId)) {
      throw new NotFoundException('Officer not found');
    }
    const byGuard = new Map<string, Counts>();
    const byWeek = new Map<string, Counts>();
    const total = emptyCounts();
    const now = Date.now();

    for (const shift of shifts) {
      const week = weekStart(localDate(shift.startTime));
      const weekly = byWeek.get(week) ?? emptyCounts();
      byWeek.set(week, weekly);
      const due =
        shift.startTime.getTime() + NO_SHOW_GRACE_MINUTES * 60_000 < now;
      const checkIns = new Map(
        shift.attendanceEvents.map((event) => [event.guardId, event.timestamp]),
      );
      const patrols = new Map<string, { completed: number; missed: number }>();
      for (const run of shift.patrolRuns) {
        const entry = patrols.get(run.guardId) ?? { completed: 0, missed: 0 };
        if (run.status === 'completed') entry.completed++;
        entry.missed += run.events.filter(
          (event) => event.status === 'missed',
        ).length;
        patrols.set(run.guardId, entry);
      }
      const incidents = new Map<string, number>();
      for (const incident of shift.incidents) {
        incidents.set(
          incident.guardId,
          (incidents.get(incident.guardId) ?? 0) + 1,
        );
      }

      const shiftGuards = new Set([
        ...shift.assignments.map((assignment) => assignment.guardId),
        ...patrols.keys(),
        ...incidents.keys(),
      ]);
      for (const guardId of shiftGuards) {
        if (
          !visibleGuards.has(guardId) ||
          (query.guardId && query.guardId !== guardId)
        )
          continue;
        const counts = byGuard.get(guardId) ?? emptyCounts();
        byGuard.set(guardId, counts);
        const delta = emptyCounts();
        const assigned = shift.assignments.some(
          (assignment) => assignment.guardId === guardId,
        );
        if (assigned && due) {
          delta.scheduled = 1;
          const checkIn = checkIns.get(guardId);
          if (checkIn) {
            delta.attended = 1;
            if (
              checkIn.getTime() <=
              shift.startTime.getTime() + LATE_MINUTES * 60_000
            ) {
              delta.onTime = 1;
            } else {
              delta.late = 1;
            }
          }
        }
        delta.completedPatrols = patrols.get(guardId)?.completed ?? 0;
        delta.missedCheckpoints = patrols.get(guardId)?.missed ?? 0;
        delta.incidentsFiled = incidents.get(guardId) ?? 0;
        addCounts(counts, delta);
        addCounts(weekly, delta);
        addCounts(total, delta);
      }
    }

    const weeks = new Map<string, Counts>();
    const startDay = new Date(`${localDate(from)}T00:00:00.000Z`);
    const endDay = new Date(
      `${localDate(new Date(to.getTime() - 1))}T00:00:00.000Z`,
    );
    for (let day = startDay.getTime(); day <= endDay.getTime(); day += DAY_MS) {
      const key = weekStart(new Date(day).toISOString().slice(0, 10));
      if (!weeks.has(key)) weeks.set(key, byWeek.get(key) ?? emptyCounts());
    }

    const officers = guards
      .filter((guard) => !query.guardId || guard.id === query.guardId)
      .filter(
        (guard) =>
          !query.branchId ||
          guard.branchId === query.branchId ||
          byGuard.has(guard.id),
      )
      .filter((guard) => !query.siteId || byGuard.has(guard.id))
      .map((guard) => ({
        id: guard.id,
        name: guard.name,
        branchId: guard.branchId,
        ...metrics(byGuard.get(guard.id) ?? emptyCounts()),
      }));

    return {
      summary: metrics(total),
      officers,
      trend: Array.from(weeks, ([weekStart, counts]) => ({
        weekStart,
        ...metrics(counts),
      })),
      definitions: {
        period:
          'All figures are attributed to shifts whose start time falls within the selected dates. Cancelled shifts are excluded.',
        scheduled: `Currently recorded assignments to shifts whose start is more than ${NO_SHOW_GRACE_MINUTES} minutes past. Upcoming shifts are excluded.`,
        attendanceRate:
          'Attended shifts divided by scheduled shifts. No rate is shown when there are no scheduled shifts.',
        onTimeRate: `Check-ins within ${LATE_MINUTES} minutes after shift start, divided by attended shifts. Early check-ins count as on time.`,
        late: `Check-ins more than ${LATE_MINUTES} minutes after shift start.`,
        noShows:
          'Scheduled shifts with no check-in recorded. A late arrival stops counting as a no-show.',
        completedPatrols:
          'Patrol runs marked completed on shifts in the reporting period.',
        missedCheckpoints:
          'Checkpoint events marked missed on those patrol runs.',
        incidentsFiled:
          'Incident reports filed by officers on shifts in the reporting period. A report is not treated as a performance penalty.',
      },
    };
  }
}
