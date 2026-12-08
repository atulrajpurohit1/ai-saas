import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { RequirePermission } from '../auth/decorators/permissions.decorator';
import { RequireModule } from '../auth/decorators/module.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PlanGuard } from '../auth/guards/plan.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { ModuleGuard } from '../auth/guards/module.guard';
import { ActiveUser } from '../auth/interfaces/active-user.interface';
import { GuardPerformanceService } from './guard-performance.service';

@Controller('guard-performance')
@UseGuards(JwtAuthGuard, PlanGuard, PermissionGuard, ModuleGuard)
@RequireModule('GUARD_TOUR')
@RequirePermission('guards.view')
export class GuardPerformanceController {
  constructor(private readonly performance: GuardPerformanceService) {}

  @Get('options')
  options(@GetUser() user: ActiveUser) {
    return this.performance.options(user);
  }

  @Get()
  report(
    @GetUser() user: ActiveUser,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('time_zone') timeZone: string,
    @Query('branch_id') branchId?: string,
    @Query('site_id') siteId?: string,
    @Query('guard_id') guardId?: string,
  ) {
    return this.performance.report(user, {
      from,
      to,
      timeZone,
      branchId,
      siteId,
      guardId,
    });
  }
}
