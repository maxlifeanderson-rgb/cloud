import { Controller, Get } from '@nestjs/common';
import type { RespostaSaude } from '@erp/shared';
import { Publica } from '../auth/decorators';

@Controller('saude')
export class SaudeController {
  @Publica()
  @Get()
  verificar(): RespostaSaude {
    return { status: 'ok', servico: 'api', horario: new Date().toISOString() };
  }
}
