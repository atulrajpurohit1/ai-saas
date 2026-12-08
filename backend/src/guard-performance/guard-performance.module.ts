import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GuardPerformanceController } from './guard-performance.controller';
import { GuardPerformanceService } from './guard-performance.service';

@Module({
  imports: [PrismaModule],
  controllers: [GuardPerformanceController],
  providers: [GuardPerformanceService],
})
export class GuardPerformanceModule {}
