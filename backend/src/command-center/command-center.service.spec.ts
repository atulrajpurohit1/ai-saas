import { BadRequestException } from '@nestjs/common';
import { CommandCenterService } from './command-center.service';
import { PrismaService } from '../prisma/prisma.service';
import { PatrolsService } from '../patrols/patrols.service';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { ActiveUser } from '../auth/interfaces/active-user.interface';

describe('CommandCenterService call-offs', () => {
  const user: ActiveUser = {
    sub: 'admin-1', tenantId: 'tenant-1', role: 'admin', branchId: 'branch-1',
  };
  const shift = {
    id: 'shift-1', status: 'assigned', endTime: new Date(Date.now() + 3_600_000),
    requiredGuards: 2,
    assignments: [{ id: 'assignment-1', guard: { name: 'Alex' } }],
    attendanceEvents: [],
  };

  function setup(checkedIn = 0) {
    const tx = {
      attendanceEvent: { count: jest.fn().mockResolvedValue(checkedIn) },
      assignment: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        count: jest.fn().mockResolvedValue(1),
      },
      shiftCallOff: { create: jest.fn().mockResolvedValue({ id: 'calloff-1' }) },
      shift: { update: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      shift: { findFirst: jest.fn().mockResolvedValue(shift) },
      $transaction: jest.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
    };
    const audit = { log: jest.fn().mockResolvedValue(undefined) };
    const entitlements = { hasAnyModule: jest.fn().mockResolvedValue(true) };
    const service = new CommandCenterService(
      prisma as unknown as PrismaService,
      {} as PatrolsService,
      audit as unknown as AuditService,
      entitlements as unknown as EntitlementsService,
    );
    return { service, prisma, tx, audit };
  }

  it('records the call-off and reopens the vacated slot', async () => {
    const { service, prisma, tx, audit } = setup();
    await service.recordCallOff(user, 'shift-1', 'guard-1', 'Sick');

    expect(prisma.shift.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        tenantId: 'tenant-1',
        OR: [{ branchId: 'branch-1' }, { branchId: null }],
      }),
    }));
    expect(tx.assignment.deleteMany).toHaveBeenCalledTimes(1);
    expect(tx.shiftCallOff.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      tenantId: 'tenant-1', shiftId: 'shift-1', guardId: 'guard-1', reason: 'Sick',
    }) });
    expect(tx.shift.update).toHaveBeenCalledWith({
      where: { id: 'shift-1' }, data: { status: 'open' },
    });
    expect(audit.log).toHaveBeenCalledTimes(1);
  });

  it('refuses a check-in recorded before the assignment is removed', async () => {
    const { service, tx } = setup(1);
    await expect(service.recordCallOff(user, 'shift-1', 'guard-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.assignment.deleteMany).not.toHaveBeenCalled();
    expect(tx.shiftCallOff.create).not.toHaveBeenCalled();
  });
});
