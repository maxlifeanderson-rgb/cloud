import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  PERFIS_SUPERVISAO,
  proximaSenha,
  totalItemCentavos,
  type AbrirComanda,
  type ComandaDetalhe,
  type ComandaResumo,
  type ItemComandaResposta,
  type MesaResposta,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { registrarAuditoria } from '../auditoria/auditoria';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';
import { CozinhaService } from '../cozinha/cozinha.service';
import { EventosPedidos } from '../cozinha/eventos.service';
import type { PedidoParaImprimir } from '../cozinha/impressora';

type Tx = Prisma.TransactionClient;

const INCLUIR_COMANDA = {
  mesa: true,
  garcom: { select: { id: true, nome: true } },
  itens: {
    orderBy: { criadoEm: 'asc' },
    include: { adicionais: true, lancadoPor: { select: { nome: true } } },
  },
} satisfies Prisma.ComandaInclude;

type ComandaCompleta = Prisma.ComandaGetPayload<{ include: typeof INCLUIR_COMANDA }>;

const EM_USO = ['aberta', 'conta_pedida'] as const;

function paraItem(i: ComandaCompleta['itens'][number]): ItemComandaResposta {
  const adicionais = i.adicionais.map((a) => ({ id: a.adicionalId, nome: a.nome, precoCentavos: a.precoCentavos }));
  return {
    id: i.id,
    produtoId: i.produtoId,
    nomeProduto: i.nomeProduto,
    quantidade: i.quantidade,
    precoUnitCentavos: i.precoUnitCentavos,
    adicionais,
    observacao: i.observacao,
    status: i.status,
    setorPreparo: i.setorPreparo,
    totalCentavos: totalItemCentavos({ ...i, adicionais }),
    lancadoPor: i.lancadoPor.nome,
    criadoEm: i.criadoEm.toISOString(),
  };
}

function paraDetalhe(c: ComandaCompleta): ComandaDetalhe {
  const itens = c.itens.map(paraItem);
  return {
    id: c.id,
    numero: c.numero,
    mesa: c.mesa ? { id: c.mesa.id, numero: c.mesa.numero } : null,
    nomeCliente: c.nomeCliente,
    senha: c.senha,
    paraViagem: c.paraViagem,
    garcom: c.garcom,
    status: c.status,
    abertaEm: c.abertaEm.toISOString(),
    totalCentavos: itens.reduce((s, i) => s + i.totalCentavos, 0),
    itensPendentes: itens.filter((i) => i.status === 'pendente').length,
    itens,
  };
}

function paraResumo(c: ComandaCompleta): ComandaResumo {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { itens, ...resumo } = paraDetalhe(c);
  return resumo;
}

@Injectable()
export class ComandasService {
  constructor(
    private readonly tenant: TenantService,
    private readonly cozinha: CozinhaService,
    private readonly eventos: EventosPedidos,
  ) {}

  /** Avisa as telas da cozinha depois que a transação gravou. */
  private async avisarFila<T>(promessa: Promise<T>): Promise<T> {
    const resultado = await promessa;
    this.eventos.filaMudou(this.ctx().restauranteId);
    return resultado;
  }

  private ctx() {
    const ctx = contextoAtual();
    if (!ctx?.restauranteId || !ctx.usuarioId || !ctx.perfil) throw new Error('Contexto sem usuário');
    return ctx as Required<Pick<typeof ctx, 'restauranteId' | 'usuarioId' | 'perfil'>> & typeof ctx;
  }

  // ---------- Mesas ----------

  listarMesas(): Promise<MesaResposta[]> {
    return this.tenant.executar(async (tx) => {
      const mesas = await tx.mesa.findMany({
        where: { ativo: true },
        orderBy: { numero: 'asc' },
        include: { comandas: { where: { status: { in: [...EM_USO] } }, include: INCLUIR_COMANDA } },
      });
      return mesas.map((m) => ({
        id: m.id,
        numero: m.numero,
        comandas: m.comandas.map((c) => {
          const d = paraDetalhe(c);
          return { id: d.id, numero: d.numero, status: d.status, totalCentavos: d.totalCentavos };
        }),
      }));
    });
  }

