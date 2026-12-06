import { Injectable } from '@nestjs/common';
import { areasDoPerfil, PERFIS_CONFIGURAVEIS, type PerfisAcesso } from '@erp/shared';
import type { Prisma } from '@prisma/client';
import { registrarAuditoria } from '../auditoria/auditoria';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';

async function lerPerfis(tx: Prisma.TransactionClient): Promise<PerfisAcesso> {
  const salvos = await tx.perfilAcesso.findMany();
  const resultado = {} as PerfisAcesso;
  for (const perfil of PERFIS_CONFIGURAVEIS) {
    resultado[perfil] = areasDoPerfil(perfil, salvos.find((s) => s.perfil === perfil)?.areas);
  }
  return resultado;
}

@Injectable()
export class PermissoesService {
  constructor(private readonly tenant: TenantService) {}

  ver() {
    return this.tenant.executar(lerPerfis);
  }

  salvar(dados: PerfisAcesso) {
    const restauranteId = contextoAtual()!.restauranteId!;
    return this.tenant.executar(async (tx) => {
      const antes = await lerPerfis(tx);
      for (const perfil of PERFIS_CONFIGURAVEIS) {
        const areas = areasDoPerfil(perfil, dados[perfil]);
        await tx.perfilAcesso.upsert({
          where: { restauranteId_perfil: { restauranteId, perfil } },
          create: { restauranteId, perfil, areas },
          update: { areas },
        });
      }
      const depois = await lerPerfis(tx);
      await registrarAuditoria(tx, { entidade: 'perfil_acesso', entidadeId: restauranteId, acao: 'alterar', antes, depois });
      return depois;
    });
  }
}
