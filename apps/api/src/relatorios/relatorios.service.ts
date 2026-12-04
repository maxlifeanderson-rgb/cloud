import { Injectable } from '@nestjs/common';
import type { CaixaDoPeriodo, FormaPagamento, Periodo, RelatorioVendas } from '@erp/shared';
import { Prisma } from '@prisma/client';
import { TenantService } from '../tenant/tenant.service';

type Tx = Prisma.TransactionClient;
const n = (v: bigint | number | null) => Number(v ?? 0);

/**
 * Relatórios são só consultas (nenhuma tabela nova). Rodam na transação do restaurante,
 * então o RLS também filtra estas consultas em SQL.
 */
@Injectable()
export class RelatoriosService {
  constructor(private readonly tenant: TenantService) {}

  /** Começo e fim do período no fuso do restaurante (o dia final entra inteiro). */
  private async intervalo(tx: Tx, periodo: Periodo) {
    const restaurante = await tx.restaurante.findFirstOrThrow({ select: { fusoHorario: true } });
    const fuso = restaurante.fusoHorario;
    const [limites] = await tx.$queryRaw<{ inicio: Date; fim: Date }[]>`
      SELECT (${periodo.de}::date)::timestamp AT TIME ZONE ${fuso} AS inicio,
             (${periodo.ate}::date + 1)::timestamp AT TIME ZONE ${fuso} AS fim`;
    return { fuso, inicio: limites!.inicio, fim: limites!.fim };
  }

  vendas(periodo: Periodo): Promise<RelatorioVendas> {
    return this.tenant.executar(async (tx) => {
      const { fuso, inicio, fim } = await this.intervalo(tx, periodo);
      const noPeriodo = Prisma.sql`v.criado_em >= ${inicio} AND v.criado_em < ${fim}`;

      const porDia = await tx.$queryRaw<{ dia: string; vendas: bigint; total: bigint }[]>`
        SELECT to_char((v.criado_em AT TIME ZONE ${fuso})::date, 'YYYY-MM-DD') AS dia,
               count(*) AS vendas, sum(v.total_centavos) AS total
        FROM venda v WHERE ${noPeriodo}
        GROUP BY 1 ORDER BY 1`;

      const [totais] = await tx.$queryRaw<{ vendas: bigint; total: bigint | null; taxa: bigint | null; desconto: bigint | null }[]>`
        SELECT count(*) AS vendas, sum(v.total_centavos) AS total,
               sum(v.taxa_servico_centavos) AS taxa, sum(v.desconto_centavos) AS desconto
        FROM venda v WHERE ${noPeriodo}`;

      const porProduto = await tx.$queryRaw<{ produto_id: string; produto: string; quantidade: bigint; total: bigint }[]>`
        SELECT i.produto_id, max(i.nome_produto) AS produto, sum(i.quantidade) AS quantidade,
               sum(i.quantidade * (i.preco_unit_centavos + coalesce(a.soma, 0))) AS total
        FROM venda v
        JOIN item_comanda i ON i.comanda_id = v.comanda_id AND i.status <> 'cancelado'
        LEFT JOIN (
          SELECT item_id, sum(preco_centavos) AS soma FROM item_comanda_adicional GROUP BY item_id
        ) a ON a.item_id = i.id
        WHERE ${noPeriodo}
        GROUP BY i.produto_id ORDER BY total DESC, produto`;

      const porGarcom = await tx.$queryRaw<{ garcom_id: string; garcom: string; vendas: bigint; total: bigint; taxa: bigint }[]>`
        SELECT c.garcom_id, u.nome AS garcom, count(*) AS vendas,
               sum(v.total_centavos) AS total, sum(v.taxa_servico_centavos) AS taxa
        FROM venda v
        JOIN comanda c ON c.id = v.comanda_id
        JOIN usuario u ON u.id = c.garcom_id
        WHERE ${noPeriodo}
        GROUP BY c.garcom_id, u.nome ORDER BY total DESC`;

      const porForma = await tx.$queryRaw<{ forma: FormaPagamento; pagamentos: bigint; total: bigint }[]>`
        SELECT p.forma, count(*) AS pagamentos, sum(p.valor_centavos) AS total
        FROM pagamento p JOIN venda v ON v.id = p.venda_id
        WHERE ${noPeriodo}
        GROUP BY p.forma ORDER BY total DESC`;

      const vendas = n(totais!.vendas);
      const total = n(totais!.total);
      return {
        periodo,
        totais: {
          vendas,
          totalCentavos: total,
          ticketMedioCentavos: vendas ? Math.round(total / vendas) : 0,
          taxaServicoCentavos: n(totais!.taxa),
          descontoCentavos: n(totais!.desconto),
        },
        porDia: porDia.map((d) => ({ dia: d.dia, vendas: n(d.vendas), totalCentavos: n(d.total) })),
        porProduto: porProduto.map((p) => ({
          produtoId: p.produto_id,
          produto: p.produto,
          quantidade: n(p.quantidade),
          totalCentavos: n(p.total),
        })),
        porGarcom: porGarcom.map((g) => ({
          garcomId: g.garcom_id,
          garcom: g.garcom,
          vendas: n(g.vendas),
          totalCentavos: n(g.total),
          taxaServicoCentavos: n(g.taxa),
        })),
        porForma: porForma.map((f) => ({ forma: f.forma, pagamentos: n(f.pagamentos), totalCentavos: n(f.total) })),
      };
    });
  }

  caixas(periodo: Periodo): Promise<CaixaDoPeriodo[]> {
    return this.tenant.executar(async (tx) => {
      const { inicio, fim } = await this.intervalo(tx, periodo);
      const caixas = await tx.caixa.findMany({
        where: { abertoEm: { gte: inicio, lt: fim } },
        orderBy: { abertoEm: 'desc' },
        include: { abertoPor: { select: { nome: true } }, fechadoPor: { select: { nome: true } } },
      });
      const vendas = await tx.venda.groupBy({
        by: ['caixaId'],
        where: { caixaId: { in: caixas.map((c) => c.id) } },
        _count: true,
        _sum: { totalCentavos: true },
      });
      const porCaixa = new Map(vendas.map((v) => [v.caixaId, v]));
      return caixas.map((c) => ({
        id: c.id,
        abertoEm: c.abertoEm.toISOString(),
        fechadoEm: c.fechadoEm?.toISOString() ?? null,
        abertoPor: c.abertoPor.nome,
        fechadoPor: c.fechadoPor?.nome ?? null,
        vendas: porCaixa.get(c.id)?._count ?? 0,
        totalVendasCentavos: porCaixa.get(c.id)?._sum.totalCentavos ?? 0,
        diferencaCentavos:
          c.valorContadoCentavos !== null && c.valorEsperadoCentavos !== null ? c.valorContadoCentavos - c.valorEsperadoCentavos : null,
      }));
    });
  }
}
