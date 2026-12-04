import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  FichaTecnicaEntrada,
  FichaTecnicaResposta,
  InsumoEntrada,
  InsumoResposta,
  MovimentoEstoqueEntrada,
  MovimentoEstoqueResposta,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { registrarAuditoria } from '../auditoria/auditoria';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';

type Tx = Prisma.TransactionClient;
const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);

function abaixoDoMinimo(saldo: Prisma.Decimal, minimo: Prisma.Decimal) {
  return minimo.gt(0) ? saldo.lte(minimo) : saldo.lt(0);
}

@Injectable()
export class EstoqueService {
  constructor(private readonly tenant: TenantService) {}

  private ctx() {
    const ctx = contextoAtual();
    if (!ctx?.restauranteId || !ctx.usuarioId) throw new Error('Contexto sem usuário');
    return { restauranteId: ctx.restauranteId, usuarioId: ctx.usuarioId };
  }

  private async saldo(tx: Tx, insumoId: string) {
    const r = await tx.movimentoEstoque.aggregate({ where: { insumoId }, _sum: { quantidade: true } });
    return r._sum.quantidade ?? D(0);
  }

  private async buscarInsumo(tx: Tx, id: string) {
    const insumo = await tx.insumo.findFirst({ where: { id, ativo: true } });
    if (!insumo) throw new NotFoundException('Insumo não encontrado');
    return insumo;
  }

  private async paraResposta(tx: Tx, ids?: string[]): Promise<InsumoResposta[]> {
    const insumos = await tx.insumo.findMany({
      where: { ativo: true, ...(ids ? { id: { in: ids } } : {}) },
      orderBy: { nome: 'asc' },
      include: { _count: { select: { fichas: true } } },
    });
    const saldos = await tx.movimentoEstoque.groupBy({
      by: ['insumoId'],
      where: { insumoId: { in: insumos.map((i) => i.id) } },
      _sum: { quantidade: true },
    });
    const porId = new Map(saldos.map((s) => [s.insumoId, s._sum.quantidade ?? D(0)]));
    return insumos.map((i) => {
      const saldo = porId.get(i.id) ?? D(0);
      return {
        id: i.id,
        nome: i.nome,
        unidade: i.unidade,
        estoqueMinimo: i.estoqueMinimo.toString(),
        saldo: saldo.toString(),
        abaixoDoMinimo: abaixoDoMinimo(saldo, i.estoqueMinimo),
        usadoEm: i._count.fichas,
      };
    });
  }

  listar(): Promise<InsumoResposta[]> {
    return this.tenant.executar((tx) => this.paraResposta(tx));
  }