  criarMesa(numero: number) {
    return this.tenant.executar(async (tx) => {
      const existente = await tx.mesa.findFirst({ where: { numero } });
      if (existente?.ativo) throw new ConflictException(`A mesa ${numero} já existe`);
      const mesa = existente
        ? await tx.mesa.update({ where: { id: existente.id }, data: { ativo: true } })
        : await tx.mesa.create({ data: { numero, restauranteId: this.ctx().restauranteId } });
      await registrarAuditoria(tx, { entidade: 'mesa', entidadeId: mesa.id, acao: 'criar', depois: mesa });
      return { id: mesa.id, numero: mesa.numero, comandas: [] };
    });
  }

  removerMesa(id: string) {
    return this.tenant.executar(async (tx) => {
      const mesa = await tx.mesa.findFirst({ where: { id, ativo: true } });
      if (!mesa) throw new NotFoundException('Mesa não encontrada');
      const emUso = await tx.comanda.count({ where: { mesaId: id, status: { in: [...EM_USO] } } });
      if (emUso) throw new BadRequestException('A mesa tem comanda aberta');
      await tx.mesa.update({ where: { id }, data: { ativo: false } });
      await registrarAuditoria(tx, { entidade: 'mesa', entidadeId: id, acao: 'excluir', antes: mesa });
    });
  }

  // ---------- Comandas ----------

  listarAbertas(): Promise<ComandaResumo[]> {
    return this.tenant.executar(async (tx) => {
      const comandas = await tx.comanda.findMany({
        where: { status: { in: [...EM_USO] } },
        orderBy: { numero: 'asc' },
        include: INCLUIR_COMANDA,
      });
      return comandas.map(paraResumo);
    });
  }

  ver(id: string): Promise<ComandaDetalhe> {
    return this.tenant.executar(async (tx) => paraDetalhe(await this.buscar(tx, id)));
  }

  abrir(dados: AbrirComanda): Promise<ComandaDetalhe> {
    const ctx = this.ctx();
    return this.tenant.executar(async (tx) => {
      if (dados.mesaId) {
        const mesa = await tx.mesa.findFirst({ where: { id: dados.mesaId, ativo: true } });
        if (!mesa) throw new NotFoundException('Mesa não encontrada');
      }
      // Trava a sequência de números deste restaurante para duas comandas não pegarem o mesmo número.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ctx.restauranteId}))`;
      const ultimo = await tx.comanda.aggregate({ _max: { numero: true } });
      // Pedido de balcão (sem mesa) ganha senha do dia para ser chamado no letreiro.
      const senha = dados.mesaId ? null : await this.proximaSenhaDoDia(tx);
      const comanda = await tx.comanda.create({
        data: {
          restauranteId: ctx.restauranteId,
          numero: (ultimo._max.numero ?? 0) + 1,
          mesaId: dados.mesaId ?? null,
          nomeCliente: dados.nomeCliente ?? null,
          senha,
          paraViagem: dados.mesaId ? false : (dados.paraViagem ?? false),
          garcomId: ctx.usuarioId,
          origem: dados.mesaId ? 'salao' : 'balcao',
        },
        include: INCLUIR_COMANDA,
      });
      await registrarAuditoria(tx, { entidade: 'comanda', entidadeId: comanda.id, acao: 'criar', depois: { numero: comanda.numero, mesaId: comanda.mesaId, senha: comanda.senha } });
      return paraDetalhe(comanda);
    });
  }

