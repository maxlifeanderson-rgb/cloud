'use client';

import {
  formatarDiaIso,
  formatarQuantidade,
  formatarReais,
  NOMES_FORMAS_PAGAMENTO,
  type CaixaDoPeriodo,
  type InsumoResposta,
  type RelatorioVendas,
} from '@erp/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { formatarHora } from '@/components/dinheiro';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Aba = 'vendas' | 'caixas' | 'estoque';

/** Data de hoje (aaaa-mm-dd) em São Paulo, menos `dias`. */
function diaSp(dias = 0) {
  const d = new Date(Date.now() - dias * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
}

const ATALHOS = [
  { nome: 'Hoje', de: () => diaSp(0) },
  { nome: '7 dias', de: () => diaSp(6) },
  { nome: '30 dias', de: () => diaSp(29) },
];

/** Lista com barra horizontal: um único tom, valor em texto ao lado. */
function Barras({ titulo, linhas }: { titulo: string; linhas: { rotulo: string; valor: number; detalhe: string }[] }) {
  const maior = Math.max(1, ...linhas.map((l) => l.valor));
  return (
    <section aria-label={titulo} className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <h2 className="font-semibold">{titulo}</h2>
      {linhas.length === 0 && <p className="text-sm text-slate-500">Nenhuma venda no período.</p>}
      <ul className="flex flex-col gap-2">
        {linhas.map((l) => (
          <li key={l.rotulo} title={`${l.rotulo}: ${l.detalhe}`} className="flex flex-col gap-1">
            <div className="flex justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{l.rotulo}</span>
              <span className="shrink-0 font-medium tabular-nums">{l.detalhe}</span>
            </div>
            <div className="h-2 rounded bg-slate-100">
              <div className="h-2 rounded bg-marca-500" style={{ width: `${Math.max(2, (l.valor / maior) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <p className="text-sm text-slate-500">{rotulo}</p>
      <p className="text-xl font-bold tabular-nums">{valor}</p>
    </div>
  );
}

export default function PaginaRelatorios() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('relatorios');
  const [aba, setAba] = useState<Aba>('vendas');
  const [de, setDe] = useState(() => diaSp(6));
  const [ate, setAte] = useState(() => diaSp(0));
  const [vendas, setVendas] = useState<RelatorioVendas | null>(null);
  const [caixas, setCaixas] = useState<CaixaDoPeriodo[]>([]);
  const [insumos, setInsumos] = useState<InsumoResposta[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    setErro(null);
    const q = `de=${de}&ate=${ate}`;
    Promise.all([
      chamarApi<RelatorioVendas>(`/relatorios/vendas?${q}`),
      chamarApi<CaixaDoPeriodo[]>(`/relatorios/caixas?${q}`),
      chamarApi<InsumoResposta[]>('/estoque/insumos'),
    ])
      .then(([v, c, i]) => {
        setVendas(v);
        setCaixas(c);
        setInsumos(i);
      })
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar os relatórios'));
  }, [de, ate]);

  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!vendas && !erro) return <p className="p-6 text-slate-500">Carregando…</p>;

  const baixos = insumos.filter((i) => i.abaixoDoMinimo);
  const abas: { valor: Aba; nome: string }[] = [
    { valor: 'vendas', nome: 'Vendas' },
    { valor: 'caixas', nome: 'Caixas' },
    { valor: 'estoque', nome: `Estoque baixo${baixos.length ? ` (${baixos.length})` : ''}` },
  ];

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5">
      <Cabecalho titulo="Relatórios" />

      <div role="tablist" aria-label="Relatórios" className="flex rounded-lg border border-slate-300 bg-white p-1">
        {abas.map((a) => (
          <button
            key={a.valor}
            role="tab"
            aria-selected={aba === a.valor}
            onClick={() => setAba(a.valor)}
            className={`flex-1 rounded-md py-2 text-sm font-medium ${aba === a.valor ? 'bg-marca-600 text-white' : ''}`}
          >
            {a.nome}
          </button>
        ))}
      </div>

      {aba !== 'estoque' && (
        <section aria-label="Período" className="flex flex-col gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <div className="flex gap-2">
            {ATALHOS.map((a) => {
              const ativo = de === a.de() && ate === diaSp(0);
              return (
                <button
                  key={a.nome}
                  onClick={() => {
                    setDe(a.de());
                    setAte(diaSp(0));
                  }}
                  className={`flex-1 rounded-lg border py-2 text-sm ${ativo ? 'border-marca-600 bg-marca-600 text-white' : 'border-slate-300'}`}
                >
                  {a.nome}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-sm">
              De
              <input type="date" value={de} max={ate} onChange={(e) => e.target.value && setDe(e.target.value)} className="w-full min-w-0 rounded-lg border border-slate-300 px-2 py-2" />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm">
              Até
              <input type="date" value={ate} min={de} onChange={(e) => e.target.value && setAte(e.target.value)} className="w-full min-w-0 rounded-lg border border-slate-300 px-2 py-2" />
            </label>
          </div>
        </section>
      )}

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {aba === 'vendas' && vendas && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Numero rotulo="Vendido" valor={formatarReais(vendas.totais.totalCentavos)} />
            <Numero rotulo="Vendas" valor={String(vendas.totais.vendas)} />
            <Numero rotulo="Ticket médio" valor={formatarReais(vendas.totais.ticketMedioCentavos)} />
            <Numero rotulo="Taxa de serviço" valor={formatarReais(vendas.totais.taxaServicoCentavos)} />
          </div>
          {vendas.totais.descontoCentavos > 0 && (
            <p className="text-sm text-slate-600">Descontos dados no período: {formatarReais(vendas.totais.descontoCentavos)}</p>
          )}
          <Barras
            titulo="Vendas por dia"
            linhas={vendas.porDia.map((d) => ({
              rotulo: formatarDiaIso(d.dia),
              valor: d.totalCentavos,
              detalhe: `${formatarReais(d.totalCentavos)} · ${d.vendas} venda(s)`,
            }))}
          />
          <Barras
            titulo="Por forma de pagamento"
            linhas={vendas.porForma.map((f) => ({
              rotulo: NOMES_FORMAS_PAGAMENTO[f.forma],
              valor: f.totalCentavos,
              detalhe: formatarReais(f.totalCentavos),
            }))}
          />
          <Barras
            titulo="Por garçom"
            linhas={vendas.porGarcom.map((g) => ({
              rotulo: g.garcom,
              valor: g.totalCentavos,
              detalhe: `${formatarReais(g.totalCentavos)} · 10%: ${formatarReais(g.taxaServicoCentavos)}`,
            }))}
          />
          <Barras
            titulo="Por produto (valor dos itens, sem taxa e desconto)"
            linhas={vendas.porProduto.map((p) => ({
              rotulo: p.produto,
              valor: p.totalCentavos,
              detalhe: `${p.quantidade} un · ${formatarReais(p.totalCentavos)}`,
            }))}
          />
        </>
      )}

      {aba === 'caixas' && (
        <section aria-label="Fechamentos de caixa" className="flex flex-col gap-2">
          {caixas.length === 0 && <p className="text-sm text-slate-500">Nenhum caixa aberto no período.</p>}
          {caixas.map((c) => (
            <Link key={c.id} href={`/painel/relatorios/caixa/${c.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
              <span className="min-w-0">
                <span className="block font-medium">
                  {formatarDiaIso(diaDe(c.abertoEm))} · {formatarHora(c.abertoEm)}
                  {c.fechadoEm ? ` às ${formatarHora(c.fechadoEm)}` : ' · aberto'}
                </span>
                <span className="text-xs text-slate-500">
                  {c.abertoPor} · {c.vendas} venda(s) · {formatarReais(c.totalVendasCentavos)}
                </span>
              </span>
              <span
                className={`shrink-0 text-sm font-semibold ${
                  c.diferencaCentavos === null ? 'text-slate-500' : c.diferencaCentavos === 0 ? 'text-green-700' : 'text-red-700'
                }`}
              >
                {c.diferencaCentavos === null
                  ? 'Em aberto'
                  : c.diferencaCentavos === 0
                    ? 'Bateu'
                    : `${c.diferencaCentavos < 0 ? 'Faltou' : 'Sobrou'} ${formatarReais(Math.abs(c.diferencaCentavos))}`}
              </span>
            </Link>
          ))}
        </section>
      )}

      {aba === 'estoque' && (
        <section aria-label="Estoque baixo" className="flex flex-col gap-2">
          {baixos.length === 0 && <p className="text-sm text-slate-500">Nenhum insumo no mínimo. Tudo certo.</p>}
          {baixos.map((i) => (
            <Link key={i.id} href={`/painel/estoque/${i.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
              <span className="min-w-0">
                <span className="block font-medium">{i.nome}</span>
                <span className="text-xs text-slate-500">Mínimo {formatarQuantidade(i.estoqueMinimo, i.unidade)}</span>
              </span>
              <span className="shrink-0 font-semibold text-red-700">{formatarQuantidade(i.saldo, i.unidade)}</span>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}

function diaDe(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
}
