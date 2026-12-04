import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CategoriaCardapio,
  CategoriaEntrada,
  ProdutoCardapio,
  ProdutoEntradaValidada,
} from '@erp/shared';
import type { Prisma } from '@prisma/client';
import { registrarAuditoria } from '../auditoria/auditoria';
import { contextoAtual } from '../tenant/contexto';
import { TenantService } from '../tenant/tenant.service';

type Tx = Prisma.TransactionClient;

const INCLUIR_GRUPOS = {
  gruposAdicionais: {
    where: { ativo: true },
    orderBy: { ordem: 'asc' },
    include: { adicionais: { where: { ativo: true }, orderBy: { ordem: 'asc' } } },
  },
} satisfies Prisma.ProdutoInclude;

type ProdutoComGrupos = Prisma.ProdutoGetPayload<{ include: typeof INCLUIR_GRUPOS }>;

function paraProduto(p: ProdutoComGrupos): ProdutoCardapio {
  return {
    id: p.id,
    categoriaId: p.categoriaId,
    nome: p.nome,
    descricao: p.descricao,
    precoCentavos: p.precoCentavos,
    disponivel: p.disponivel,
    setorPreparo: p.setorPreparo,
    unidade: p.unidade,
    ncm: p.ncm,
    cfop: p.cfop,
    cest: p.cest,
    gruposAdicionais: p.gruposAdicionais.map((g) => ({
      id: g.id,
      nome: g.nome,
      minimo: g.minimo,
      maximo: g.maximo,
      adicionais: g.adicionais.map((a) => ({
        id: a.id,
        nome: a.nome,
        precoCentavos: a.precoCentavos,
        disponivel: a.disponivel,
      })),
    })),
  };
}

@Injectable()
export class CardapioService {
  constructor(private readonly tenant: TenantService) {}

  listar(): Promise<CategoriaCardapio[]> {
    return this.tenant.executar(async (tx) => {
      const categorias = await tx.categoria.findMany({
        where: { ativo: true },
        orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
        include: {
          produtos: { where: { ativo: true }, orderBy: [{ ordem: 'asc' }, { nome: 'asc' }], include: INCLUIR_GRUPOS },
        },
      });
      return categorias.map((c) => ({ id: c.id, nome: c.nome, ordem: c.ordem, produtos: c.produtos.map(paraProduto) }));
    });
  }

  // ---------- Categorias ----------

  criarCategoria(dados: CategoriaEntrada) {
    return this.tenant.executar(async (tx) => {
      const ordem = dados.ordem ?? (await tx.categoria.count({ where: { ativo: true } }));
      const categoria = await tx.categoria.create({
        data: { restauranteId: contextoAtual()!.restauranteId!, nome: dados.nome, ordem },
      });
      await registrarAuditoria(tx, { entidade: 'categoria', entidadeId: categoria.id, acao: 'criar', depois: categoria });
      return { id: categoria.id, nome: categoria.nome, ordem: categoria.ordem };
    });
  }

  editarCategoria(id: string, dados: CategoriaEntrada) {
    return this.tenant.executar(async (tx) => {
      const antes = await this.buscarCategoria(tx, id);
      const depois = await tx.categoria.update({ where: { id }, data: { nome: dados.nome, ordem: dados.ordem } });
      await registrarAuditoria(tx, { entidade: 'categoria', entidadeId: id, acao: 'alterar', antes, depois });
      return { id: depois.id, nome: depois.nome, ordem: depois.ordem };
    });
  }

  removerCategoria(id: string) {
    return this.tenant.executar(async (tx) => {
      const antes = await this.buscarCategoria(tx, id);
      const produtos = await tx.produto.count({ where: { categoriaId: id, ativo: true } });
      if (produtos > 0) {
        throw new BadRequestException('Mova ou remova os produtos desta categoria antes de apagá-la');
      }
      const depois = await tx.categoria.update({ where: { id }, data: { ativo: false } });
      await registrarAuditoria(tx, { entidade: 'categoria', entidadeId: id, acao: 'excluir', antes, depois });
    });
  }

  private async buscarCategoria(tx: Tx, id: string) {
    const categoria = await tx.categoria.findFirst({ where: { id, ativo: true } });
    if (!categoria) throw new NotFoundException('Categoria não encontrada');
    return categoria;
  }

  // ---------- Produtos ----------

  criarProduto(dados: ProdutoEntradaValidada) {
    return this.tenant.executar(async (tx) => {
      await this.buscarCategoria(tx, dados.categoriaId);
      const { gruposAdicionais, ...campos } = dados;
      const ordem = await tx.produto.count({ where: { categoriaId: dados.categoriaId, ativo: true } });
      const produto = await tx.produto.create({
        data: { ...campos, ordem, restauranteId: contextoAtual()!.restauranteId! },
      });
      await this.sincronizarGrupos(tx, produto.id, gruposAdicionais);
      const completo = await this.buscarProduto(tx, produto.id);
      await registrarAuditoria(tx, { entidade: 'produto', entidadeId: produto.id, acao: 'criar', depois: completo });
      return completo;
    });
  }