  /** Última senha dada hoje (no fuso do restaurante) + 1. Chamar com a trava da sequência já pega. */
  private async proximaSenhaDoDia(tx: Tx): Promise<number> {
    const [linha] = await tx.$queryRaw<{ senha: number | null }[]>`
      SELECT c.senha FROM comanda c JOIN restaurante r ON r.id = c.restaurante_id
      WHERE c.senha IS NOT NULL
        AND c.aberta_em >= date_trunc('day', now() AT TIME ZONE r.fuso_horario) AT TIME ZONE r.fuso_horario
      ORDER BY c.aberta_em DESC, c.numero DESC
      LIMIT 1`;
    return proximaSenha(linha?.senha);
  }

  lancarItem(
    comandaId: string,
    dados: { produtoId: string; quantidade: number; observacao?: string | null; adicionais: string[] },
  ): Promise<ComandaDetalhe> {
    const ctx = this.ctx();
    return this.tenant.executar(async (tx) => {
      const comanda = await this.buscar(tx, comandaId);
      if (comanda.status !== 'aberta') {
        throw new BadRequestException('Esta comanda não aceita novos itens (conta pedida ou fechada)');
      }
      const produto = await tx.produto.findFirst({
        where: { id: dados.produtoId, ativo: true },
        include: { gruposAdicionais: { where: { ativo: true }, include: { adicionais: { where: { ativo: true } } } } },
      });
      if (!produto) throw new NotFoundException('Produto não encontrado');
      if (!produto.disponivel) throw new BadRequestException(`${produto.nome} está esgotado`);

      // Confere os adicionais escolhidos contra as regras de cada grupo.
      const escolhidos = new Set(dados.adicionais);
      if (escolhidos.size !== dados.adicionais.length) throw new BadRequestException('Adicional repetido');
      const todos = produto.gruposAdicionais.flatMap((g) => g.adicionais);
      for (const id of escolhidos) {
        const adicional = todos.find((a) => a.id === id);
        if (!adicional) throw new BadRequestException('Adicional não pertence a este produto');
        if (!adicional.disponivel) throw new BadRequestException(`${adicional.nome} está esgotado`);
      }
      for (const grupo of produto.gruposAdicionais) {
        const qtd = grupo.adicionais.filter((a) => escolhidos.has(a.id)).length;
        if (qtd < grupo.minimo) throw new BadRequestException(`Escolha pelo menos ${grupo.minimo} em "${grupo.nome}"`);
        if (qtd > grupo.maximo) throw new BadRequestException(`Escolha no máximo ${grupo.maximo} em "${grupo.nome}"`);
      }

      await tx.itemComanda.create({
        data: {
          restauranteId: ctx.restauranteId,
          comandaId,
          produtoId: produto.id,
          nomeProduto: produto.nome,
          precoUnitCentavos: produto.precoCentavos,
          quantidade: dados.quantidade,
          observacao: dados.observacao ?? null,
          setorPreparo: produto.setorPreparo,
          lancadoPorId: ctx.usuarioId,
          adicionais: {
            create: todos
              .filter((a) => escolhidos.has(a.id))
              .map((a) => ({ adicionalId: a.id, nome: a.nome, precoCentavos: a.precoCentavos })),
          },
        },
      });
      return paraDetalhe(await this.buscar(tx, comandaId));
    });
  }

  /** Item ainda não enviado pode ser simplesmente tirado. */
  removerItemPendente(comandaId: string, itemId: string): Promise<ComandaDetalhe> {
    return this.tenant.executar(async (tx) => {
      const item = await tx.itemComanda.findFirst({ where: { id: itemId, comandaId } });
      if (!item) throw new NotFoundException('Item não encontrado');
      if (item.status !== 'pendente') {
        throw new BadRequestException('Item já enviado para a cozinha: use cancelar, informando o motivo');
      }
      await tx.itemComanda.delete({ where: { id: itemId } });
      return paraDetalhe(await this.buscar(tx, comandaId));
    });
  }

