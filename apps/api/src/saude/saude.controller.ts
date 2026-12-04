import { Controller, Get } from '@nestjs/common';
import type { RespostaSaude } from '@erp/shared';

@Controller('saude')
export class SaudeController {
  @Get()
  verificar(): RespostaSaude {
    return { status: 'ok', servico: 'api', horario: new Date().toISOString() };
  }
}
