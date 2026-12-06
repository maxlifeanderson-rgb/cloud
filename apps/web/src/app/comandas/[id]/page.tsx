'use client';

import {
  formatarReais,
  NOMES_STATUS_COMANDA,
  NOMES_STATUS_ITEM,
  PERFIS_CAIXA,
  PERFIS_SUPERVISAO,
  type ComandaDetalhe,
  type ComandaResumo,
  type MesaResposta,
  type StatusItem,
} from '@erp/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Aviso } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useAvisoFila } from '@/lib/usar-aviso-fila';
import { useUsuarioLogado } from '@/lib/usar-sessao';

const CORES: Record<StatusItem, string> = {
  pendente: 'bg-slate-200 text-slate-800',
  novo: 'bg-sky-100 text-sky-800',
  em_preparo: 'bg-amber-100 text-amber-800',
  pronto: 'bg-green-100 text-green-800',
  entregue: 'bg-slate-100 text-slate-600',
  cancelado: 'bg-red-100 text-red-800 line-through',
};

export default function PaginaComanda() {
  const { id } = useParams<{ id: string }>();
  const { usuario, erro: erroSessao } = useUsuarioLogado('comandas');
  const [comanda, setComanda] = useState<ComandaDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [painel, setPainel] = useState<'transferir' | 'juntar' | null>(null);
  const [mesas, setMesas] = useState<MesaResposta[]>([]);
  const [outras, setOutras] = useState<ComandaResumo[]>([]);

  const carregar = useCallback(() => {
    chamarApi<ComandaDetalhe>(`/comandas/${id}`)
      .then(setComanda)
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar'));
  }, [id]);

  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);
  // Atualiza sozinha quando a cozinha muda um item (ex.: ficou pronto).
  useAvisoFila(!!usuario, carregar);

  async function acao(caminho: string, opcoes: RequestInit = { method: 'POST' }) {
    setErro(null);
    try {
      setComanda(await chamarApi<ComandaDetalhe>(caminho, opcoes));
      setPainel(null);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível concluir');
    }
  }

  async function abrirPainel(qual: 'transferir' | 'juntar') {
    if (qual === 'transferir') setMesas(await chamarApi<MesaResposta[]>('/mesas'));
    else setOutras((await chamarApi<ComandaResumo[]>('/comandas')).filter((c) => c.id !== id));
    setPainel(qual);
  }

  async function entregar(itemId: string) {
    setErro(null);
    try {
      await chamarApi('/cozinha/status', { method: 'POST', body: JSON.stringify({ itemIds: [itemId], status: 'entregue' }) });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível marcar como entregue');
    }
    carregar();
  }

  function cancelar(itemId: string, nome: string) {
    const motivo = window.prompt(`Motivo do cancelamento de "${nome}"`);
    if (!motivo) return;
    void acao(`/comandas/${id}/itens/${itemId}/cancelar`, { method: 'POST', body: JSON.stringify({ motivo }) });
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!comanda) return <p className="p-6 text-slate-500">{erro ?? 'Carregando…'}</p>;

  const aberta = comanda.status === 'aberta';
  const emUso = aberta || comanda.status === 'conta_pedida';
  const supervisor = usuario ? PERFIS_SUPERVISAO.includes(usuario.perfil) : false;
  const operaCaixa = usuario ? PERFIS_CAIXA.includes(usuario.perfil) : false;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-5 pb-60">
      <header className="flex items-center gap-3">
        <Link href="/comandas" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          ← Mesas
        </Link>
        <div>
          <h1 className="text-xl font-bold">
            {comanda.mesa ? `Mesa ${comanda.mesa.numero}` : 'Sem mesa'} · Comanda {comanda.numero}
          </h1>
          <p className="text-sm text-slate-500">
            {NOMES_STATUS_COMANDA[comanda.status]} · Garçom: {comanda.garcom.nome}
          </p>
        </div>
      </header>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <ul aria-label="Itens da comanda" className="flex flex-col gap-2">
        {comanda.itens.length === 0 && <p className="text-slate-500">Nenhum item ainda.</p>}
        {comanda.itens.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
            <div className="min-w-0">
              <p className="font-semibold">
                {item.quantidade}× {item.nomeProduto}
              </p>
              {item.adicionais.length > 0 && (
                <p className="text-sm text-slate-600">+ {item.adicionais.map((a) => a.nome).join(', ')}</p>
              )}
              {item.observacao && <p className="text-sm italic text-slate-600">Obs.: {item.observacao}</p>}
              <span className={`mt-1 inline-block rounded px-2 py-0.5 text-xs ${CORES[item.status]}`}>
                {NOMES_STATUS_ITEM[item.status]}
              </span>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="font-semibold">{formatarReais(item.totalCentavos)}</span>
              {item.status === 'pronto' && (
                <button
                  onClick={() => entregar(item.id)}
                  className="rounded-lg bg-green-700 px-3 py-1 text-sm font-semibold text-white"
                >
                  Entregue
                </button>
              )}
              {item.status === 'pendente' && (
                <button
                  onClick={() => acao(`/comandas/${id}/itens/${item.id}`, { method: 'DELETE' })}
                  className="text-sm text-red-700 underline"
                >
                  Tirar
                </button>
              )}
              {emUso && !['pendente', 'cancelado'].includes(item.status) && (item.status === 'novo' || supervisor) && (
                <button onClick={() => cancelar(item.id, item.nomeProduto)} className="text-sm text-red-700 underline">
                  Cancelar
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {emUso && (
        <div className="flex flex-wrap gap-2 text-sm">
          <button onClick={() => abrirPainel('transferir')} className="rounded-lg border border-slate-300 px-3 py-2">
            Transferir mesa
          </button>
          <button onClick={() => abrirPainel('juntar')} className="rounded-lg border border-slate-300 px-3 py-2">
            Juntar comanda
          </button>
          {aberta && (
            <button onClick={() => acao(`/comandas/${id}/pedir-conta`)} className="rounded-lg border border-slate-300 px-3 py-2">
              Pedir a conta
            </button>
          )}
          {comanda.status === 'conta_pedida' && supervisor && (
            <button onClick={() => acao(`/comandas/${id}/reabrir`)} className="rounded-lg border border-slate-300 px-3 py-2">
              Reabrir
            </button>
          )}
        </div>
      )}

      {painel === 'transferir' && (
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="font-semibold">Transferir para</h2>
          <div className="grid grid-cols-4 gap-2">
            {mesas
              .filter((m) => m.id !== comanda.mesa?.id)
              .map((m) => (
                <button
                  key={m.id}
                  onClick={() => acao(`/comandas/${id}/transferir`, { method: 'POST', body: JSON.stringify({ mesaId: m.id }) })}
                  className="rounded-lg border py-3 font-semibold"
                >
                  {m.numero}
                </button>
              ))}
          </div>
        </section>
      )}

      {painel === 'juntar' && (
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="font-semibold">Trazer os itens de qual comanda para esta?</h2>
          {outras.length === 0 && <p className="text-sm text-slate-500">Não há outras comandas abertas.</p>}
          {outras.map((c) => (
            <button
              key={c.id}
              onClick={() => acao(`/comandas/${id}/juntar`, { method: 'POST', body: JSON.stringify({ comandaOrigemId: c.id }) })}
              className="flex justify-between rounded-lg border p-3"
            >
              <span>
                {c.mesa ? `Mesa ${c.mesa.numero} · ` : ''}Comanda {c.numero}
              </span>
              <span>{formatarReais(c.totalCentavos)}</span>
            </button>
          ))}
        </section>
      )}

      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 p-4 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          <div className="flex justify-between text-lg font-bold">
            <span>Total</span>
            <span>{formatarReais(comanda.totalCentavos)}</span>
          </div>
          {emUso && operaCaixa && comanda.itensPendentes === 0 && comanda.totalCentavos > 0 && (
            <Link href={`/caixa/cobrar/${id}`} className="rounded-lg bg-green-700 py-3 text-center font-semibold text-white">
              Cobrar
            </Link>
          )}
          {aberta && (
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/comandas/${id}/adicionar`} className="rounded-lg border-2 border-marca-600 py-3 text-center font-semibold">
                Adicionar item
              </Link>
              <button
                onClick={() => acao(`/comandas/${id}/enviar`)}
                disabled={comanda.itensPendentes === 0}
                className="rounded-lg bg-marca-600 py-3 font-semibold text-white disabled:opacity-40"
              >
                Enviar ({comanda.itensPendentes})
              </button>
            </div>
          )}
        </div>
      </footer>
    </main>
  );
}