  async enviar(comandaId: string): Promise<ComandaDetalhe> {
    const { restauranteId } = this.ctx();
    const { detalhe, impressao } = await this.tenant.executar(async (tx) => {
      const comanda = await this.buscar(tx, comandaId);
      const pendentes = comanda.itens.filter((i) => i.status === 'pendente');
      if (pendentes.length === 0) throw new BadRequestException('Não há itens novos para enviar');
      const agora = new Date();
      // Item sem preparo (ex.: água) vai direto como pronto.
      await tx.itemComanda.updateMany({
        where: { comandaId, status: 'pendente', setorPreparo: { not: 'nenhum' } },
        data: { status: 'novo', enviadoEm: agora },
      });
      await tx.itemComanda.updateMany({
        where: { comandaId, status: 'pendente', setorPreparo: 'nenhum' },
        data: { status: 'pronto', enviadoEm: agora, prontoEm: agora },
      });
      await registrarAuditoria(tx, {
        entidade: 'comanda',
        entidadeId: comandaId,
        acao: 'alterar',
        depois: { enviados: pendentes.map((i) => ({ id: i.id, produto: i.nomeProduto, quantidade: i.quantidade })) },
      });
      // Um papel por setor (cozinha, bar) com os itens deste envio.
      const impressao: PedidoParaImprimir[] = [];
      for (const setor of ['cozinha', 'bar'] as const) {
        const doSetor = pendentes.filter((i) => i.setorPreparo === setor);
        if (doSetor.length === 0) continue;
        impressao.push({
          restauranteId,
          setor,
          comandaNumero: comanda.numero,
          mesaNumero: comanda.mesa?.numero ?? null,
          senha: comanda.senha,
          garcom: comanda.garcom.nome,
          itens: doSetor.map((i) => ({
            quantidade: i.quantidade,
            nome: i.nomeProduto,
            adicionais: i.adicionais.map((a) => a.nome),
            observacao: i.observacao,
          })),
        });
      }
      return { detalhe: paraDetalhe(await this.buscar(tx, comandaId)), impressao };
    });
    await this.cozinha.pedidoEnviado(restauranteId, impressao);
    return detalhe;
  }

  cancelarItem(comandaId: string, itemId: string, motivo: string): Promise<ComandaDetalhe> {
    const ctx = this.ctx();
    return this.avisarFila(this.tenant.executar(async (tx) => {
      const comanda = await this.buscar(tx, comandaId);
      if (comanda.status === 'fechada') throw new BadRequestException('Comanda já fechada');
      const item = comanda.itens.find((i) => i.id === itemId);
      if (!item) throw new NotFoundException('Item não encontrado');
      if (item.status === 'cancelado') throw new BadRequestException('Item já cancelado');
      if (item.status === 'pendente') throw new BadRequestException('Item não enviado: basta tirar da comanda');
      // Depois que a cozinha começou, só caixa, gerente ou dono cancelam.
      if (item.status !== 'novo' && !PERFIS_SUPERVISAO.includes(ctx.perfil)) {
        throw new ForbiddenException('A cozinha já começou este item. Peça ao caixa ou gerente para cancelar');
      }
      const depois = await tx.itemComanda.update({
        where: { id: itemId },
        data: { status: 'cancelado', canceladoEm: new Date(), canceladoPorId: ctx.usuarioId, motivoCancelamento: motivo },
      });
      await registrarAuditoria(tx, {
        entidade: 'item_comanda',
        entidadeId: itemId,
        acao: 'alterar',
        antes: { status: item.status, produto: item.nomeProduto, quantidade: item.quantidade },
        depois: { status: depois.status, motivo },
      });
      return paraDetalhe(await this.buscar(tx, comandaId));
    }));
  }

