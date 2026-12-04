import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  calcularConta,
  FORMAS_PAGAMENTO,
  formatarReais,
  totalItemCentavos,
  trocoCentavos,
  type FecharCaixa,
  type FormaPagamento,
  type MovimentoCaixaEntrada,
  type PagamentoEntrada,
  type ResumoCaixa,
  type VendaResposta,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { registrarAuditoria } from '../auditoria/auditoria';
import { baixarEstoqueDaVenda } from '../estoque/baixa';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';

type Tx = Prisma.TransactionClient;

@Injectable()
export class CaixaService {
  constructor(private readonly tenant: TenantService) {}

  private ctx() {
    const ctx = contextoAtual();
    if (!ctx?.restauranteId || !ctx.usuarioId) throw new Error('Contexto sem usuário');
    return { restauranteId: ctx.restauranteId, usuarioId: ctx.usuarioId };
  }

  private async caixaAberto(tx: Tx) {
    const caixa = await tx.caixa.findFirst({ where: { fechadoEm: null } });
    if (!caixa) throw new BadRequestException('Abra o caixa primeiro');
    return caixa;
  }

  /** Junta movimentos e vendas de um caixa. */
  private async resumo(tx: Tx, caixaId: string): Promise<ResumoCaixa> {
    const caixa = await tx.caixa.findFirst({
      where: { id: caixaId },
      include: {
        abertoPor: { select: { nome: true } },
        fechadoPor: { select: { nome: true } },
        movimentos: { orderBy: { criadoEm: 'asc' }, include: { usuario: { select: { nome: true } } } },
      },
    });
    if (!caixa) throw new NotFoundException('Caixa não encontrado');
    const [vendas, formas] = await Promise.all([
      tx.venda.aggregate({
        where: { caixaId },
        _count: true,
        _sum: { totalCentavos: true, taxaServicoCentavos: true, descontoCentavos: true },
      }),
      tx.pagamento.groupBy({ by: ['forma'], where: { venda: { caixaId } }, _sum: { valorCentavos: true } }),
    ]);
    const porForma = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f, 0])) as Record<FormaPagamento, number>;
    for (const f of formas) porForma[f.forma] = f._sum.valorCentavos ?? 0;
    const soma = (tipo: 'sangria' | 'suprimento') =>
      caixa.movimentos.filter((m) => m.tipo === tipo).reduce((s, m) => s + m.valorCentavos, 0);
    const suprimentos = soma('suprimento');
    const sangrias = soma('sangria');
    const esperado = caixa.fechadoEm
      ? caixa.valorEsperadoCentavos!
      : caixa.valorInicialCentavos + suprimentos - sangrias + porForma.dinheiro;
    return {
      id: caixa.id,
      abertoPor: caixa.abertoPor.nome,
      abertoEm: caixa.abertoEm.toISOString(),
      fechadoPor: caixa.fechadoPor?.nome ?? null,
      fechadoEm: caixa.fechadoEm?.toISOString() ?? null,
      valorInicialCentavos: caixa.valorInicialCentavos,
      suprimentosCentavos: suprimentos,
      sangriasCentavos: sangrias,
      porForma,
      vendas: vendas._count,
      totalVendasCentavos: vendas._sum.totalCentavos ?? 0,
      taxaServicoCentavos: vendas._sum.taxaServicoCentavos ?? 0,
      descontosCentavos: vendas._sum.descontoCentavos ?? 0,
      dinheiroEsperadoCentavos: esperado,
      valorContadoCentavos: caixa.valorContadoCentavos,
      diferencaCentavos: caixa.valorContadoCentavos == null ? null : caixa.valorContadoCentavos - esperado,
      observacaoFechamento: caixa.observacaoFechamento,
      movimentos: caixa.movimentos.map((m) => ({
        id: m.id,
        tipo: m.tipo,
        valorCentavos: m.valorCentavos,
        motivo: m.motivo,
        usuario: m.usuario.nome,
        criadoEm: m.criadoEm.toISOString(),
      })),
    };
  }

  atual(): Promise<ResumoCaixa | null> {
    return this.tenant.executar(async (tx) => {
      const caixa = await tx.caixa.findFirst({ where: { fechadoEm: null } });
      return caixa ? this.resumo(tx, caixa.id) : null;
    });
  }

  ver(id: string): Promise<ResumoCaixa> {
    return this.tenant.executar((tx) => this.resumo(tx, id));
  }

  async abrir(valorInicialCentavos: number): Promise<ResumoCaixa> {
    const { restauranteId, usuarioId } = this.ctx();
    try {
      return await this.tenant.executar(async (tx) => {
        if (await tx.caixa.findFirst({ where: { fechadoEm: null } })) {
          throw new ConflictException('Já existe um caixa aberto');
        }
        const caixa = await tx.caixa.create({ data: { restauranteId, abertoPorId: usuarioId, valorInicialCentavos } });
        await registrarAuditoria(tx, { entidade: 'caixa', entidadeId: caixa.id, acao: 'criar', depois: { valorInicialCentavos } });
        return this.resumo(tx, caixa.id);
      });
    } catch (erro) {
      // Dois cliques ao mesmo tempo: o índice "um aberto por restaurante" barra o segundo.
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        throw new ConflictException('Já existe um caixa aberto');
      }
      throw erro;
    }
  }

  movimentar(dados: MovimentoCaixaEntrada): Promise<ResumoCaixa> {
    const { restauranteId, usuarioId } = this.ctx();
    return this.tenant.executar(async (tx) => {
      const caixa = await this.caixaAberto(tx);
      await tx.$queryRaw`SELECT id FROM caixa WHERE id = ${caixa.id}::uuid FOR UPDATE`;
      if (dados.tipo === 'sangria') {
        const { dinheiroEsperadoCentavos } = await this.resumo(tx, caixa.id);
        if (dados.valorCentavos > dinheiroEsperadoCentavos) {
          throw new BadRequestException(`Só há ${formatarReais(dinheiroEsperadoCentavos)} em dinheiro na gaveta`);
        }
      }
      const mov = await tx.movimentoCaixa.create({ data: { restauranteId, caixaId: caixa.id, usuarioId, ...dados } });
      await registrarAuditoria(tx, { entidade: 'caixa', entidadeId: caixa.id, acao: 'alterar', depois: { movimento: mov.id, ...dados } });
      return this.resumo(tx, caixa.id);
    });
  }

  fechar(dados: FecharCaixa): Promise<ResumoCaixa> {
    const { usuarioId } = this.ctx();
    return this.tenant.executar(async (tx) => {
      const caixa = await this.caixaAberto(tx);
      await tx.$queryRaw`SELECT id FROM caixa WHERE id = ${caixa.id}::uuid FOR UPDATE`;
      const antes = await this.resumo(tx, caixa.id);
      await tx.caixa.update({
        where: { id: caixa.id },
        data: {
          fechadoEm: new Date(),
          fechadoPorId: usuarioId,
          valorEsperadoCentavos: antes.dinheiroEsperadoCentavos,
          valorContadoCentavos: dados.valorContadoCentavos,
          observacaoFechamento: dados.observacao ?? null,
        },
      });
      const depois = await this.resumo(tx, caixa.id);
      await registrarAuditoria(tx, {
        entidade: 'caixa',
        entidadeId: caixa.id,
        acao: 'alterar',
        depois: {
          fechado: true,
          esperado: depois.dinheiroEsperadoCentavos,
          contado: depois.valorContadoCentavos,
          diferenca: depois.diferencaCentavos,
        },
      });
      return depois;
    });
  }

  /** Cobra uma comanda (de mesa ou de balcão) no caixa aberto. */
  fecharComanda(
    comandaId: string,
    dados: { taxaServico: boolean; descontoCentavos: number; pagamentos: PagamentoEntrada[] },
  ): Promise<VendaResposta> {
    const { restauranteId, usuarioId } = this.ctx();
    return this.tenant.executar(async (tx) => {
      const caixa = await this.caixaAberto(tx);
      // Trava a comanda: duas cobranças ao mesmo tempo não passam.
      const travada = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM comanda WHERE id = ${comandaId}::uuid FOR UPDATE`;
      if (travada.length === 0) throw new NotFoundException('Comanda não encontrada');
      const comanda = await tx.comanda.findFirstOrThrow({
        where: { id: comandaId },
        include: { itens: { include: { adicionais: true } } },
      });
      if (comanda.status !== 'aberta' && comanda.status !== 'conta_pedida') {
        throw new BadRequestException('Esta comanda já foi fechada');
      }
      if (comanda.itens.some((i) => i.status === 'pendente')) {
        throw new BadRequestException('Há itens não enviados. Envie para a cozinha ou tire antes de cobrar');
      }
      const validos = comanda.itens.filter((i) => i.status !== 'cancelado');
      const subtotal = validos.reduce((s, i) => s + totalItemCentavos(i), 0);
      if (subtotal === 0) throw new BadRequestException('Comanda sem itens para cobrar');

      const conta = calcularConta(subtotal, dados.taxaServico, dados.descontoCentavos);
      if (conta.totalCentavos < 0) throw new BadRequestException('Desconto maior que a conta');
      const pago = dados.pagamentos.reduce((s, p) => s + p.valorCentavos, 0);
      if (pago !== conta.totalCentavos) {
        throw new BadRequestException(
          `Os pagamentos somam ${formatarReais(pago)}, mas a conta é ${formatarReais(conta.totalCentavos)}`,
        );
      }

      const venda = await tx.venda.create({
        data: {
          restauranteId,
          caixaId: caixa.id,
          comandaId,
          operadorId: usuarioId,
          ...conta,
          pagamentos: {
            create: dados.pagamentos.map((p) => ({
              forma: p.forma,
              valorCentavos: p.valorCentavos,
              recebidoCentavos: p.forma === 'dinheiro' ? (p.recebidoCentavos ?? null) : null,
              trocoCentavos: trocoCentavos(p),
            })),
          },
        },
        include: { pagamentos: { orderBy: { criadoEm: 'asc' } } },
      });
      await tx.comanda.update({ where: { id: comandaId }, data: { status: 'fechada', fechadaEm: new Date() } });
      await baixarEstoqueDaVenda(tx, {
        restauranteId,
        vendaId: venda.id,
        usuarioId,
        itens: validos.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
      });
      await registrarAuditoria(tx, {
        entidade: 'venda',
        entidadeId: venda.id,
        acao: 'criar',
        depois: { comanda: comanda.numero, ...conta, pagamentos: dados.pagamentos },
      });
      const pagamentos = venda.pagamentos.map((p) => ({
        forma: p.forma,
        valorCentavos: p.valorCentavos,
        recebidoCentavos: p.recebidoCentavos,
        trocoCentavos: p.trocoCentavos,
      }));
      return {
        id: venda.id,
        comandaId,
        comandaNumero: comanda.numero,
        subtotalCentavos: venda.subtotalCentavos,
        taxaServicoCentavos: venda.taxaServicoCentavos,
        descontoCentavos: venda.descontoCentavos,
        totalCentavos: venda.totalCentavos,
        trocoCentavos: pagamentos.reduce((s, p) => s + p.trocoCentavos, 0),
        pagamentos,
        criadoEm: venda.criadoEm.toISOString(),
      };
    });
  }
}
