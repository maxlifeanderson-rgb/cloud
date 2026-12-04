import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { loginSchema, type LoginEntrada } from '@erp/shared';
import type { Request } from 'express';
import { ZodPipe } from '../comum/zod.pipe';
import { contextoAtual } from '../tenant/contexto';
import { AuthService } from './auth.service';
import { Publica, TodosOsPerfis } from './decorators';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publica()
  @Post('login')
  @HttpCode(200)
  entrar(@Body(new ZodPipe(loginSchema)) dados: LoginEntrada, @Req() req: Request) {
    return this.auth.entrar(dados, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @TodosOsPerfis()
  @Get('eu')
  eu() {
    return this.auth.usuarioAtual();
  }

  @TodosOsPerfis()
  @Post('sair')
  @HttpCode(204)
  async sair() {
    await this.auth.sair(contextoAtual()!.sessaoId!);
  }
}
