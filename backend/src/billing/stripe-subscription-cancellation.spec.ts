import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from './stripe.service';

describe('StripeService subscription cancellation', () => {
  let service: StripeService;
  let subscriptions: { retrieve: jest.Mock; cancel: jest.Mock };

  beforeEach(() => {
    service = new StripeService({} as PrismaService);
    subscriptions = {
      retrieve: jest.fn().mockResolvedValue({ id: 'sub_1', status: 'active' }),
      cancel: jest.fn().mockResolvedValue({ id: 'sub_1', status: 'canceled' }),
    };
    (service as unknown as { client: unknown }).client = { subscriptions };
  });

  it('cancels immediately without a final invoice or prorated charge', async () => {
    await service.cancelSubscription('sub_1');
    expect(subscriptions.cancel).toHaveBeenCalledWith('sub_1', {
      invoice_now: false,
      prorate: false,
    });
  });

  it('can be retried after Stripe already cancelled the subscription', async () => {
    subscriptions.retrieve.mockResolvedValue({
      id: 'sub_1',
      status: 'canceled',
    });
    await service.cancelSubscription('sub_1');
    expect(subscriptions.cancel).not.toHaveBeenCalled();
  });
});
