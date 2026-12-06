'use client';

import { formatarReais, NOMES_STATUS_COMANDA, type ComandaResumo, type ResumoCaixa } from '@erp/shared';
import { ArrowDownToLine, ArrowUpFromLine, Lock, Search, ShoppingCart, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CampoReais, textoParaCentavos } from '@/components/dinheiro';
import { ResumoCaixaCartao } from '@/components/resumo-caixa';
import { Aviso, Botao, Campo, Janela, Tecla } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useAtalhos } from '@/lib/usar-atalhos';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Painel = 'sangria' | 'suprimento' | 'fechar' | null;

const nomeComanda = (c: ComandaResumo) =>
  `${c.mesa ? `Mesa ${c.mesa.numero} · ` : ''}Comanda ${c.numero}${c.nomeCliente ? ` · ${c.nomeCliente}` : ''}`;

/** Pode ir direto para a cobrança (tudo enviado e com valor). */
const prontaParaCobrar = (c: ComandaResumo) => c.itensPendentes === 0 && c.totalCentavos > 0;

/** Número digitado acha a mesa ou a comanda; texto acha cliente ou garçom. Mesa exata vem primeiro. */
function filtrar(comandas: ComandaResumo[], busca: string) {
  const termo = busca.trim().toLowerCase();
  if (!termo) return comandas;
  if (/^\d+$/.test(termo)) {
    const n = Number(termo);
    const peso = (c: ComandaResumo) => (c.mesa?.numero === n ? 0 : c.numero === n ? 1 : 2);
    return comandas
      .filter((c) => c.mesa?.numero === n || c.numero === n || String(c.mesa?.numero ?? '').startsWith(termo))
      .sort((a, b) => peso(a) - peso(b));
  }
  return comandas.filter((c) => `${c.nomeCliente ?? ''} ${c.garcom.nome}`.toLowerCase().includes(termo));
}

