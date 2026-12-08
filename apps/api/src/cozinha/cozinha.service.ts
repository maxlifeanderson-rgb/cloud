import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PROXIMO_STATUS, type MudarStatusItens, type PainelSenhas, type PedidoFila, type SenhaPainel } from '@erp/shared';
import { registrarAuditoria } from '../auditoria/auditoria';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';
import { EventosPedidos } from './eventos.service';
import { IMPRESSORA, type Impressora, type PedidoParaImprimir } from './impressora';

/** Prontos continuam na tela por este tempo para o garçom buscar. */
const PRONTOS_VISIVEIS_MS = 2 * 60 * 60 * 1000;
/** Painel de senhas olha pedidos de balcão abertos nas últimas horas. */
const SENHAS_VISIVEIS_MS = 12 * 60 * 60 * 1000;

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
            senha: item.comanda.senha,
            nomeCliente: item.comanda.nomeCliente,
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
    if (status !== 'entregue' && !ctx.areas?.includes('cozinha')) {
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

  /**
   * Painel de senhas: pedidos de balcão com senha que ainda não foram retirados.
   * "Preparando" enquanto algum item com preparo não ficou pronto; depois "pronta".
   * Pedido só com itens sem preparo (ex.: refrigerante) não aparece.
   */
  senhas(): Promise<PainelSenhas> {
    return this.tenant.executar(async (tx) => {
      const comandas = await tx.comanda.findMany({
        where: {
          senha: { not: null },
          status: { notIn: ['cancelada', 'juntada'] },
          abertaEm: { gte: new Date(Date.now() - SENHAS_VISIVEIS_MS) },
          itens: { some: { setorPreparo: { not: 'nenhum' }, status: { in: ['pendente', 'novo', 'em_preparo', 'pronto'] } } },
        },
        orderBy: { abertaEm: 'asc' },
        include: { itens: { where: { setorPreparo: { not: 'nenhum' }, status: { not: 'cancelado' } }, orderBy: { criadoEm: 'asc' } } },
      });
      const painel: PainelSenhas = { preparando: [], prontas: [] };
      for (const c of comandas) {
        const preparando = c.itens.some((i) => ['pendente', 'novo', 'em_preparo'].includes(i.status));
        const prontaEm = preparando
          ? null
          : c.itens.reduce<Date | null>((maior, i) => (i.prontoEm && (!maior || i.prontoEm > maior) ? i.prontoEm : maior), null);
        const senha: SenhaPainel = {
          comandaId: c.id,
          senha: c.senha!,
          nomeCliente: c.nomeCliente,
          paraViagem: c.paraViagem,
          etapa: preparando ? 'preparando' : 'pronta',
          abertaEm: c.abertaEm.toISOString(),
          prontaEm: prontaEm?.toISOString() ?? null,
          chamadaEm: c.senhaChamadaEm?.toISOString() ?? null,
          itens: c.itens.map((i) => ({ nome: i.nomeProduto, quantidade: i.quantidade, status: i.status as SenhaPainel['itens'][number]['status'] })),
        };
        (preparando ? painel.preparando : painel.prontas).push(senha);
      }
      // Prontas: a chamada mais recente primeiro (é a que o letreiro mostra em destaque).
      painel.prontas.sort((a, b) => (b.chamadaEm ?? b.prontaEm ?? '').localeCompare(a.chamadaEm ?? a.prontaEm ?? ''));
      return painel;
    });
  }

  /** Chama a senha no letreiro. Se ainda havia item em preparo, marca tudo como pronto antes. */
  async chamarSenha(comandaId: string) {
    const ctx = contextoAtual()!;
    const resultado = await this.tenant.executar(async (tx) => {
      const comanda = await tx.comanda.findFirst({ where: { id: comandaId, senha: { not: null } } });
      if (!comanda) throw new NotFoundException('Pedido com senha não encontrado');
      const agora = new Date();
      const faltando = await tx.itemComanda.findMany({
        where: { comandaId, setorPreparo: { not: 'nenhum' }, status: { in: ['novo', 'em_preparo'] } },
      });
      if (faltando.length > 0) {
        await tx.itemComanda.updateMany({
          where: { id: { in: faltando.map((i) => i.id) }, status: { in: ['novo', 'em_preparo'] } },
          data: { status: 'pronto', prontoEm: agora },
        });
      }
      await tx.comanda.update({ where: { id: comandaId }, data: { senhaChamadaEm: agora } });
      await registrarAuditoria(tx, {
        entidade: 'comanda',
        entidadeId: comandaId,
        acao: 'alterar',
        depois: { senhaChamada: comanda.senha, marcadosProntos: faltando.map((i) => i.id) },
      });
      return { senha: comanda.senha!, chamadaEm: agora.toISOString() };
    });
    this.eventos.filaMudou(ctx.restauranteId!);
    return resultado;
  }

  /** Cliente retirou: os itens prontos viram entregues e a senha sai do painel e do letreiro. */
  async entregarSenha(comandaId: string) {
    const ctx = contextoAtual()!;
    const resultado = await this.tenant.executar(async (tx) => {
      const comanda = await tx.comanda.findFirst({ where: { id: comandaId, senha: { not: null } } });
      if (!comanda) throw new NotFoundException('Pedido com senha não encontrado');
      const { count } = await tx.itemComanda.updateMany({
        where: { comandaId, status: 'pronto' },
        data: { status: 'entregue', entregueEm: new Date() },
      });
      if (count === 0) throw new BadRequestException('Este pedido não tem itens prontos para entregar');
      await registrarAuditoria(tx, { entidade: 'comanda', entidadeId: comandaId, acao: 'alterar', depois: { senhaEntregue: comanda.senha } });
      return { entregues: count };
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
