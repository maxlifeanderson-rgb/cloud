import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { areasDoPerfil, type Area, type Perfil } from '@erp/shared';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { contextoAtual } from '../tenant/contexto';
import { CHAVE_AREAS, CHAVE_PERFIS, CHAVE_PUBLICA } from './decorators';
import { hashToken } from './token';

/**
 * Roda antes de toda rota:
 * 1. Rotas @Publica() passam direto.
 * 2. Nas demais, exige "Authorization: Bearer <token>" de uma sessão válida.
 * 3. Preenche o contexto (restaurante, usuário, perfil) usado pela RLS.
 * 4. Confere as @Areas() da rota (perfis de acesso que o dono escolheu) e os @Perfis() fixos.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const alvos = [contexto.getHandler(), contexto.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(CHAVE_PUBLICA, alvos)) return true;

    const req = contexto.switchToHttp().getRequest<Request>();
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException('Faça login para continuar');

    // Busca administrativa: a sessão ainda não sabe o restaurante, é ela que informa.
    const sessao = await this.prisma.sessao.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { usuario: { include: { restaurante: true } } },
    });
    const agora = new Date();
    if (
      !sessao ||
      sessao.revogadaEm ||
      sessao.expiraEm <= agora ||
      !sessao.usuario.ativo ||
      !sessao.usuario.restaurante.ativo
    ) {
      throw new UnauthorizedException('Sessão expirada. Faça login novamente');
    }

    const ctx = contextoAtual();
    if (!ctx) throw new Error('Contexto da requisição não iniciado');
    ctx.restauranteId = sessao.restauranteId;
    ctx.usuarioId = sessao.usuarioId;
    ctx.perfil = sessao.usuario.perfil;
    ctx.sessaoId = sessao.id;
    const perfil = sessao.usuario.perfil;
    const salvo =
      perfil === 'dono'
        ? null
        : await this.prisma.perfilAcesso.findUnique({
            where: { restauranteId_perfil: { restauranteId: sessao.restauranteId, perfil } },
            select: { areas: true },
          });
    ctx.areas = areasDoPerfil(perfil, salvo?.areas);

    const perfis = this.reflector.getAllAndOverride<Perfil[] | undefined>(CHAVE_PERFIS, alvos);
    const areas = this.reflector.getAllAndOverride<Area[] | undefined>(CHAVE_AREAS, alvos);
    const passaPerfis = !perfis || perfis.includes(perfil);
    const passaAreas = !areas || areas.some((a) => ctx.areas!.includes(a));
    if ((!perfis && !areas) || !passaPerfis || !passaAreas) {
      throw new ForbiddenException('Seu perfil não tem acesso a esta área');
    }
    return true;
  }
}
