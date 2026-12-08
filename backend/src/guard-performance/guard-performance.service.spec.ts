import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActiveUser } from '../auth/interfaces/active-user.interface';
import { GuardPerformanceService } from './guard-performance.service';

const owner: ActiveUser = {
  sub: 'user-1',
  tenantId: 'tenant-1',
  role: 'Super Admin',
  isSuperAdmin: true,
};

const query = {
  from: '2026-01-01T00:00:00.000Z',
  to: '2026-02-01T00:00:00.000Z',
  timeZone: 'UTC',
};

function setup(shifts: unknown[] = []) {
  const prisma = {
    guard: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'guard-1', name: 'Alex', branchId: 'branch-1' },
        { id: 'guard-2', name: 'Sam', branchId: 'branch-1' },
      ]),
    },
    shift: { findMany: jest.fn().mockResolvedValue(shifts) },
    branch: { findMany: jest.fn().mockResolvedValue([]) },
    site: { findMany: jest.fn().mockResolvedValue([]) },
  };
  return {
    prisma,
    service: new GuardPerformanceService(prisma as unknown as PrismaService),
  };
}

describe('GuardPerformanceService', () => {
  it('calculates officer, firm, and weekly metrics without treating an incident as a penalty', async () => {
    const { service } = setup([
      {
        id: 'shift-1',
        startTime: new Date('2026-01-05T10:00:00.000Z'),
        assignments: [{ guardId: 'guard-1' }, { guardId: 'guard-2' }],
        attendanceEvents: [
          {
            guardId: 'guard-1',
            timestamp: new Date('2026-01-05T10:06:00.000Z'),
          },
        ],
        patrolRuns: [
          {
            guardId: 'guard-1',
            status: 'completed',
            events: [{ status: 'completed' }, { status: 'missed' }],
          },
        ],
        incidents: [{ guardId: 'guard-1' }],
      },
    ]);
    const result = await service.report(owner, query);

    expect(result.summary).toMatchObject({
      scheduled: 2,
      attended: 1,
      noShows: 1,
      late: 1,
      attendanceRate: 50,
      onTimeRate: 0,
      completedPatrols: 1,
      missedCheckpoints: 1,
      incidentsFiled: 1,
    });
    expect(
      result.officers.find((officer) => officer.id === 'guard-1'),
    ).toMatchObject({
      scheduled: 1,
      attended: 1,
      late: 1,
      noShows: 0,
      incidentsFiled: 1,
    });
    expect(
      result.trend.find((week) => week.weekStart === '2026-01-05'),
    ).toMatchObject({
      scheduled: 2,
      attended: 1,
      completedPatrols: 1,
    });
    expect(
      result.trend.find((week) => week.weekStart === '2026-01-12'),
    ).toMatchObject({
      scheduled: 0,
      attendanceRate: null,
    });
  });

  it('does not count future assignments as no-shows', async () => {
    const future = new Date(Date.now() + 86_400_000);
    const { service } = setup([
      {
        id: 'future',
        startTime: future,
        assignments: [{ guardId: 'guard-1' }],
        attendanceEvents: [],
        patrolRuns: [],
        incidents: [],
      },
    ]);
    const result = await service.report(owner, {
      from: new Date(Date.now() - 86_400_000).toISOString(),
      to: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      timeZone: 'UTC',
    });
    expect(result.summary).toMatchObject({
      scheduled: 0,
      noShows: 0,
      attendanceRate: null,
    });
  });

  it('buckets a shift by its local week and applies the site filter at the database', async () => {
    const { service, prisma } = setup([
      {
        id: 'shift-1',
        startTime: new Date('2026-01-04T20:00:00.000Z'),
        assignments: [{ guardId: 'guard-1' }],
        attendanceEvents: [],
        patrolRuns: [],
        incidents: [],
      },
    ]);
    const result = await service.report(owner, {
      from: '2026-01-04T18:30:00.000Z',
      to: '2026-01-06T18:30:00.000Z',
      timeZone: 'Asia/Kolkata',
      siteId: 'site-1',
    });
    const call = prisma.shift.findMany.mock.calls[0] as unknown as [
      { where: { siteId: string } },
    ];
    expect(call[0].where.siteId).toBe('site-1');
    expect(
      result.trend.find((week) => week.weekStart === '2026-01-05'),
    ).toMatchObject({ scheduled: 1 });
  });

  it('enforces branch scope in the shift query and rejects another branch', async () => {
    const { service, prisma } = setup();
    const branchUser = { ...owner, isSuperAdmin: false, branchId: 'branch-1' };
    await service.report(branchUser, { ...query, branchId: 'branch-1' });
    const call = prisma.shift.findMany.mock.calls[0] as unknown as [
      { where: { tenantId: string; AND: unknown[] } },
    ];
    expect(call[0].where.tenantId).toBe('tenant-1');
    expect(call[0].where.AND).toEqual([
      { OR: [{ branchId: 'branch-1' }, { branchId: null }] },
      { branchId: 'branch-1' },
    ]);
    await expect(
      service.report(branchUser, { ...query, branchId: 'branch-2' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects an inaccessible officer and invalid ranges', async () => {
    const { service } = setup();
    await expect(
      service.report(owner, { ...query, guardId: 'other-tenant-guard' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.report(owner, { ...query, to: query.from }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.report(owner, { ...query, timeZone: 'Invalid/Zone' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
