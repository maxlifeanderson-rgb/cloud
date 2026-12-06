'use client';

import { formatarReais, type ComandaResumo, type MesaResposta } from '@erp/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function PaginaMesas() {
  const router = useRouter();
  const { usuario, erro: erroSessao } = useUsuarioLogado('comandas');
  const [mesas, setMesas] = useState<MesaResposta[] | null>(null);
  const [comandas, setComandas] = useState<ComandaResumo[]>([]);
  const [escolhendo, setEscolhendo] = useState<MesaResposta | null>(null);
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

  const semMesa = comandas.filter((c) => !c.mesa);

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-5">
      <Cabecalho titulo="Mesas" />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {mesas.length === 0 && <p className="text-slate-500">Nenhuma mesa cadastrada. Peça ao gerente para cadastrar.</p>}

      <section aria-label="Mesas" className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {mesas.map((mesa) => {
          const total = mesa.comandas.reduce((s, c) => s + c.totalCentavos, 0);
          const contaPedida = mesa.comandas.some((c) => c.status === 'conta_pedida');
          const ocupada = mesa.comandas.length > 0;
          const cor = contaPedida
            ? 'bg-amber-100 border-amber-400'
            : ocupada
              ? 'bg-marca-50 border-marca-400'
              : 'bg-white border-slate-200';
          return (
            <button
              key={mesa.id}
              onClick={() => tocarMesa(mesa)}
              aria-label={`Mesa ${mesa.numero}`}
              className={`flex aspect-square flex-col items-center justify-center rounded-xl border-2 p-2 shadow-sm ${cor}`}
            >
              <span className="text-2xl font-bold">{mesa.numero}</span>
              <span className="text-xs">
                {contaPedida ? 'Conta pedida' : ocupada ? formatarReais(total) : 'Livre'}
              </span>
            </button>
          );
        })}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Comandas sem mesa</h2>
          <button onClick={() => abrirComanda(null)} className="rounded-lg bg-marca-600 px-3 py-2 text-sm font-semibold text-white">
            Nova comanda avulsa
          </button>
        </div>
        {semMesa.length === 0 && <p className="text-sm text-slate-500">Nenhuma.</p>}
        {semMesa.map((c) => (
          <Link key={c.id} href={`/comandas/${c.id}`} className="flex justify-between rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
            <span>
              Comanda {c.numero}
              {c.nomeCliente && ` · ${c.nomeCliente}`}
            </span>
            <span className="font-semibold">{formatarReais(c.totalCentavos)}</span>
          </Link>
        ))}
      </section>

      {escolhendo && (
        <div className="fixed inset-0 z-10 flex items-end bg-black/40 sm:items-center sm:justify-center" onClick={() => setEscolhendo(null)}>
          <div className="flex w-full flex-col gap-2 rounded-t-2xl bg-white p-5 sm:max-w-sm sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">Mesa {escolhendo.numero}</h2>
            {escolhendo.comandas.map((c) => (
              <Link key={c.id} href={`/comandas/${c.id}`} className="flex justify-between rounded-lg border p-3">
                <span>Comanda {c.numero}</span>
                <span>{formatarReais(c.totalCentavos)}</span>
              </Link>
            ))}
            <button onClick={() => abrirComanda(escolhendo.id)} className="rounded-lg bg-marca-600 py-3 font-semibold text-white">
              Nova comanda nesta mesa
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
