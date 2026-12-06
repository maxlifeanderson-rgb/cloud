import { Injectable } from '@nestjs/common';
import type { Dashboard, FormaPagamento, ResumoDia } from '@erp/shared';
import { CaixaService } from '../caixa/caixa.service';
import { TenantService } from '../tenant/tenant.service';

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
/** Item na cozinha há este tempo ou mais conta como atrasado. */
const MINUTOS_ATRASO = 15;

/**
 * Painel do dono: só consultas, na transação do restaurante (o RLS filtra também aqui).
 * Os dias são cortados no fuso do restaurante.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly tenant: TenantService,
    private readonly caixa: CaixaService,
  ) {}

  ver(): Promise<Dashboard> {
    return this.tenant.executar(async (tx) => {
      const { fusoHorario: fuso } = await tx.restaurante.findFirstOrThrow({ select: { fusoHorario: true } });
      const [l] = await tx.$queryRaw<{ hoje: string; inicio_hoje: Date; fim_hoje: Date; inicio_sp: Date; fim_sp: Date; agora_sp: Date; inicio_7: Date }[]>`
        WITH d AS (SELECT (now() AT TIME ZONE ${fuso})::date AS hoje)
        SELECT to_char(hoje, 'YYYY-MM-DD') AS hoje,
               hoje::timestamp AT TIME ZONE ${fuso} AS inicio_hoje,
               (hoje + 1)::timestamp AT TIME ZONE ${fuso} AS fim_hoje,
               (hoje - 7)::timestamp AT TIME ZONE ${fuso} AS inicio_sp,
               (hoje - 6)::timestamp AT TIME ZONE ${fuso} AS fim_sp,
               now() - interval '7 days' AS agora_sp,
               (hoje - 6)::timestamp AT TIME ZONE ${fuso} AS inicio_7
        FROM d`;
      const { hoje, inicio_hoje: inicioHoje, fim_hoje: fimHoje, inicio_sp: inicioSp, fim_sp: fimSp, agora_sp: agoraSp, inicio_7: inicio7 } = l!;

      const resumo = async (de: Date, ate: Date): Promise<ResumoDia> => {
        const [r] = await tx.$queryRaw<{ vendas: bigint; total: bigint | null }[]>`
          SELECT count(*) AS vendas, sum(total_centavos) AS total FROM venda
          WHERE criado_em >= ${de} AND criado_em < ${ate}`;
        const vendas = n(r!.vendas);
        const total = n(r!.total);
        return { vendas, totalCentavos: total, ticketMedioCentavos: vendas ? Math.round(total / vendas) : 0 };
      };
      const vendasHoje = await resumo(inicioHoje, fimHoje);
      const vendasSemanaPassada = await resumo(inicioSp, agoraSp);

      const horas = await tx.$queryRaw<{ hora: number; hoje: bigint; sp: bigint }[]>`
        SELECT extract(hour FROM criado_em AT TIME ZONE ${fuso})::int AS hora,
               sum(CASE WHEN criado_em >= ${inicioHoje} THEN total_centavos ELSE 0 END) AS hoje,
               sum(CASE WHEN criado_em < ${fimSp} THEN total_centavos ELSE 0 END) AS sp
        FROM venda
        WHERE (criado_em >= ${inicioSp} AND criado_em < ${fimSp}) OR criado_em >= ${inicioHoje}
        GROUP BY 1`;
      const porHoraMapa = new Map(horas.map((h) => [h.hora, h]));
      const porHora = Array.from({ length: 24 }, (_, hora) => ({
        hora,
        hojeCentavos: n(porHoraMapa.get(hora)?.hoje),
        semanaPassadaCentavos: n(porHoraMapa.get(hora)?.sp),
      }));

      const dias = await tx.$queryRaw<{ dia: string; vendas: bigint; total: bigint }[]>`
        SELECT to_char(g.dia, 'YYYY-MM-DD') AS dia, count(v.id) AS vendas, coalesce(sum(v.total_centavos), 0) AS total
        FROM generate_series(${hoje}::date - 6, ${hoje}::date, interval '1 day') AS g(dia)
        LEFT JOIN venda v ON (v.criado_em AT TIME ZONE ${fuso})::date = g.dia::date AND v.criado_em >= ${inicio7}
        GROUP BY g.dia ORDER BY g.dia`;

      const top = await tx.$queryRaw<{ produto: string; quantidade: bigint; total: bigint }[]>`
        SELECT max(i.nome_produto) AS produto, sum(i.quantidade) AS quantidade,
               sum(i.quantidade * (i.preco_unit_centavos + coalesce(a.soma, 0))) AS total
        FROM venda v
        JOIN item_comanda i ON i.comanda_id = v.comanda_id AND i.status <> 'cancelado'
        LEFT JOIN (SELECT item_id, sum(preco_centavos) AS soma FROM item_comanda_adicional GROUP BY item_id) a ON a.item_id = i.id
        WHERE v.criado_em >= ${inicioHoje}
        GROUP BY i.produto_id ORDER BY total DESC, produto LIMIT 5`;

      const formas = await tx.$queryRaw<{ forma: FormaPagamento; total: bigint }[]>`
        SELECT p.forma, sum(p.valor_centavos) AS total
        FROM pagamento p JOIN venda v ON v.id = p.venda_id
        WHERE v.criado_em >= ${inicioHoje}
        GROUP BY p.forma ORDER BY total DESC`;

      const [abertas] = await tx.$queryRaw<{ comandas: bigint; valor: bigint | null; mesas: bigint; contas: bigint }[]>`
        SELECT count(*) AS comandas,
               (SELECT sum(i.quantidade * (i.preco_unit_centavos + coalesce(a.soma, 0)))
                  FROM item_comanda i
                  JOIN comanda c2 ON c2.id = i.comanda_id AND c2.status IN ('aberta', 'conta_pedida')
                  LEFT JOIN (SELECT item_id, sum(preco_centavos) AS soma FROM item_comanda_adicional GROUP BY item_id) a ON a.item_id = i.id
                  WHERE i.status <> 'cancelado') AS valor,
               count(DISTINCT mesa_id) AS mesas,
               count(*) FILTER (WHERE status = 'conta_pedida') AS contas
        FROM comanda WHERE status IN ('aberta', 'conta_pedida')`;
      const mesasTotal = await tx.mesa.count({ where: { ativo: true } });

      const [cozinha] = await tx.$queryRaw<{ na_cozinha: bigint; atrasados: bigint; preparo_medio: number | null }[]>`
        SELECT count(*) FILTER (WHERE status IN ('novo', 'em_preparo')) AS na_cozinha,
               count(*) FILTER (WHERE status IN ('novo', 'em_preparo')
                                  AND enviado_em <= now() - make_interval(mins => ${MINUTOS_ATRASO}::int)) AS atrasados,
               (SELECT avg(extract(epoch FROM pronto_em - enviado_em) / 60)::float8 FROM item_comanda
                 WHERE pronto_em >= ${inicioHoje} AND enviado_em IS NOT NULL) AS preparo_medio
        FROM item_comanda`;

      const caixaAberto = await tx.caixa.findFirst({ where: { fechadoEm: null }, select: { id: true } });
      const resumoCaixa = caixaAberto ? await this.caixa.resumo(tx, caixaAberto.id) : null;

      const baixos = await tx.$queryRaw<{ id: string; nome: string }[]>`
        SELECT i.id, i.nome FROM insumo i
        LEFT JOIN (SELECT insumo_id, sum(quantidade) AS saldo FROM movimento_estoque GROUP BY insumo_id) s ON s.insumo_id = i.id
        WHERE i.ativo AND CASE WHEN i.estoque_minimo > 0 THEN coalesce(s.saldo, 0) <= i.estoque_minimo
                               ELSE coalesce(s.saldo, 0) < 0 END
        ORDER BY i.nome`;

      return {
        hoje,
        vendasHoje,
        vendasSemanaPassada,
        porHora,
        ultimos7Dias: dias.map((d) => ({ dia: d.dia, vendas: n(d.vendas), totalCentavos: n(d.total) })),
        topProdutosHoje: top.map((t) => ({ produto: t.produto, quantidade: n(t.quantidade), totalCentavos: n(t.total) })),
        formasHoje: formas.map((f) => ({ forma: f.forma, totalCentavos: n(f.total) })),
        agora: {
          comandasAbertas: n(abertas!.comandas),
          valorEmAbertoCentavos: n(abertas!.valor),
          mesasOcupadas: n(abertas!.mesas),
          mesasTotal,
          contasPedidas: n(abertas!.contas),
          itensNaCozinha: n(cozinha!.na_cozinha),
          itensAtrasados: n(cozinha!.atrasados),
          preparoMedioMin: cozinha!.preparo_medio === null ? null : Math.round(cozinha!.preparo_medio),
        },
        caixa: {
          aberto: !!resumoCaixa,
          dinheiroNaGavetaCentavos: resumoCaixa?.dinheiroEsperadoCentavos ?? null,
          abertoPor: resumoCaixa?.abertoPor ?? null,
        },
        estoqueBaixo: { total: baixos.length, insumos: baixos.slice(0, 5) },
      };
    });
  }
}
