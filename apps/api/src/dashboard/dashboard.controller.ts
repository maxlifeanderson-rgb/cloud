import { Controller, Get } from '@nestjs/common';
import { Areas } from '../auth/decorators';
import { DashboardService } from './dashboard.service';

@Areas('relatorios')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  ver() {
    return this.dashboard.ver();
  }
}
