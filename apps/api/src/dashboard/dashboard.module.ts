import { Module } from '@nestjs/common';
import { CaixaModule } from '../caixa/caixa.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [CaixaModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
