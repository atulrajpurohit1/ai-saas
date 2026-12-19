import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { GetPlatformAdmin } from '../platform-auth/decorators/get-platform-admin.decorator';
import { PlatformAdminGuard } from '../platform-auth/guards/platform-admin.guard';
import { ActivePlatformAdmin } from '../platform-auth/interfaces/active-platform-admin.interface';
import { CancelPlatformSubscriptionDto } from './dto/cancel-platform-subscription.dto';
import { PlatformSubscriptionsService } from './platform-subscriptions.service';

@UseGuards(PlatformAdminGuard)
@Controller('platform/subscriptions')
export class PlatformSubscriptionsController {
  constructor(private readonly subscriptions: PlatformSubscriptionsService) {}

  @Post(':tenantId/cancel')
  @HttpCode(200)
  cancel(
    @Param('tenantId') tenantId: string,
    @Body() dto: CancelPlatformSubscriptionDto,
    @GetPlatformAdmin() admin: ActivePlatformAdmin,
  ) {
    return this.subscriptions.cancel(tenantId, dto.confirmName, admin.adminId);
  }
}