  private conflitoDeNome<T>(promessa: Promise<T>, nome: string): Promise<T> {
    return promessa.catch((erro) => {
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        throw new ConflictException(`Já existe um insumo chamado "${nome}"`);
      }
      throw erro;
    });
  }

  criar(dados: InsumoEntrada): Promise<InsumoResposta> {
    const { restauranteId } = this.ctx();
    return this.conflitoDeNome(
      this.tenant.executar(async (tx) => {
        const inativo = await tx.insumo.findFirst({ where: { nome: dados.nome, ativo: false } });
        const insumo = inativo
          ? await tx.insumo.update({ where: { id: inativo.id }, data: { ...dados, ativo: true } })
          : await tx.insumo.create({ data: { restauranteId, ...dados } });
        await registrarAuditoria(tx, { entidade: 'insumo', entidadeId: insumo.id, acao: 'criar', depois: dados });
        return (await this.paraResposta(tx, [insumo.id]))[0]!;
      }),
      dados.nome,
    );
  }

  editar(id: string, dados: InsumoEntrada): Promise<InsumoResposta> {
    return this.conflitoDeNome(
      this.tenant.executar(async (tx) => {
        const antes = await this.buscarInsumo(tx, id);
        if (antes.unidade !== dados.unidade && (await tx.movimentoEstoque.count({ where: { insumoId: id } })) > 0) {
          throw new BadRequestException('Não dá para trocar a unidade de um insumo que já tem movimentos');
        }
        await tx.insumo.update({ where: { id }, data: dados });
        await registrarAuditoria(tx, { entidade: 'insumo', entidadeId: id, acao: 'alterar', antes, depois: dados });
        return (await this.paraResposta(tx, [id]))[0]!;
      }),
      dados.nome,
    );
  }

  desativar(id: string) {
    return this.tenant.executar(async (tx) => {
      const insumo = await this.buscarInsumo(tx, id);
      const fichas = await tx.fichaTecnica.count({ where: { insumoId: id } });
      if (fichas > 0) throw new BadRequestException(`Tire o insumo das fichas técnicas antes (${fichas} produto(s))`);
      await tx.insumo.update({ where: { id }, data: { ativo: false } });
      await registrarAuditoria(tx, { entidade: 'insumo', entidadeId: id, acao: 'excluir', antes: insumo });
    });
  }

  movimentos(insumoId: string): Promise<MovimentoEstoqueResposta[]> {
    return this.tenant.executar(async (tx) => {
      await this.buscarInsumo(tx, insumoId);
      const movs = await tx.movimentoEstoque.findMany({
        where: { insumoId },
        orderBy: { criadoEm: 'desc' },
        take: 100,
        include: { usuario: { select: { nome: true } }, venda: { select: { comanda: { select: { numero: true } } } } },
      });
      return movs.map((m) => ({
        id: m.id,
        tipo: m.tipo,
        quantidade: m.quantidade.toString(),
        custoUnitCentavos: m.custoUnitCentavos,
        motivo: m.motivo,
        usuario: m.usuario?.nome ?? null,
        comandaNumero: m.venda?.comanda.numero ?? null,
        criadoEm: m.criadoEm.toISOString(),
      }));
    });
  }

  movimentar(dados: MovimentoEstoqueEntrada): Promise<InsumoResposta> {
    const { restauranteId, usuarioId } = this.ctx();
    return this.tenant.executar(async (tx) => {
      await this.buscarInsumo(tx, dados.insumoId);
      // Trava o insumo: uma contagem e uma venda ao mesmo tempo não se atropelam.
      await tx.$queryRaw`SELECT id FROM insumo WHERE id = ${dados.insumoId}::uuid FOR UPDATE`;
      const informado = D(dados.quantidade);
      let tipo: 'entrada' | 'perda' | 'ajuste';
      let quantidade: Prisma.Decimal;
      if (dados.tipo === 'entrada') {
        tipo = 'entrada';
        quantidade = informado;
      } else if (dados.tipo === 'perda') {
        tipo = 'perda';
        quantidade = informado.negated();
      } else {
        tipo = 'ajuste';
        quantidade = informado.minus(await this.saldo(tx, dados.insumoId));
        if (quantidade.isZero()) throw new BadRequestException('O estoque já está com essa quantidade');
      }
      const mov = await tx.movimentoEstoque.create({
        data: {
          restauranteId,
          insumoId: dados.insumoId,
          tipo,
          quantidade,
          custoUnitCentavos: tipo === 'entrada' ? (dados.custoUnitCentavos ?? null) : null,
          motivo: dados.motivo ?? null,
          usuarioId,
        },
      });
      await registrarAuditoria(tx, {
        entidade: 'movimento_estoque',
        entidadeId: mov.id,
        acao: 'criar',
        depois: { insumoId: dados.insumoId, tipo, quantidade: quantidade.toString(), informado: dados.quantidade, motivo: mov.motivo },
      });
      return (await this.paraResposta(tx, [dados.insumoId]))[0]!;
    });
  }

  /** Produtos que já têm ficha técnica. */
  fichas(): Promise<FichaTecnicaResposta[]> {
    return this.tenant.executar(async (tx) => {
      const produtos = await tx.produto.findMany({
        where: { ativo: true, fichaTecnica: { some: {} } },
        orderBy: { nome: 'asc' },
        include: { fichaTecnica: { include: { insumo: true }, orderBy: { criadoEm: 'asc' } } },
      });
      return produtos.map((p) => ({
        produtoId: p.id,
        produto: p.nome,
        itens: p.fichaTecnica.map((f) => ({
          insumoId: f.insumoId,
          nome: f.insumo.nome,
          unidade: f.insumo.unidade,
          quantidade: f.quantidade.toString(),
        })),
      }));
    });
  }

  ficha(produtoId: string): Promise<FichaTecnicaResposta> {
    return this.tenant.executar((tx) => this.buscarFicha(tx, produtoId));
  }

  private async buscarFicha(tx: Tx, produtoId: string): Promise<FichaTecnicaResposta> {
    const produto = await tx.produto.findFirst({
      where: { id: produtoId, ativo: true },
      include: { fichaTecnica: { include: { insumo: true }, orderBy: { criadoEm: 'asc' } } },
    });
    if (!produto) throw new NotFoundException('Produto não encontrado');
    return {
      produtoId,
      produto: produto.nome,
      itens: produto.fichaTecnica.map((f) => ({
        insumoId: f.insumoId,
        nome: f.insumo.nome,
        unidade: f.insumo.unidade,
        quantidade: f.quantidade.toString(),
      })),
    };
  }

  salvarFicha(produtoId: string, dados: FichaTecnicaEntrada): Promise<FichaTecnicaResposta> {
    const { restauranteId } = this.ctx();
    return this.tenant.executar(async (tx) => {
      const antes = await this.buscarFicha(tx, produtoId);
      const ids = dados.itens.map((i) => i.insumoId);
      const existentes = await tx.insumo.count({ where: { id: { in: ids }, ativo: true } });
      if (existentes !== ids.length) throw new BadRequestException('Insumo não encontrado');
      await tx.fichaTecnica.deleteMany({ where: { produtoId } });
      await tx.fichaTecnica.createMany({
        data: dados.itens.map((i) => ({ restauranteId, produtoId, insumoId: i.insumoId, quantidade: D(i.quantidade) })),
      });
      await registrarAuditoria(tx, {
        entidade: 'ficha_tecnica',
        entidadeId: produtoId,
        acao: 'alterar',
        antes: antes.itens,
        depois: dados.itens,
      });
      return this.buscarFicha(tx, produtoId);
    });
  }
}
