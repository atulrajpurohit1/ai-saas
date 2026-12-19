import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PendingCompService } from './pending-comp.service';
import { StripeService } from './stripe.service';
import { SubscriptionProvisioningService } from './subscription-provisioning.service';

@Injectable()
export class PlatformSubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly provisioning: SubscriptionProvisioningService,
    private readonly pendingComps: PendingCompService,
  ) {}

  /** End access and billing without deleting the tenant or its billing history. */
  async cancel(tenantId: string, confirmName: string, adminId: string) {
    const subscription = await this.prisma.tenantSubscription.findUnique({
      where: { tenantId },
      include: { tenant: { select: { name: true } } },
    });
    if (!subscription) throw new NotFoundException('Subscription not found.');
    if (confirmName !== subscription.tenant.name) {
      throw new BadRequestException(
        'The company name does not match. Refresh and try again.',
      );
    }

    // Remove the queued grant before contacting Stripe: its deletion webhook
    // otherwise activates the free plan while this request is cancelling it.
    const pending = await this.pendingComps.get(tenantId);
    if (pending) await this.pendingComps.cancel(tenantId);

    try {
      if (
        subscription.source === 'STRIPE' &&
        subscription.providerSubscriptionId
      ) {
        await this.stripe.cancelSubscription(
          subscription.providerSubscriptionId,
        );
      }
    } catch (error) {
      // A provider failure must leave existing access and the queued grant intact.
      if (pending) {
        await this.pendingComps.schedule({
          tenantId,
          ...pending,
          reason:
            pending.reason ??
            'Restored after unsuccessful subscription cancellation',
          grantedBy: pending.grantedBy ?? adminId,
        });
      }
      throw error;
    }

    if (subscription.source === 'COMP') {
      await this.provisioning.revokeComp(
        tenantId,
        adminId,
        'Cancelled from super-admin',
      );
    } else {
      await this.provisioning.cancel(tenantId, `platform-admin:${adminId}`);
    }
    return { tenantId, canceled: true };
  }
}
