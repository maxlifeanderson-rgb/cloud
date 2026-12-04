import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import {
  fichaTecnicaSchema,
  insumoSchema,
  movimentoEstoqueSchema,
  type FichaTecnicaEntrada,
  type InsumoEntrada,
} from '@erp/shared';
import { z } from 'zod';
import { Perfis } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { EstoqueService } from './estoque.service';

const Uuid = new ParseUUIDPipe();

@Perfis('dono', 'gerente')
@Controller('estoque')
export class EstoqueController {
  constructor(private readonly estoque: EstoqueService) {}

  @Get('insumos')
  listar() {
    return this.estoque.listar();
  }

  @Post('insumos')
  criar(@Body(new ZodPipe(insumoSchema)) dados: InsumoEntrada) {
    return this.estoque.criar(dados);
  }

  @Put('insumos/:id')
  editar(@Param('id', Uuid) id: string, @Body(new ZodPipe(insumoSchema)) dados: InsumoEntrada) {
    return this.estoque.editar(id, dados);
  }

  @Delete('insumos/:id')
  @HttpCode(204)
  async desativar(@Param('id', Uuid) id: string) {
    await this.estoque.desativar(id);
  }

  @Get('insumos/:id/movimentos')
  movimentos(@Param('id', Uuid) id: string) {
    return this.estoque.movimentos(id);
  }

  @Post('movimentos')
  movimentar(@Body(new ZodPipe(movimentoEstoqueSchema)) dados: z.output<typeof movimentoEstoqueSchema>) {
    return this.estoque.movimentar(dados);
  }

  @Get('fichas')
  fichas() {
    return this.estoque.fichas();
  }

  @Get('fichas/:produtoId')
  ficha(@Param('produtoId', Uuid) produtoId: string) {
    return this.estoque.ficha(produtoId);
  }

  @Put('fichas/:produtoId')
  salvarFicha(@Param('produtoId', Uuid) produtoId: string, @Body(new ZodPipe(fichaTecnicaSchema)) dados: FichaTecnicaEntrada) {
    return this.estoque.salvarFicha(produtoId, dados);
  }
}
