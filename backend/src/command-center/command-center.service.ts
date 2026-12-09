import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActiveUser } from '../auth/interfaces/active-user.interface';
import { branchWhere } from '../branches/branch-scope';
import { PatrolsService } from '../patrols/patrols.service';
import { AuditService } from '../audit/audit.service';
import { staffingStatus } from '../shifts/shift-staffing';
import { Prisma } from '@prisma/client';
import { EntitlementsService } from '../entitlements/entitlements.service';

@Injectable()
export class CommandCenterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patrols: PatrolsService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private async requireShiftModule(user: ActiveUser) {
    if (!(await this.entitlements.hasAnyModule(user.tenantId, ['FINANCE']))) {
      throw new ForbiddenException('The Operations module is required for shift coverage.');
    }
  }

  async snapshot(user: ActiveUser) {
    await this.requireShiftModule(user);
    const now = new Date();
    const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const recent = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const scope = branchWhere(user);
    const [shifts, incidents, openIncidentCount, alerts, callOffs, patrols] = await Promise.all([
      this.prisma.shift.findMany({
        where: {
          tenantId: user.tenantId,
          ...scope,
          startTime: { lt: horizon },
          endTime: { gt: now },
          status: { not: 'completed' },
        },
        select: {
          id: true, startTime: true, endTime: true, requiredGuards: true,
          status: true, site: { select: { id: true, name: true } },
          assignments: {
            select: { guardId: true, guard: { select: { name: true } } },
          },
          attendanceEvents: {
            select: { guardId: true, type: true, timestamp: true },
          },
        },
        orderBy: { startTime: 'asc' },
      }),
      this.prisma.incident.findMany({
        where: {
          tenantId: user.tenantId, ...scope,
          status: { in: ['submitted', 'under_review'] },
        },
        select: {
          id: true, title: true, severity: true, status: true,
          occurredAt: true, createdAt: true,
          site: { select: { name: true } }, guard: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.incident.count({
        where: {
          tenantId: user.tenantId, ...scope,
          status: { in: ['submitted', 'under_review'] },
        },
      }),
      this.prisma.emergencyAlert.findMany({
        where: {
          tenantId: user.tenantId, ...scope,
          status: { in: ['ACTIVE', 'ACKNOWLEDGED'] },
        },
        select: {
          id: true, status: true, triggeredAt: true,
          guard: { select: { name: true } },
          patrolRun: { select: { shift: { select: { site: { select: { name: true } } } } } },
        },
        orderBy: { triggeredAt: 'desc' },
      }),
      this.prisma.shiftCallOff.findMany({
        where: {
          tenantId: user.tenantId, reportedAt: { gte: recent },
          shift: { ...scope },
        },
        select: {
          id: true, reason: true, reportedAt: true, shiftId: true,
          guard: { select: { name: true } },
          shift: { select: { startTime: true, site: { select: { name: true } } } },
        },
        orderBy: { reportedAt: 'desc' },
        take: 50,
      }),
      this.patrols.getPatrolOverview(user),
    ]);

    return {
      generatedAt: new Date(),
      windowEndsAt: horizon,
      shifts: shifts.map((shift) => ({
        id: shift.id,
        site: shift.site,
        startTime: shift.startTime,
        endTime: shift.endTime,
        status: shift.status,
        requiredGuards: shift.requiredGuards,
        assignedGuards: shift.assignments.length,
        checkedInGuards: shift.assignments.filter((assignment) => {
          const events = shift.attendanceEvents.filter((event) => event.guardId === assignment.guardId);
          return events.some((event) => event.type === 'CHECK_IN') && !events.some((event) => event.type === 'CHECK_OUT');
        }).length,
        assignments: shift.assignments.map((assignment) => {
          const events = shift.attendanceEvents.filter((event) => event.guardId === assignment.guardId);
          const checkIn = events.find((event) => event.type === 'CHECK_IN');
          const checkOut = events.find((event) => event.type === 'CHECK_OUT');
          return {
            guardId: assignment.guardId,
            guardName: assignment.guard.name,
            checkInAt: checkIn?.timestamp ?? null,
            checkOutAt: checkOut?.timestamp ?? null,
            overdue: !checkIn && shift.startTime.getTime() + 15 * 60_000 < now.getTime(),
          };
        }),
      })),
      incidents,
      openIncidentCount,
      alerts: alerts.map((alert) => ({
        id: alert.id, status: alert.status, triggeredAt: alert.triggeredAt,
        guardName: alert.guard.name,
        siteName: alert.patrolRun?.shift?.site.name ?? null,
      })),
      callOffs: callOffs.map((callOff) => ({
        id: callOff.id, reason: callOff.reason, reportedAt: callOff.reportedAt,
        shiftId: callOff.shiftId, guardName: callOff.guard.name,
        siteName: callOff.shift.site.name, shiftStartTime: callOff.shift.startTime,
      })),
      patrols,
    };
  }

  async recordCallOff(user: ActiveUser, shiftId: string, guardId: string, reason?: string) {
    await this.requireShiftModule(user);
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, tenantId: user.tenantId, ...branchWhere(user) },
      select: {
        id: true, status: true, endTime: true, requiredGuards: true,
        assignments: { where: { guardId }, select: { id: true, guard: { select: { name: true } } } },
        attendanceEvents: { where: { guardId, type: 'CHECK_IN' }, select: { id: true } },
      },
    });
    if (!shift || shift.assignments.length === 0) throw new NotFoundException('Assigned guard not found for this shift');
    if (shift.endTime <= new Date()) throw new BadRequestException('This shift has ended');
    if (shift.attendanceEvents.length > 0) throw new BadRequestException('A checked-in guard cannot be called off');

    const result = await this.prisma.$transaction(async (tx) => {
      const checkedIn = await tx.attendanceEvent.count({
        where: { shiftId, guardId, type: 'CHECK_IN' },
      });
      if (checkedIn > 0) throw new BadRequestException('A checked-in guard cannot be called off');
      const removed = await tx.assignment.deleteMany({
        where: { id: shift.assignments[0].id, shiftId, guardId },
      });
      if (removed.count !== 1) throw new BadRequestException('Guard is no longer assigned');
      const callOff = await tx.shiftCallOff.create({
        data: { tenantId: user.tenantId, shiftId, guardId, reason: reason?.trim() || null, reportedById: user.sub },
      });
      const assignedCount = await tx.assignment.count({ where: { shiftId } });
      await tx.shift.update({
        where: { id: shiftId },
        data: { status: staffingStatus(shift.status, assignedCount, shift.requiredGuards) },
      });
      return callOff;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.log({
      tenantId: user.tenantId, userId: user.sub,
      action: 'SHIFT_CALL_OFF_RECORDED', entityType: 'ShiftCallOff', entityId: result.id,
      details: `${shift.assignments[0].guard.name} called off shift ${shiftId}`,
    });
    return result;
  }
}
