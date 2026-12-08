import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { mudarStatusItensSchema, setorFiltroSchema, type MudarStatusItens } from '@erp/shared';
import { Areas } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { CozinhaService } from './cozinha.service';

@Controller('cozinha')
export class CozinhaController {
  constructor(private readonly cozinha: CozinhaService) {}

  @Areas('cozinha')
  @Get('fila')
  fila(@Query('setor', new ZodPipe(setorFiltroSchema)) setor: 'cozinha' | 'bar' | 'todos') {
    return this.cozinha.fila(setor);
  }

  /** Cozinha muda preparo/pronto; garçom e caixa também marcam entregue (checado no serviço). */
  @Areas('cozinha', 'comandas', 'caixa')
  @Post('status')
  @HttpCode(200)
  mudarStatus(@Body(new ZodPipe(mudarStatusItensSchema)) dados: MudarStatusItens) {
    return this.cozinha.mudarStatus(dados);
  }

  /** Painel de senhas (pedidos de balcão) e letreiro. */
  @Areas('cozinha')
  @Get('senhas')
  senhas() {
    return this.cozinha.senhas();
  }

  @Areas('cozinha')
  @Post('senhas/:comandaId/chamar')
  @HttpCode(200)
  chamarSenha(@Param('comandaId', new ParseUUIDPipe()) comandaId: string) {
    return this.cozinha.chamarSenha(comandaId);
  }

  @Areas('cozinha', 'caixa')
  @Post('senhas/:comandaId/entregar')
  @HttpCode(200)
  entregarSenha(@Param('comandaId', new ParseUUIDPipe()) comandaId: string) {
    return this.cozinha.entregarSenha(comandaId);
  }
}
