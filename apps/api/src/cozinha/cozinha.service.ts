import { BadRequestException, ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { PROXIMO_STATUS, type MudarStatusItens, type PedidoFila } from '@erp/shared';
import { registrarAuditoria } from '../auditoria/auditoria';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';
import { EventosPedidos } from './eventos.service';
import { IMPRESSORA, type Impressora, type PedidoParaImprimir } from './impressora';

/** Prontos continuam na tela por este tempo para o garçom buscar. */
const PRONTOS_VISIVEIS_MS = 2 * 60 * 60 * 1000;

@Injectable()
export class CozinhaService {
  private readonly log = new Logger('Cozinha');

  constructor(
    private readonly tenant: TenantService,
    private readonly eventos: EventosPedidos,
    @Inject(IMPRESSORA) private readonly impressora: Impressora,
  ) {}

  fila(setor: 'cozinha' | 'bar' | 'todos'): Promise<PedidoFila[]> {
    return this.tenant.executar(async (tx) => {
      const itens = await tx.itemComanda.findMany({
        where: {
          setorPreparo: setor === 'todos' ? { not: 'nenhum' } : setor,
          OR: [
            { status: { in: ['novo', 'em_preparo'] } },
            { status: 'pronto', prontoEm: { gte: new Date(Date.now() - PRONTOS_VISIVEIS_MS) } },
          ],
        },
        orderBy: [{ enviadoEm: 'asc' }, { criadoEm: 'asc' }],
        include: { adicionais: true, comanda: { include: { mesa: true, garcom: { select: { nome: true } } } } },
      });

      const pedidos = new Map<string, PedidoFila>();
      for (const item of itens) {
        const chave = `${item.comandaId}:${item.enviadoEm?.toISOString()}`;
        let pedido = pedidos.get(chave);
        if (!pedido) {
          pedido = {
            chave,
            comandaId: item.comandaId,
            comandaNumero: item.comanda.numero,
            mesaNumero: item.comanda.mesa?.numero ?? null,
            garcom: item.comanda.garcom.nome,
            enviadoEm: (item.enviadoEm ?? item.criadoEm).toISOString(),
            itens: [],
          };
          pedidos.set(chave, pedido);
        }
        pedido.itens.push({
          id: item.id,
          nomeProduto: item.nomeProduto,
          quantidade: item.quantidade,
          adicionais: item.adicionais.map((a) => a.nome),
          observacao: item.observacao,
          status: item.status as 'novo' | 'em_preparo' | 'pronto',
          setorPreparo: item.setorPreparo,
        });
      }
      return [...pedidos.values()];
    });
  }

  async mudarStatus({ itemIds, status }: MudarStatusItens) {
    const ctx = contextoAtual()!;
    // Garçom e caixa só marcam "entregue"; preparo e pronto são da cozinha.
    if (status !== 'entregue' && !['dono', 'gerente', 'cozinha'].includes(ctx.perfil!)) {
      throw new ForbiddenException('Só a cozinha muda o preparo');
    }
    const resultado = await this.tenant.executar(async (tx) => {
      const itens = await tx.itemComanda.findMany({ where: { id: { in: itemIds } } });
      if (itens.length !== itemIds.length) throw new BadRequestException('Item não encontrado');
      for (const item of itens) {
        const esperado = PROXIMO_STATUS[item.status as keyof typeof PROXIMO_STATUS];
        if (esperado !== status) {
          throw new BadRequestException(`"${item.nomeProduto}" está em outro estágio. Atualize a tela`);
        }
      }
      const agora = new Date();
      const carimbo =
        status === 'em_preparo' ? { preparoEm: agora } : status === 'pronto' ? { prontoEm: agora } : { entregueEm: agora };
      // Confere o estágio de novo na gravação: duas telas podem clicar ao mesmo tempo.
      const anterior = itens[0]!.status;
      const { count } = await tx.itemComanda.updateMany({
        where: { id: { in: itemIds }, status: anterior },
        data: { status, ...carimbo },
      });
      if (count !== itens.length) throw new BadRequestException('Outra tela já mudou este pedido. Atualize a tela');
      for (const item of itens) {
        await registrarAuditoria(tx, {
          entidade: 'item_comanda',
          entidadeId: item.id,
          acao: 'alterar',
          antes: { status: item.status },
          depois: { status },
        });
      }
      return { atualizados: itens.length };
    });
    this.eventos.filaMudou(ctx.restauranteId!);
    return resultado;
  }

  /** Chamado pelas comandas depois de enviar itens: avisa as telas e manda para a impressora de cada setor. */
  async pedidoEnviado(restauranteId: string, pedidos: PedidoParaImprimir[]) {
    this.eventos.filaMudou(restauranteId);
    for (const pedido of pedidos) {
      try {
        await this.impressora.imprimirPedido(pedido);
      } catch (erro) {
        // Falha de impressora nunca pode travar o pedido.
        this.log.error(`Falha ao imprimir comanda ${pedido.comandaNumero}: ${String(erro)}`);
      }
    }
  }
}
