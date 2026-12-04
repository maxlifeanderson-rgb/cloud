import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  abrirComandaSchema,
  cancelarItemSchema,
  juntarComandaSchema,
  lancarItemSchema,
  mesaEntradaSchema,
  PERFIS_COMANDA,
  PERFIS_SUPERVISAO,
  transferirComandaSchema,
  type AbrirComanda,
} from '@erp/shared';
import { z } from 'zod';
import { Perfis } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { ComandasService } from './comandas.service';

const Uuid = new ParseUUIDPipe();

@Controller()
export class ComandasController {
  constructor(private readonly comandas: ComandasService) {}

  @Perfis(...PERFIS_COMANDA)
  @Get('mesas')
  listarMesas() {
    return this.comandas.listarMesas();
  }

  @Perfis('dono', 'gerente')
  @Post('mesas')
  criarMesa(@Body(new ZodPipe(mesaEntradaSchema)) dados: { numero: number }) {
    return this.comandas.criarMesa(dados.numero);
  }

  @Perfis('dono', 'gerente')
  @Delete('mesas/:id')
  @HttpCode(204)
  async removerMesa(@Param('id', Uuid) id: string) {
    await this.comandas.removerMesa(id);
  }

  @Perfis(...PERFIS_COMANDA)
  @Get('comandas')
  listar() {
    return this.comandas.listarAbertas();
  }

  @Perfis(...PERFIS_COMANDA)
  @Post('comandas')
  abrir(@Body(new ZodPipe(abrirComandaSchema)) dados: AbrirComanda) {
    return this.comandas.abrir(dados);
  }

  @Perfis(...PERFIS_COMANDA)
  @Get('comandas/:id')
  ver(@Param('id', Uuid) id: string) {
    return this.comandas.ver(id);
  }

  @Perfis(...PERFIS_COMANDA)
  @Post('comandas/:id/itens')
  lancar(@Param('id', Uuid) id: string, @Body(new ZodPipe(lancarItemSchema)) dados: z.output<typeof lancarItemSchema>) {
    return this.comandas.lancarItem(id, dados);
  }

  @Perfis(...PERFIS_COMANDA)
  @Delete('comandas/:id/itens/:itemId')
  removerItem(@Param('id', Uuid) id: string, @Param('itemId', Uuid) itemId: string) {
    return this.comandas.removerItemPendente(id, itemId);
  }

  @Perfis(...PERFIS_COMANDA)
  @Post('comandas/:id/enviar')
  @HttpCode(200)
  enviar(@Param('id', Uuid) id: string) {
    return this.comandas.enviar(id);
  }

  @Perfis(...PERFIS_COMANDA)
  @Post('comandas/:id/itens/:itemId/cancelar')
  @HttpCode(200)
  cancelarItem(
    @Param('id', Uuid) id: string,
    @Param('itemId', Uuid) itemId: string,
    @Body(new ZodPipe(cancelarItemSchema)) dados: { motivo: string },
  ) {
    return this.comandas.cancelarItem(id, itemId, dados.motivo);
  }

  @Perfis(...PERFIS_COMANDA)
  @Post('comandas/:id/transferir')
  @HttpCode(200)
  transferir(@Param('id', Uuid) id: string, @Body(new ZodPipe(transferirComandaSchema)) dados: { mesaId: string | null }) {
    return this.comandas.transferir(id, dados.mesaId);
  }

  @Perfis(...PERFIS_COMANDA)
  @Post('comandas/:id/juntar')
  @HttpCode(200)
  juntar(@Param('id', Uuid) id: string, @Body(new ZodPipe(juntarComandaSchema)) dados: { comandaOrigemId: string }) {
    return this.comandas.juntar(id, dados.comandaOrigemId);
  }

  @Perfis(...PERFIS_COMANDA)
  @Post('comandas/:id/pedir-conta')
  @HttpCode(200)
  pedirConta(@Param('id', Uuid) id: string) {
    return this.comandas.pedirConta(id);
  }

  @Perfis(...PERFIS_SUPERVISAO)
  @Post('comandas/:id/reabrir')
  @HttpCode(200)
  reabrir(@Param('id', Uuid) id: string) {
    return this.comandas.reabrir(id);
  }
}
