import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformAdminGuard } from '../platform-auth/guards/platform-admin.guard';
import { PendingCompService } from './pending-comp.service';
import { PlatformSubscriptionsController } from './platform-subscriptions.controller';
import { PlatformSubscriptionsService } from './platform-subscriptions.service';
import { StripeService } from './stripe.service';
import { SubscriptionProvisioningService } from './subscription-provisioning.service';

describe('platform subscription cancellation', () => {
  const subscription = {
    tenantId: 'tenant-1',
    source: 'STRIPE',
    status: 'ACTIVE',
    providerSubscriptionId: 'sub_1',
    tenant: { name: 'TPS Solutions' },
  };
  const pending = {
    plan: 'COMPLETE',
    startsAt: new Date('2027-01-01'),
    days: 30,
    reason: 'Pilot',
    grantedBy: 'admin-0',
  };
  let service: PlatformSubscriptionsService;
  let prisma: { tenantSubscription: { findUnique: jest.Mock } };
  let stripe: { cancelSubscription: jest.Mock };
  let provisioning: { cancel: jest.Mock; revokeComp: jest.Mock };
  let pendingComps: { get: jest.Mock; cancel: jest.Mock; schedule: jest.Mock };

  beforeEach(() => {
    prisma = {
      tenantSubscription: {
        findUnique: jest.fn().mockResolvedValue(subscription),
      },
    };
    stripe = { cancelSubscription: jest.fn().mockResolvedValue(undefined) };
    provisioning = { cancel: jest.fn(), revokeComp: jest.fn() };
    pendingComps = {
      get: jest.fn().mockResolvedValue(null),
      cancel: jest.fn(),
      schedule: jest.fn(),
    };
    service = new PlatformSubscriptionsService(
      prisma as unknown as PrismaService,
      stripe as unknown as StripeService,
      provisioning as unknown as SubscriptionProvisioningService,
      pendingComps as unknown as PendingCompService,
    );
  });

  const cancel = () => service.cancel('tenant-1', 'TPS Solutions', 'admin-1');

  it('requires a platform admin for the cancellation route', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, PlatformSubscriptionsController),
    ).toContain(PlatformAdminGuard);
  });

  it('stops Stripe billing before revoking local access and records the operator', async () => {
    await expect(cancel()).resolves.toEqual({
      tenantId: 'tenant-1',
      canceled: true,
    });
    expect(stripe.cancelSubscription).toHaveBeenCalledWith('sub_1');
    expect(provisioning.cancel).toHaveBeenCalledWith(
      'tenant-1',
      'platform-admin:admin-1',
    );
    expect(stripe.cancelSubscription.mock.invocationCallOrder[0]).toBeLessThan(
      provisioning.cancel.mock.invocationCallOrder[0],
    );
  });

  it('does not revoke access when Stripe rejects cancellation', async () => {
    stripe.cancelSubscription.mockRejectedValue(
      new Error('Stripe unavailable'),
    );
    await expect(cancel()).rejects.toThrow('Stripe unavailable');
    expect(provisioning.cancel).not.toHaveBeenCalled();
    expect(provisioning.revokeComp).not.toHaveBeenCalled();
  });

  it('removes a queued free plan before Stripe can send its deletion webhook', async () => {
    pendingComps.get.mockResolvedValue(pending);
    await cancel();
    expect(pendingComps.cancel).toHaveBeenCalledWith('tenant-1');
    expect(pendingComps.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      stripe.cancelSubscription.mock.invocationCallOrder[0],
    );
  });

  it('restores a queued grant if Stripe cancellation fails', async () => {
    pendingComps.get.mockResolvedValue(pending);
    stripe.cancelSubscription.mockRejectedValue(
      new Error('Stripe unavailable'),
    );
    await expect(cancel()).rejects.toThrow('Stripe unavailable');
    expect(pendingComps.schedule).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      ...pending,
    });
    expect(provisioning.cancel).not.toHaveBeenCalled();
  });

  it('cancels a manual subscription without contacting Stripe', async () => {
    prisma.tenantSubscription.findUnique.mockResolvedValue({
      ...subscription,
      providerSubscriptionId: null,
    });
    await cancel();
    expect(stripe.cancelSubscription).not.toHaveBeenCalled();
    expect(provisioning.cancel).toHaveBeenCalled();
  });

  it('revokes free access through the existing provisioning path', async () => {
    prisma.tenantSubscription.findUnique.mockResolvedValue({
      ...subscription,
      source: 'COMP',
    });
    await cancel();
    expect(stripe.cancelSubscription).not.toHaveBeenCalled();
    expect(provisioning.revokeComp).toHaveBeenCalledWith(
      'tenant-1',
      'admin-1',
      'Cancelled from super-admin',
    );
    expect(provisioning.cancel).not.toHaveBeenCalled();
  });

  it('reconciles a previous cancellation when the local save needs retrying', async () => {
    prisma.tenantSubscription.findUnique.mockResolvedValue({
      ...subscription,
      status: 'CANCELED',
    });
    await expect(cancel()).resolves.toMatchObject({ canceled: true });
    expect(stripe.cancelSubscription).toHaveBeenCalledWith('sub_1');
    expect(provisioning.cancel).toHaveBeenCalled();
  });

  it('rejects an unknown subscription without mutations', async () => {
    prisma.tenantSubscription.findUnique.mockResolvedValue(null);
    await expect(cancel()).rejects.toBeInstanceOf(NotFoundException);
    expect(stripe.cancelSubscription).not.toHaveBeenCalled();
  });

  it('checks the company confirmation on the server', async () => {
    await expect(
      service.cancel('tenant-1', 'Different company', 'admin-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(pendingComps.cancel).not.toHaveBeenCalled();
    expect(stripe.cancelSubscription).not.toHaveBeenCalled();
  });
});
