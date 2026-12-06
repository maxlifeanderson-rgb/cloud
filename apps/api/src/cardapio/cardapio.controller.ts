import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import {
  categoriaEntradaSchema,
  disponibilidadeSchema,
  produtoEntradaSchema,
  type CategoriaEntrada,
  type ProdutoEntradaValidada,
} from '@erp/shared';
import { Areas } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { CardapioService } from './cardapio.service';

@Controller('cardapio')
export class CardapioController {
  constructor(private readonly cardapio: CardapioService) {}

  /** Todos leem o cardápio (garçom e caixa precisam dele para lançar pedidos). */
  @Areas('comandas', 'caixa', 'cozinha', 'cardapio')
  @Get()
  listar() {
    return this.cardapio.listar();
  }

  @Areas('cardapio')
  @Post('categorias')
  criarCategoria(@Body(new ZodPipe(categoriaEntradaSchema)) dados: CategoriaEntrada) {
    return this.cardapio.criarCategoria(dados);
  }

  @Areas('cardapio')
  @Patch('categorias/:id')
  editarCategoria(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(categoriaEntradaSchema)) dados: CategoriaEntrada,
  ) {
    return this.cardapio.editarCategoria(id, dados);
  }

  @Areas('cardapio')
  @Delete('categorias/:id')
  @HttpCode(204)
  async removerCategoria(@Param('id', ParseUUIDPipe) id: string) {
    await this.cardapio.removerCategoria(id);
  }

  @Areas('cardapio')
  @Post('produtos')
  criarProduto(@Body(new ZodPipe(produtoEntradaSchema)) dados: ProdutoEntradaValidada) {
    return this.cardapio.criarProduto(dados);
  }

  @Areas('cardapio')
  @Put('produtos/:id')
  editarProduto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(produtoEntradaSchema)) dados: ProdutoEntradaValidada,
  ) {
    return this.cardapio.editarProduto(id, dados);
  }

  /** Marcar esgotado/disponível: também caixa e cozinha, que percebem primeiro que acabou. */
  @Areas('cardapio', 'caixa', 'cozinha')
  @Patch('produtos/:id/disponibilidade')
  alterarDisponibilidade(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(disponibilidadeSchema)) dados: { disponivel: boolean },
  ) {
    return this.cardapio.alterarDisponibilidade(id, dados.disponivel);
  }

  @Areas('cardapio')
  @Delete('produtos/:id')
  @HttpCode(204)
  async removerProduto(@Param('id', ParseUUIDPipe) id: string) {
    await this.cardapio.removerProduto(id);
  }
}
