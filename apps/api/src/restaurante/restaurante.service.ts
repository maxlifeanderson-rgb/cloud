import { ConflictException, Injectable } from '@nestjs/common';
import type { RestauranteDados, RestauranteEdicao } from '@erp/shared';
import { Prisma, type Restaurante } from '@prisma/client';
import { registrarAuditoria } from '../auditoria/auditoria';
import { TenantService } from '../tenant/tenant.service';

function paraResposta(r: Restaurante): RestauranteDados {
  return {
    id: r.id,
    nome: r.nome,
    nomeFantasia: r.nomeFantasia,
    cnpj: r.cnpj,
    inscricaoEstadual: r.inscricaoEstadual,
    telefone: r.telefone,
    cep: r.cep,
    logradouro: r.logradouro,
    numero: r.numero,
    complemento: r.complemento,
    bairro: r.bairro,
    cidade: r.cidade,
    uf: r.uf,
  };
}

@Injectable()
export class RestauranteService {
  constructor(private readonly tenant: TenantService) {}

  /** A RLS garante que só existe uma linha visível: o restaurante de quem está logado. */
  ver() {
    return this.tenant.executar(async (tx) => paraResposta(await tx.restaurante.findFirstOrThrow()));
  }

  async editar(dados: RestauranteEdicao) {
    try {
      return await this.tenant.executar(async (tx) => {
        const antes = await tx.restaurante.findFirstOrThrow();
        const depois = await tx.restaurante.update({ where: { id: antes.id }, data: dados });
        await registrarAuditoria(tx, {
          entidade: 'restaurante',
          entidadeId: antes.id,
          acao: 'alterar',
          antes: paraResposta(antes),
          depois: paraResposta(depois),
        });
        return paraResposta(depois);
      });
    } catch (erro) {
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        throw new ConflictException('Este CNPJ já está cadastrado em outro restaurante');
      }
      throw erro;
    }
  }
}
