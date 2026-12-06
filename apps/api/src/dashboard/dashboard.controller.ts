import { Controller, Get } from '@nestjs/common';
import { Perfis } from '../auth/decorators';
import { DashboardService } from './dashboard.service';

@Perfis('dono', 'gerente')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  ver() {
    return this.dashboard.ver();
  }
}