  transferir(comandaId: string, mesaId: string | null): Promise<ComandaDetalhe> {
    return this.avisarFila(this.tenant.executar(async (tx) => {
      const comanda = await this.buscarEmUso(tx, comandaId);
      if (mesaId) {
        const mesa = await tx.mesa.findFirst({ where: { id: mesaId, ativo: true } });
        if (!mesa) throw new NotFoundException('Mesa não encontrada');
      }
      await tx.comanda.update({ where: { id: comandaId }, data: { mesaId } });
      await registrarAuditoria(tx, {
        entidade: 'comanda',
        entidadeId: comandaId,
        acao: 'alterar',
        antes: { mesaId: comanda.mesaId },
        depois: { mesaId },
      });
      return paraDetalhe(await this.buscar(tx, comandaId));
    }));
  }

  /** Junta a comanda de origem nesta: os itens passam para cá e a origem fica marcada como juntada. */
  juntar(destinoId: string, origemId: string): Promise<ComandaDetalhe> {
    return this.avisarFila(this.tenant.executar(async (tx) => {
      if (destinoId === origemId) throw new BadRequestException('Escolha outra comanda para juntar');
      await this.buscarEmUso(tx, destinoId);
      const origem = await this.buscarEmUso(tx, origemId);
      await tx.itemComanda.updateMany({ where: { comandaId: origemId }, data: { comandaId: destinoId } });
      await tx.comanda.update({
        where: { id: origemId },
        data: { status: 'juntada', juntadaEmId: destinoId, fechadaEm: new Date() },
      });
      // Se a conta do destino estava pedida, volta a ficar aberta.
      await tx.comanda.update({ where: { id: destinoId }, data: { status: 'aberta', contaPedidaEm: null } });
      await registrarAuditoria(tx, {
        entidade: 'comanda',
        entidadeId: destinoId,
        acao: 'alterar',
        depois: { juntouComanda: origem.numero, itens: origem.itens.length },
      });
      return paraDetalhe(await this.buscar(tx, destinoId));
    }));
  }

  pedirConta(comandaId: string): Promise<ComandaDetalhe> {
    return this.tenant.executar(async (tx) => {
      const comanda = await this.buscar(tx, comandaId);
      if (comanda.status !== 'aberta') throw new BadRequestException('A conta já foi pedida ou a comanda está fechada');
      if (comanda.itens.some((i) => i.status === 'pendente')) {
        throw new BadRequestException('Há itens não enviados. Envie ou tire antes de pedir a conta');
      }
      await tx.comanda.update({ where: { id: comandaId }, data: { status: 'conta_pedida', contaPedidaEm: new Date() } });
      await registrarAuditoria(tx, { entidade: 'comanda', entidadeId: comandaId, acao: 'alterar', antes: { status: 'aberta' }, depois: { status: 'conta_pedida' } });
      return paraDetalhe(await this.buscar(tx, comandaId));
    });
  }

  reabrir(comandaId: string): Promise<ComandaDetalhe> {
    return this.tenant.executar(async (tx) => {
      const comanda = await this.buscar(tx, comandaId);
      if (comanda.status !== 'conta_pedida') throw new BadRequestException('Só dá para reabrir comanda com conta pedida');
      await tx.comanda.update({ where: { id: comandaId }, data: { status: 'aberta', contaPedidaEm: null } });
      await registrarAuditoria(tx, { entidade: 'comanda', entidadeId: comandaId, acao: 'alterar', antes: { status: 'conta_pedida' }, depois: { status: 'aberta' } });
      return paraDetalhe(await this.buscar(tx, comandaId));
    });
  }

  private async buscar(tx: Tx, id: string): Promise<ComandaCompleta> {
    const comanda = await tx.comanda.findUnique({ where: { id }, include: INCLUIR_COMANDA });
    if (!comanda) throw new NotFoundException('Comanda não encontrada');
    return comanda;
  }

  private async buscarEmUso(tx: Tx, id: string): Promise<ComandaCompleta> {
    const comanda = await this.buscar(tx, id);
    if (!(EM_USO as readonly string[]).includes(comanda.status)) {
      throw new BadRequestException(`A comanda ${comanda.numero} não está aberta`);
    }
    return comanda;
  }
}
