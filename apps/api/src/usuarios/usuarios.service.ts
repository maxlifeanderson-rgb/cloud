import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioCriacao, UsuarioEdicao, UsuarioResumo } from '@erp/shared';
import { Prisma, type Usuario } from '@prisma/client';
import { hash } from 'bcryptjs';
import { registrarAuditoria } from '../auditoria/auditoria';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';

function paraResumo(u: Usuario): UsuarioResumo {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    perfil: u.perfil,
    ativo: u.ativo,
    ultimoLoginEm: u.ultimoLoginEm?.toISOString() ?? null,
  };
}

@Injectable()
export class UsuariosService {
  constructor(private readonly tenant: TenantService) {}

  listar() {
    return this.tenant.executar(async (tx) => {
      const usuarios = await tx.usuario.findMany({ orderBy: [{ ativo: 'desc' }, { nome: 'asc' }] });
      return usuarios.map(paraResumo);
    });
  }

  ver(id: string) {
    return this.tenant.executar(async (tx) => {
      const usuario = await tx.usuario.findUnique({ where: { id } });
      if (!usuario) throw new NotFoundException('Usuário não encontrado');
      return paraResumo(usuario);
    });
  }

  async criar(dados: UsuarioCriacao) {
    const ctx = contextoAtual()!;
    // Gerente não cria dono.
    if (ctx.perfil !== 'dono' && dados.perfil === 'dono') {
      throw new ForbiddenException('Só o dono pode cadastrar outro dono');
    }
    // Quem recebeu a área de usuários sem ser gestor não cria gerente.
    if (!['dono', 'gerente'].includes(ctx.perfil!) && dados.perfil === 'gerente') {
      throw new ForbiddenException('Só o dono ou o gerente cadastram um gerente');
    }
    const senhaHash = await hash(dados.senha, 10);
    try {
      return await this.tenant.executar(async (tx) => {
        const usuario = await tx.usuario.create({
          data: {
            restauranteId: ctx.restauranteId!,
            nome: dados.nome,
            email: dados.email,
            perfil: dados.perfil,
            senhaHash,
          },
        });
        await registrarAuditoria(tx, { entidade: 'usuario', entidadeId: usuario.id, acao: 'criar', depois: usuario });
        return paraResumo(usuario);
      });
    } catch (erro) {
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        throw new ConflictException('Este e-mail já está em uso');
      }
      throw erro;
    }
  }

  async editar(id: string, dados: UsuarioEdicao) {
    const ctx = contextoAtual()!;
    const senhaHash = dados.senha ? await hash(dados.senha, 10) : undefined;

    return this.tenant.executar(async (tx) => {
      const antes = await tx.usuario.findUnique({ where: { id } });
      if (!antes) throw new NotFoundException('Usuário não encontrado');

      if (ctx.perfil !== 'dono' && (antes.perfil === 'dono' || dados.perfil === 'dono')) {
        throw new ForbiddenException('Só o dono pode alterar um dono');
      }
      if (id === ctx.usuarioId && (dados.ativo === false || (dados.perfil && dados.perfil !== antes.perfil))) {
        throw new BadRequestException('Você não pode desativar nem trocar o perfil da sua própria conta');
      }

      const depois = await tx.usuario.update({
        where: { id },
        data: { nome: dados.nome, perfil: dados.perfil, ativo: dados.ativo, senhaHash },
      });

      // Desativou ou trocou a senha: encerra as sessões abertas dessa pessoa.
      if (dados.ativo === false || senhaHash) {
        await tx.sessao.updateMany({
          where: { usuarioId: id, revogadaEm: null, ...(id === ctx.usuarioId ? { id: { not: ctx.sessaoId } } : {}) },
          data: { revogadaEm: new Date() },
        });
      }

      await registrarAuditoria(tx, { entidade: 'usuario', entidadeId: id, acao: 'alterar', antes, depois });
      return paraResumo(depois);
    });
  }
}