  editarProduto(id: string, dados: ProdutoEntradaValidada) {
    return this.tenant.executar(async (tx) => {
      const antes = await this.buscarProduto(tx, id);
      await this.buscarCategoria(tx, dados.categoriaId);
      const { gruposAdicionais, ...campos } = dados;
      await tx.produto.update({ where: { id }, data: campos });
      await this.sincronizarGrupos(tx, id, gruposAdicionais);
      const depois = await this.buscarProduto(tx, id);
      await registrarAuditoria(tx, { entidade: 'produto', entidadeId: id, acao: 'alterar', antes, depois });
      return depois;
    });
  }

  alterarDisponibilidade(id: string, disponivel: boolean) {
    return this.tenant.executar(async (tx) => {
      const antes = await this.buscarProduto(tx, id);
      await tx.produto.update({ where: { id }, data: { disponivel } });
      const depois = await this.buscarProduto(tx, id);
      await registrarAuditoria(tx, {
        entidade: 'produto',
        entidadeId: id,
        acao: 'alterar',
        antes: { disponivel: antes.disponivel },
        depois: { disponivel },
      });
      return depois;
    });
  }

  removerProduto(id: string) {
    return this.tenant.executar(async (tx) => {
      const antes = await this.buscarProduto(tx, id);
      await tx.produto.update({ where: { id }, data: { ativo: false } });
      await registrarAuditoria(tx, { entidade: 'produto', entidadeId: id, acao: 'excluir', antes });
    });
  }

  private async buscarProduto(tx: Tx, id: string): Promise<ProdutoCardapio> {
    const produto = await tx.produto.findFirst({ where: { id, ativo: true }, include: INCLUIR_GRUPOS });
    if (!produto) throw new NotFoundException('Produto não encontrado');
    return paraProduto(produto);
  }

  /**
   * Deixa os grupos de adicionais do produto iguais à lista recebida.
   * Itens com id são atualizados, sem id são criados e os que sumiram da lista são
   * desativados (não apagados, para o histórico de pedidos continuar fazendo sentido).
   */
  private async sincronizarGrupos(tx: Tx, produtoId: string, grupos: ProdutoEntradaValidada['gruposAdicionais']) {
    const restauranteId = contextoAtual()!.restauranteId!;
    const existentes = await tx.grupoAdicional.findMany({
      where: { produtoId, ativo: true },
      include: { adicionais: { where: { ativo: true } } },
    });
    const idsRecebidos = new Set(grupos.map((g) => g.id).filter(Boolean));

    for (const g of existentes) {
      if (!idsRecebidos.has(g.id)) {
        await tx.grupoAdicional.update({ where: { id: g.id }, data: { ativo: false } });
      }
    }

    for (const [ordemGrupo, grupo] of grupos.entries()) {
      const dadosGrupo = { nome: grupo.nome, minimo: grupo.minimo, maximo: grupo.maximo, ordem: ordemGrupo };
      let grupoId: string;
      let adicionaisExistentes: { id: string }[] = [];
      if (grupo.id) {
        const atual = existentes.find((e) => e.id === grupo.id);
        if (!atual) throw new BadRequestException('Grupo de adicionais não pertence a este produto');
        await tx.grupoAdicional.update({ where: { id: grupo.id }, data: dadosGrupo });
        grupoId = grupo.id;
        adicionaisExistentes = atual.adicionais;
      } else {
        grupoId = (await tx.grupoAdicional.create({ data: { ...dadosGrupo, produtoId, restauranteId } })).id;
      }

      const adicionaisRecebidos = new Set(grupo.adicionais.map((a) => a.id).filter(Boolean));
      for (const a of adicionaisExistentes) {
        if (!adicionaisRecebidos.has(a.id)) {
          await tx.adicional.update({ where: { id: a.id }, data: { ativo: false } });
        }
      }
      for (const [ordem, adicional] of grupo.adicionais.entries()) {
        const dados = {
          nome: adicional.nome,
          precoCentavos: adicional.precoCentavos,
          disponivel: adicional.disponivel,
          ordem,
        };
        if (adicional.id) {
          if (!adicionaisExistentes.some((e) => e.id === adicional.id)) {
            throw new BadRequestException('Adicional não pertence a este grupo');
          }
          await tx.adicional.update({ where: { id: adicional.id }, data: dados });
        } else {
          await tx.adicional.create({ data: { ...dados, grupoId, restauranteId } });
        }
      }
    }
  }
}
