import { Controller, Get, Query } from '@nestjs/common';
import { periodoSchema, type Periodo } from '@erp/shared';
import { Perfis } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { RelatoriosService } from './relatorios.service';

@Perfis('dono', 'gerente')
@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly relatorios: RelatoriosService) {}

  @Get('vendas')
  vendas(@Query(new ZodPipe(periodoSchema)) periodo: Periodo) {
    return this.relatorios.vendas(periodo);
  }

  @Get('caixas')
  caixas(@Query(new ZodPipe(periodoSchema)) periodo: Periodo) {
    return this.relatorios.caixas(periodo);
  }
}
