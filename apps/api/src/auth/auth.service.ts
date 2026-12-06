import { Injectable, UnauthorizedException } from '@nestjs/common';
import { areasDoPerfil, type LoginEntrada, type RespostaLogin, type UsuarioLogado } from '@erp/shared';
import { compare, hashSync } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';
import { DURACAO_SESSAO_MS, gerarToken, hashToken } from './token';

// Hash usado quando o e-mail não existe, para a resposta levar o mesmo tempo
// (assim ninguém descobre quais e-mails estão cadastrados pelo tempo de resposta).
const HASH_FALSO = hashSync('usuario-inexistente', 10);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
  ) {}

  async entrar(dados: LoginEntrada, origem: { ip?: string; userAgent?: string }): Promise<RespostaLogin> {
    // Busca administrativa por e-mail: antes do login ainda não sabemos o restaurante.
    const usuario = await this.prisma.usuario.findUnique({
      where: { email: dados.email },
      include: { restaurante: true },
    });
    const senhaOk = await compare(dados.senha, usuario?.senhaHash ?? HASH_FALSO);
    if (!usuario || !senhaOk || !usuario.ativo || !usuario.restaurante.ativo) {
      throw new UnauthorizedException('E-mail ou senha incorretos');
    }

    const token = gerarToken();
    const expiraEm = new Date(Date.now() + DURACAO_SESSAO_MS);
    const areas = await this.tenant.executar(async (tx) => {
      await tx.sessao.create({
        data: {
          usuarioId: usuario.id,
          restauranteId: usuario.restauranteId,
          tokenHash: hashToken(token),
          expiraEm,
          ip: origem.ip,
          userAgent: origem.userAgent?.slice(0, 500),
        },
      });
      await tx.usuario.update({ where: { id: usuario.id }, data: { ultimoLoginEm: new Date() } });
      if (usuario.perfil === 'dono') return areasDoPerfil('dono');
      const salvo = await tx.perfilAcesso.findUnique({
        where: { restauranteId_perfil: { restauranteId: usuario.restauranteId, perfil: usuario.perfil } },
      });
      return areasDoPerfil(usuario.perfil, salvo?.areas);
    }, usuario.restauranteId);

    return {
      token,
      expiraEm: expiraEm.toISOString(),
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
        areas,
        restaurante: { id: usuario.restaurante.id, nome: usuario.restaurante.nomeFantasia ?? usuario.restaurante.nome },
      },
    };
  }

  async usuarioAtual(): Promise<UsuarioLogado> {
    return this.tenant.executar(async (tx) => {
      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id: contextoAtual()!.usuarioId },
        include: { restaurante: true },
      });
      return {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
        areas: contextoAtual()!.areas ?? areasDoPerfil(usuario.perfil),
        restaurante: { id: usuario.restaurante.id, nome: usuario.restaurante.nomeFantasia ?? usuario.restaurante.nome },
      };
    });
  }

  async sair(sessaoId: string): Promise<void> {
    await this.tenant.executar((tx) =>
      tx.sessao.update({ where: { id: sessaoId }, data: { revogadaEm: new Date() } }),
    );
  }
}
