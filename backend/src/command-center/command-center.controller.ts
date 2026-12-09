import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PlanGuard } from '../auth/guards/plan.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { ModuleGuard } from '../auth/guards/module.guard';
import { RequirePermission } from '../auth/decorators/permissions.decorator';
import { RequireModule } from '../auth/decorators/module.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { ActiveUser } from '../auth/interfaces/active-user.interface';
import { CommandCenterService } from './command-center.service';

class RecordCallOffDto {
  @IsUUID()
  guardId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

@Controller('command-center')
@UseGuards(JwtAuthGuard, PlanGuard, PermissionGuard, ModuleGuard)
@RequireModule('GUARD_TOUR')
@RequirePermission('shifts.view', 'incidents.view', 'patrols.view')
export class CommandCenterController {
  constructor(private readonly service: CommandCenterService) {}

  @Get()
  snapshot(@GetUser() user: ActiveUser) {
    return this.service.snapshot(user);
  }

  @Post('shifts/:shiftId/call-offs')
  @RequirePermission('shifts.assign')
  recordCallOff(
    @GetUser() user: ActiveUser,
    @Param('shiftId') shiftId: string,
    @Body() dto: RecordCallOffDto,
  ) {
    return this.service.recordCallOff(user, shiftId, dto.guardId, dto.reason);
  }
}
