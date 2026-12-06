'use client';

import { formatarReais, type ComandaResumo, type MesaResposta } from '@erp/shared';
import { Clock, Plus, Receipt, ShoppingBag, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Aviso, Janela } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Filtro = 'todas' | 'livres' | 'ocupadas' | 'conta';

function tempoDesde(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

const ESTILO = {
  livre: { cartao: 'bg-white ring-slate-900/5 hover:ring-emerald-300', faixa: 'bg-emerald-400', rotulo: 'text-emerald-700', texto: 'Livre' },
  ocupada: { cartao: 'bg-marca-50 ring-marca-200 hover:ring-marca-400', faixa: 'bg-marca-500', rotulo: 'text-marca-700', texto: 'Ocupada' },
  conta: { cartao: 'bg-amber-50 ring-amber-300 hover:ring-amber-400', faixa: 'bg-amber-400', rotulo: 'text-amber-800', texto: 'Conta pedida' },
};

export default function PaginaMesas() {
  const router = useRouter();
  const { usuario, erro: erroSessao } = useUsuarioLogado('comandas');
  const [mesas, setMesas] = useState<MesaResposta[] | null>(null);
  const [comandas, setComandas] = useState<ComandaResumo[]>([]);
  const [escolhendo, setEscolhendo] = useState<MesaResposta | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    Promise.all([chamarApi<MesaResposta[]>('/mesas'), chamarApi<ComandaResumo[]>('/comandas')])
      .then(([m, c]) => {
        setMesas(m);
        setComandas(c);
      })
      .catch(() => setErro('Não foi possível carregar as mesas'));
  }, []);

  useEffect(() => {
    if (!usuario) return;
    carregar();
    const intervalo = setInterval(carregar, 15000);
    return () => clearInterval(intervalo);
  }, [usuario, carregar]);

  async function abrirComanda(mesaId: string | null) {
    setErro(null);
    try {
      const nova = await chamarApi<{ id: string }>('/comandas', { method: 'POST', body: JSON.stringify({ mesaId }) });
      router.push(`/comandas/${nova.id}`);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível abrir a comanda');
    }
  }

  function tocarMesa(mesa: MesaResposta) {
    if (mesa.comandas.length === 0) void abrirComanda(mesa.id);
    else if (mesa.comandas.length === 1) router.push(`/comandas/${mesa.comandas[0]!.id}`);
    else setEscolhendo(mesa);
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!mesas) return <p className="p-6 text-slate-500">Carregando…</p>;

  const porId = new Map(comandas.map((c) => [c.id, c]));
  const situacao = (m: MesaResposta) =>
    m.comandas.some((c) => c.status === 'conta_pedida') ? 'conta' : m.comandas.length > 0 ? 'ocupada' : 'livre';
  const contagem = { livre: 0, ocupada: 0, conta: 0 };
  mesas.forEach((m) => contagem[situacao(m)]++);
  const visiveis = mesas.filter(
    (m) =>
      filtro === 'todas' ||
      (filtro === 'livres' && situacao(m) === 'livre') ||
      (filtro === 'ocupadas' && situacao(m) === 'ocupada') ||
      (filtro === 'conta' && situacao(m) === 'conta'),
  );
  const semMesa = comandas.filter((c) => !c.mesa);
  const filtros: { id: Filtro; nome: string; n: number; ponto: string }[] = [
    { id: 'todas', nome: 'Todas', n: mesas.length, ponto: 'bg-slate-400' },
    { id: 'livres', nome: 'Livres', n: contagem.livre, ponto: 'bg-emerald-400' },
    { id: 'ocupadas', nome: 'Ocupadas', n: contagem.ocupada, ponto: 'bg-marca-500' },
    { id: 'conta', nome: 'Conta pedida', n: contagem.conta, ponto: 'bg-amber-400' },
  ];

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Mesas</h1>
          <p className="text-sm text-slate-500">
            {contagem.ocupada + contagem.conta} de {mesas.length} ocupadas · toque numa mesa livre para abrir
          </p>
        </div>
        <button
          onClick={() => abrirComanda(null)}
          className="flex items-center gap-2 rounded-xl bg-marca-600 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-marca-700"
        >
          <Plus className="size-5" aria-hidden /> Nova comanda avulsa
        </button>
      </header>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div role="tablist" aria-label="Filtrar mesas" className="flex gap-2 overflow-x-auto pb-1">
        {filtros.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filtro === f.id}
            onClick={() => setFiltro(f.id)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
              filtro === f.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50'
            }`}
          >
            <span className={`size-2 rounded-full ${f.ponto}`} aria-hidden />
            {f.nome}
            <span className={filtro === f.id ? 'text-white/70' : 'text-slate-400'}>{f.n}</span>
          </button>
        ))}
      </div>

      {mesas.length === 0 && <p className="text-slate-500">Nenhuma mesa cadastrada. Peça ao gerente para cadastrar.</p>}

      <section aria-label="Mesas" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {visiveis.map((mesa) => {
          const s = situacao(mesa);
          const estilo = ESTILO[s];
          const total = mesa.comandas.reduce((soma, c) => soma + c.totalCentavos, 0);
          const detalhe = mesa.comandas.map((c) => porId.get(c.id)).filter(Boolean) as ComandaResumo[];
          const primeira = detalhe.sort((a, b) => a.abertaEm.localeCompare(b.abertaEm))[0];
          return (
            <button
              key={mesa.id}
              onClick={() => tocarMesa(mesa)}
              aria-label={`Mesa ${mesa.numero}`}
              className={`relative flex min-h-32 flex-col overflow-hidden rounded-2xl p-4 text-left shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-md ${estilo.cartao}`}
            >
              <span className={`absolute inset-x-0 top-0 h-1 ${estilo.faixa}`} aria-hidden />
              <span className="flex items-start justify-between gap-2">
                <span className="text-3xl font-bold tracking-tight">{mesa.numero}</span>
                <span className={`text-xs font-semibold ${estilo.rotulo}`}>{s === 'livre' ? 'Livre' : estilo.texto}</span>
              </span>
              {s === 'livre' ? (
                <span className="mt-auto flex items-center gap-1 text-xs text-slate-400">
                  <Plus className="size-3.5" aria-hidden /> abrir comanda
                </span>
              ) : (
                <span className="mt-auto flex flex-col gap-0.5">
                  <span className="text-lg font-semibold tabular-nums">{formatarReais(total)}</span>
                  {primeira && (
                    <span className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="flex items-center gap-0.5">
                        <Clock className="size-3" aria-hidden /> {tempoDesde(primeira.abertaEm)}
                      </span>
                      <span className="flex min-w-0 items-center gap-0.5 truncate">
                        <User className="size-3 shrink-0" aria-hidden /> {primeira.garcom.nome.split(' ')[0]}
                      </span>
                    </span>
                  )}
                  {mesa.comandas.length > 1 && <span className="text-xs text-slate-500">{mesa.comandas.length} comandas</span>}
                </span>
              )}
            </button>
          );
        })}
      </section>

      <section aria-label="Comandas sem mesa" className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShoppingBag className="size-5 text-slate-400" aria-hidden /> Comandas sem mesa
          <span className="font-normal text-slate-500">({semMesa.length})</span>
        </h2>
        {semMesa.length === 0 && <p className="text-sm text-slate-500">Nenhuma.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {semMesa.map((c) => (
            <Link
              key={c.id}
              href={`/comandas/${c.id}`}
              className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 transition hover:shadow-md"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-slate-100 text-slate-500">
                <Receipt className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  Comanda {c.numero}
                  {c.nomeCliente && <span className="font-normal text-slate-600"> · {c.nomeCliente}</span>}
                </span>
                <span className="block text-xs text-slate-500">
                  {c.garcom.nome} · há {tempoDesde(c.abertaEm)}
                </span>
              </span>
              <span className="font-semibold tabular-nums">{formatarReais(c.totalCentavos)}</span>
            </Link>
          ))}
        </div>
      </section>

      {escolhendo && (
        <Janela titulo={`Mesa ${escolhendo.numero}`} fechar={() => setEscolhendo(null)} largura="max-w-sm">
          {escolhendo.comandas.map((c) => (
            <Link key={c.id} href={`/comandas/${c.id}`} className="flex justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
              <span>Comanda {c.numero}</span>
              <span className="font-semibold">{formatarReais(c.totalCentavos)}</span>
            </Link>
          ))}
          <button onClick={() => abrirComanda(escolhendo.id)} className="rounded-xl bg-marca-600 py-3 font-semibold text-white hover:bg-marca-700">
            Nova comanda nesta mesa
          </button>
        </Janela>
      )}
    </main>
  );
}
