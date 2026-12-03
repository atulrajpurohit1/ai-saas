import { BadRequestException } from '@nestjs/common';
import { ActiveUser } from '../auth/interfaces/active-user.interface';
import { BranchesService } from './branches.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

describe('BranchesService update', () => {
  const user: ActiveUser = {
    sub: 'owner-1',
    tenantId: 'tenant-1',
    role: 'owner',
    isSuperAdmin: true,
  };
  const branch = { id: 'branch-1', tenantId: 'tenant-1', name: 'North', location: 'Pune', status: 'active' };
  const prisma = {
    branch: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  const audit = { log: jest.fn() };
  const service = new BranchesService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.branch.findFirst.mockResolvedValue(branch);
    prisma.branch.update.mockResolvedValue({ ...branch, _count: { clients: 2 } });
  });

  it.each([
    [{ name: '   ' }, 'Branch name is required'],
    [{ location: '   ' }, 'Branch location is required'],
  ])('rejects a whitespace-only update without writing', async (dto, message) => {
    await expect(service.update(user, branch.id, dto)).rejects.toThrow(new BadRequestException(message));
    expect(prisma.branch.update).not.toHaveBeenCalled();
  });

  it('returns assigned record counts after saving', async () => {
    const result = await service.update(user, branch.id, { name: 'North East' });
    expect(result._count.clients).toBe(2);
    expect(prisma.branch.update).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        _count: { select: {
          clients: true,
          sites: true,
          guards: true,
          shifts: true,
          incidents: true,
          invoices: true,
          reports: true,
          users: true,
        } },
      }),
    }));
  });
});