function minutosDesde(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

function BotaoAcao({ tecla, onClick, children, destaque = false }: { tecla: string; onClick: () => void; children: ReactNode; destaque?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-left font-semibold shadow-sm transition ${
        destaque ? 'bg-marca-600 text-white hover:bg-marca-700' : 'bg-white text-slate-800 ring-1 ring-slate-900/10 hover:bg-slate-50'
      }`}
    >
      <span className="flex items-center gap-2">{children}</span>
      <Tecla clara={destaque}>{tecla}</Tecla>
    </button>
  );
}

export default function PaginaCaixa() {
  const router = useRouter();
  const { usuario, erro: erroSessao } = useUsuarioLogado('caixa');
  const [caixa, setCaixa] = useState<ResumoCaixa | null | undefined>(undefined);
  const [fechado, setFechado] = useState<ResumoCaixa | null>(null);
  const [comandas, setComandas] = useState<ComandaResumo[]>([]);
  const [busca, setBusca] = useState('');
  const [marcada, setMarcada] = useState(0);
  const [painel, setPainel] = useState<Painel>(null);
  const [valor, setValor] = useState('');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const campoBusca = useRef<HTMLInputElement>(null);

  const carregar = useCallback(() => {
    Promise.all([chamarApi<{ caixa: ResumoCaixa | null }>('/caixa/atual'), chamarApi<ComandaResumo[]>('/comandas')])
      .then(([r, c]) => {
        setCaixa(r.caixa);
        // Conta pedida primeiro; depois por mesa/número.
        setComandas(
          [...c].sort(
            (a, b) =>
              Number(b.status === 'conta_pedida') - Number(a.status === 'conta_pedida') ||
              (a.mesa?.numero ?? 1e9) - (b.mesa?.numero ?? 1e9) ||
              a.numero - b.numero,
          ),
        );
      })
      .catch(() => setErro('Não foi possível carregar o caixa'));
  }, []);

  useEffect(() => {
    if (!usuario) return;
    carregar();
    const intervalo = setInterval(carregar, 15000);
    return () => clearInterval(intervalo);
  }, [usuario, carregar]);

  const lista = filtrar(comandas, busca);
  useEffect(() => setMarcada(0), [busca]);

  function abrirPainel(qual: Painel) {
    if (!caixa) return;
    setPainel(qual);
    setValor('');
    setTexto('');
    setErro(null);
  }
  function fecharPainel() {
    setPainel(null);
    setErro(null);
    setTimeout(() => campoBusca.current?.focus(), 0);
  }

  function abrirComanda(c: ComandaResumo | undefined) {
    if (!c) return;
    router.push(prontaParaCobrar(c) ? `/caixa/cobrar/${c.id}` : `/comandas/${c.id}`);
  }

  useAtalhos(
    {
      F2: () => router.push('/caixa/balcao'),
      F3: () => campoBusca.current?.focus(),
      F7: () => abrirPainel('sangria'),
      F8: () => abrirPainel('suprimento'),
      F9: () => abrirPainel('fechar'),
    },
    !!caixa && painel === null,
  );

  async function enviar(caminho: string, corpo: object) {
    setErro(null);
    setSalvando(true);
    try {
      return await chamarApi<ResumoCaixa>(caminho, { method: 'POST', body: JSON.stringify(corpo) });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível concluir');
      return null;
    } finally {
      setSalvando(false);
    }
  }

  async function abrirCaixa(e: FormEvent) {
    e.preventDefault();
    const centavos = textoParaCentavos(valor);
    if (centavos === null) return setErro('Valor inválido. Use o formato 100,00');
    const r = await enviar('/caixa/abrir', { valorInicialCentavos: centavos });
    if (r) {
      setFechado(null);
      setValor('');
      setCaixa(r);
    }
  }

  async function movimentar(e: FormEvent) {
    e.preventDefault();
    const centavos = textoParaCentavos(valor);
    if (!centavos) return setErro('Informe um valor maior que zero');
    const r = await enviar('/caixa/movimentos', { tipo: painel, valorCentavos: centavos, motivo: texto });
    if (r) {
      setCaixa(r);
      fecharPainel();
    }
  }

  async function fecharCaixa(e: FormEvent) {
    e.preventDefault();
    const centavos = textoParaCentavos(valor);
    if (centavos === null || valor.trim() === '') return setErro('Informe o dinheiro contado. Use o formato 100,00');
    const r = await enviar('/caixa/fechar', { valorContadoCentavos: centavos, observacao: texto });
    if (r) {
      setFechado(r);
      setCaixa(null);
      setPainel(null);
    }
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (caixa === undefined) return <p className="p-6 text-slate-500">Carregando…</p>;

  if (!caixa) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6 lg:py-10">
        <h1 className="text-2xl font-bold tracking-tight">Caixa</h1>
        {fechado && (
          <>
            <Aviso tipo="sucesso">Caixa fechado.</Aviso>
            <ResumoCaixaCartao caixa={fechado} />
          </>
        )}
        <form onSubmit={abrirCaixa} className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
          <span className="grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-600">
            <Wallet className="size-6" aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-bold">Abrir o caixa</h2>
            <p className="text-sm text-slate-600">Conte o dinheiro de troco que está na gaveta.</p>
          </div>
          <CampoReais rotulo="Troco inicial" valor={valor} aoMudar={setValor} autoFocus />
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Botao type="submit" disabled={salvando}>
            <span className="flex items-center justify-center gap-2">
              Abrir caixa <Tecla clara>Enter</Tecla>
            </span>
          </Botao>
        </form>
      </main>
    );
  }

  const contado = textoParaCentavos(valor);
  const diferenca = contado === null || valor.trim() === '' ? null : contado - caixa.dinheiroEsperadoCentavos;
  const contasPedidas = comandas.filter((c) => c.status === 'conta_pedida').length;

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
            <span className="size-2 rounded-full bg-emerald-500" aria-hidden /> Caixa aberto · {caixa.abertoPor}
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Caixa</h1>
        </div>
        <dl className="flex gap-3">
          <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm ring-1 ring-slate-900/5">
            <dt className="text-xs text-slate-500">Dinheiro na gaveta</dt>
            <dd className="text-lg font-semibold">{formatarReais(caixa.dinheiroEsperadoCentavos)}</dd>
          </div>
          <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm ring-1 ring-slate-900/5">
            <dt className="text-xs text-slate-500">Vendido ({caixa.vendas})</dt>
            <dd className="text-lg font-semibold">{formatarReais(caixa.totalVendasCentavos)}</dd>
          </div>
        </dl>
      </header>

      {erro && !painel && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <section aria-label="Comandas para cobrar" className="flex min-w-0 flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              ref={campoBusca}
              autoFocus
              aria-label="Buscar mesa ou comanda"
              placeholder="Digite a mesa, a comanda ou o cliente e tecle Enter"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setMarcada((m) => Math.min(lista.length - 1, m + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setMarcada((m) => Math.max(0, m - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  abrirComanda(lista[marcada]);
                } else if (e.key === 'Escape') {
                  setBusca('');
                }
              }}
              className="w-full rounded-2xl border border-slate-300 bg-white py-4 pr-16 pl-12 text-lg shadow-sm focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
            />
            <span className="absolute top-1/2 right-4 hidden -translate-y-1/2 sm:block">
              <Tecla>F3</Tecla>
            </span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <h2 className="font-semibold">
              Comandas abertas <span className="font-normal text-slate-500">({comandas.length})</span>
            </h2>
            {contasPedidas > 0 && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                {contasPedidas} {contasPedidas === 1 ? 'conta pedida' : 'contas pedidas'}
              </span>
            )}
          </div>

          {lista.length === 0 && (
            <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-900/5">
              {busca ? 'Nenhuma comanda encontrada.' : 'Nenhuma comanda aberta.'}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {lista.map((c, i) => {
              const pedida = c.status === 'conta_pedida';
              return (
                <li key={c.id}>
                  <button
                    onClick={() => abrirComanda(c)}
                    onMouseEnter={() => setMarcada(i)}
                    aria-label={nomeComanda(c)}
                    className={`flex w-full items-center gap-4 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 transition ${
                      i === marcada ? 'ring-2 ring-marca-500' : pedida ? 'ring-amber-300' : 'ring-slate-900/5'
                    }`}
                  >
                    <span
                      className={`grid size-12 shrink-0 place-items-center rounded-xl text-lg font-bold ${
                        pedida ? 'bg-amber-100 text-amber-900' : c.mesa ? 'bg-marca-50 text-marca-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.mesa ? c.mesa.numero : <ShoppingCart className="size-5" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">
                        {c.mesa ? `Mesa ${c.mesa.numero}` : 'Balcão'} · Comanda {c.numero}
                        {c.nomeCliente && <span className="font-normal text-slate-600"> · {c.nomeCliente}</span>}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {NOMES_STATUS_COMANDA[c.status]} · {c.garcom.nome} · há {minutosDesde(c.abertaEm)}
                        {c.itensPendentes > 0 && <span className="text-red-700"> · {c.itensPendentes} não enviado(s)</span>}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-semibold tabular-nums">{formatarReais(c.totalCentavos)}</span>
                      {i === marcada && (
                        <span className="hidden items-center gap-1 text-xs text-slate-500 sm:flex">
                          {prontaParaCobrar(c) ? 'cobrar' : 'abrir'} <Tecla>Enter</Tecla>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="flex flex-col gap-4">
          <div className="grid gap-2">
            <BotaoAcao tecla="F2" onClick={() => router.push('/caixa/balcao')} destaque>
              <ShoppingCart className="size-5" aria-hidden /> Venda no balcão
            </BotaoAcao>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              <BotaoAcao tecla="F7" onClick={() => abrirPainel('sangria')}>
                <ArrowUpFromLine className="size-5 text-slate-400" aria-hidden /> Sangria
              </BotaoAcao>
              <BotaoAcao tecla="F8" onClick={() => abrirPainel('suprimento')}>
                <ArrowDownToLine className="size-5 text-slate-400" aria-hidden /> Suprimento
              </BotaoAcao>
            </div>
            <BotaoAcao tecla="F9" onClick={() => abrirPainel('fechar')}>
              <Lock className="size-5 text-slate-400" aria-hidden /> Fechar caixa
            </BotaoAcao>
          </div>
          <ResumoCaixaCartao caixa={caixa} />
        </aside>
      </div>

      {(painel === 'sangria' || painel === 'suprimento') && (
        <Janela titulo={painel === 'sangria' ? 'Sangria (tirar dinheiro)' : 'Suprimento (colocar dinheiro)'} fechar={fecharPainel}>
          <form onSubmit={movimentar} className="flex flex-col gap-3">
            <CampoReais rotulo="Valor" valor={valor} aoMudar={setValor} autoFocus />
            <Campo
              rotulo="Motivo"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={painel === 'sangria' ? 'Ex.: depósito no banco' : 'Ex.: mais troco'}
            />
            {erro && <Aviso tipo="erro">{erro}</Aviso>}
            <BotoesJanela salvando={salvando} confirmar="Confirmar" voltar={fecharPainel} />
          </form>
        </Janela>
      )}

      {painel === 'fechar' && (
        <Janela titulo="Fechar o caixa" fechar={fecharPainel}>
          <form onSubmit={fecharCaixa} className="flex flex-col gap-3">
            <p className="text-sm text-slate-600">
              Conte o dinheiro da gaveta. Pelo sistema deveria ter <strong>{formatarReais(caixa.dinheiroEsperadoCentavos)}</strong>.
            </p>
            <CampoReais rotulo="Dinheiro contado" valor={valor} aoMudar={setValor} autoFocus />
            {diferenca !== null && (
              <p className={`font-semibold ${diferenca === 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                {diferenca === 0 ? 'Bateu certinho' : `${diferenca < 0 ? 'Faltando' : 'Sobrando'} ${formatarReais(Math.abs(diferenca))}`}
              </p>
            )}
            <Campo rotulo="Observação (opcional)" value={texto} onChange={(e) => setTexto(e.target.value)} />
            {erro && <Aviso tipo="erro">{erro}</Aviso>}
            <BotoesJanela salvando={salvando} confirmar="Fechar caixa" voltar={fecharPainel} />
          </form>
        </Janela>
      )}
    </main>
  );
}

function BotoesJanela({ salvando, confirmar, voltar }: { salvando: boolean; confirmar: string; voltar: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={voltar} className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 py-3 font-medium hover:bg-slate-50">
        Voltar <Tecla>Esc</Tecla>
      </button>
      <button
        type="submit"
        disabled={salvando}
        className="flex items-center justify-center gap-2 rounded-xl bg-marca-600 py-3 font-semibold text-white hover:bg-marca-700 disabled:opacity-60"
      >
        {confirmar} <Tecla clara>Enter</Tecla>
      </button>
    </div>
  );
}
