import { Body, Controller, Get, Put } from '@nestjs/common';
import { perfisAcessoSchema, type PerfisAcesso } from '@erp/shared';
import { Areas, Perfis } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { PermissoesService } from './permissoes.service';

/** Quais áreas do sistema cada perfil pode abrir. Só o dono muda. */
@Controller('permissoes')
export class PermissoesController {
  constructor(private readonly permissoes: PermissoesService) {}

  @Areas('usuarios')
  @Get()
  ver() {
    return this.permissoes.ver();
  }

  @Perfis('dono')
  @Put()
  salvar(@Body(new ZodPipe(perfisAcessoSchema)) dados: PerfisAcesso) {
    return this.permissoes.salvar(dados);
  }
}
