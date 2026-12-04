import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  abrirCaixaSchema,
  fecharCaixaSchema,
  fecharComandaSchema,
  movimentoCaixaSchema,
  PERFIS_CAIXA,
  type FecharCaixa,
  type MovimentoCaixaEntrada,
} from '@erp/shared';
import { z } from 'zod';
import { Perfis } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { CaixaService } from './caixa.service';

const Uuid = new ParseUUIDPipe();

@Perfis(...PERFIS_CAIXA)
@Controller('caixa')
export class CaixaController {
  constructor(private readonly caixa: CaixaService) {}

  /** Caixa aberto agora (ou null). */
  @Get('atual')
  async atual() {
    return { caixa: await this.caixa.atual() };
  }

  @Get(':id')
  ver(@Param('id', Uuid) id: string) {
    return this.caixa.ver(id);
  }

  @Post('abrir')
  abrir(@Body(new ZodPipe(abrirCaixaSchema)) dados: { valorInicialCentavos: number }) {
    return this.caixa.abrir(dados.valorInicialCentavos);
  }

  @Post('movimentos')
  movimentar(@Body(new ZodPipe(movimentoCaixaSchema)) dados: MovimentoCaixaEntrada) {
    return this.caixa.movimentar(dados);
  }

  @Post('fechar')
  @HttpCode(200)
  fechar(@Body(new ZodPipe(fecharCaixaSchema)) dados: FecharCaixa) {
    return this.caixa.fechar(dados);
  }

  @Post('comandas/:id/cobrar')
  @HttpCode(200)
  cobrar(@Param('id', Uuid) id: string, @Body(new ZodPipe(fecharComandaSchema)) dados: z.output<typeof fecharComandaSchema>) {
    return this.caixa.fecharComanda(id, dados);
  }
}
