import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PatrolsModule } from '../patrols/patrols.module';
import { AuditModule } from '../audit/audit.module';
import { CommandCenterController } from './command-center.controller';
import { CommandCenterService } from './command-center.service';
import { EntitlementsModule } from '../entitlements/entitlements.module';

@Module({
  imports: [PrismaModule, PatrolsModule, AuditModule, EntitlementsModule],
  controllers: [CommandCenterController],
  providers: [CommandCenterService],
})
export class CommandCenterModule {}
