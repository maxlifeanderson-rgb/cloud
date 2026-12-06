'use client';

import {
  formatarReais,
  NOMES_STATUS_COMANDA,
  NOMES_STATUS_ITEM,
  PERFIS_SUPERVISAO,
  type ComandaDetalhe,
  type ComandaResumo,
  type MesaResposta,
  type StatusItem,
} from '@erp/shared';
import { ArrowLeft, ArrowRightLeft, Check, HandCoins, Merge, Plus, RotateCcw, Send, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Aviso, Campo, Janela } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useAvisoFila } from '@/lib/usar-aviso-fila';
import { useUsuarioLogado } from '@/lib/usar-sessao';

const CORES: Record<StatusItem, string> = {
  pendente: 'bg-slate-200 text-slate-700',
  novo: 'bg-sky-50 text-sky-700',
  em_preparo: 'bg-amber-50 text-amber-800',
  pronto: 'bg-emerald-50 text-emerald-700',
  entregue: 'bg-slate-100 text-slate-500',
  cancelado: 'bg-red-50 text-red-700',
};

export default function PaginaComanda() {
  const { id } = useParams<{ id: string }>();
  const { usuario, erro: erroSessao } = useUsuarioLogado('comandas');
  const [comanda, setComanda] = useState<ComandaDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [painel, setPainel] = useState<'transferir' | 'juntar' | null>(null);
  const [mesas, setMesas] = useState<MesaResposta[]>([]);
  const [outras, setOutras] = useState<ComandaResumo[]>([]);
  const [cancelando, setCancelando] = useState<{ id: string; nome: string } | null>(null);
  const [motivo, setMotivo] = useState('');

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

  async function confirmarCancelamento(e: FormEvent) {
    e.preventDefault();
    if (!cancelando || motivo.trim().length < 3) return setErro('Informe o motivo do cancelamento');
    const alvo = cancelando;
    setCancelando(null);
    await acao(`/comandas/${id}/itens/${alvo.id}/cancelar`, { method: 'POST', body: JSON.stringify({ motivo }) });
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!comanda) return <p className="p-6 text-slate-500">{erro ?? 'Carregando…'}</p>;

  const aberta = comanda.status === 'aberta';
  const emUso = aberta || comanda.status === 'conta_pedida';
  const supervisor = usuario ? PERFIS_SUPERVISAO.includes(usuario.perfil) : false;
  const operaCaixa = usuario ? usuario.areas.includes('caixa') : false;

  const ativos = comanda.itens.filter((i) => i.status !== 'cancelado');
  const quantidadeItens = ativos.reduce((t, i) => t + i.quantidade, 0);

  const ativos = comanda.itens.filter((i) => i.status !== 'cancelado');
  const quantidadeItens = ativos.reduce((t, i) => t + i.quantidade, 0);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 pb-64 lg:px-8 lg:pb-8">
      <header className="flex items-center gap-3">
        <Link
          href="/comandas"
          aria-label="Voltar às mesas"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">
            {comanda.mesa ? `Mesa ${comanda.mesa.numero}` : 'Sem mesa'} · Comanda {comanda.numero}
          </h1>
          <p className="text-sm text-slate-500">
            <span className={comanda.status === 'conta_pedida' ? 'font-semibold text-amber-700' : ''}>{NOMES_STATUS_COMANDA[comanda.status]}</span> · Garçom:{' '}
            {comanda.garcom.nome}
          </p>
        </div>
      </header>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <section className="flex min-w-0 flex-col gap-3">
          <h2 className="font-semibold">
            Itens <span className="font-normal text-slate-500">({quantidadeItens})</span>
          </h2>
          <ul aria-label="Itens da comanda" className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
            {comanda.itens.length === 0 && (
              <li className="px-4 py-10 text-center text-sm text-slate-500">
                Nenhum item ainda.
                {aberta && (
                  <Link href={`/comandas/${id}/adicionar`} className="mt-1 block font-semibold text-marca-700">
                    Lançar o primeiro pedido
                  </Link>
                )}
              </li>
            )}
            {comanda.itens.map((item) => (
              <li key={item.id} className={`flex items-start gap-3 p-4 ${item.status === 'cancelado' ? 'bg-slate-50 opacity-60' : ''}`}>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-sm font-bold tabular-nums">{item.quantidade}×</span>
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${item.status === 'cancelado' ? 'line-through' : ''}`}>
                    <span className="sr-only">{item.quantidade}× </span>
                    {item.nomeProduto}
                  </p>
                  {item.adicionais.length > 0 && <p className="text-sm text-slate-600">+ {item.adicionais.map((a) => a.nome).join(', ')}</p>}
                  {item.observacao && <p className="text-sm text-slate-600 italic">Obs.: {item.observacao}</p>}
                  <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${CORES[item.status]}`}>
                    <span className="size-1.5 rounded-full bg-current" aria-hidden />
                    {NOMES_STATUS_ITEM[item.status]}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="font-semibold tabular-nums">{formatarReais(item.totalCentavos)}</span>
                  {item.status === 'pronto' && (
                    <button
                      onClick={() => entregar(item.id)}
                      className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
                    >
                      <Check className="size-4" aria-hidden /> Entregue
                    </button>
                  )}
                  {item.status === 'pendente' && (
                    <button
                      onClick={() => acao(`/comandas/${id}/itens/${item.id}`, { method: 'DELETE' })}
                      className="rounded-lg px-2 py-1 text-sm text-red-700 hover:bg-red-50"
                    >
                      Tirar
                    </button>
                  )}
                  {emUso && !['pendente', 'cancelado'].includes(item.status) && (item.status === 'novo' || supervisor) && (
                    <button
                      onClick={() => {
                        setMotivo('');
                        setCancelando({ id: item.id, nome: item.nomeProduto });
                      }}
                      className="rounded-lg px-2 py-1 text-sm text-red-700 hover:bg-red-50"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-20 lg:self-start">
          {emUso && (
            <div className="grid grid-cols-2 gap-2 text-sm">
              <BotaoAcao icone={ArrowRightLeft} onClick={() => abrirPainel('transferir')}>
                Transferir mesa
              </BotaoAcao>
              <BotaoAcao icone={Merge} onClick={() => abrirPainel('juntar')}>
                Juntar comanda
              </BotaoAcao>
              {aberta && (
                <BotaoAcao icone={HandCoins} onClick={() => acao(`/comandas/${id}/pedir-conta`)}>
                  Pedir a conta
                </BotaoAcao>
              )}
              {comanda.status === 'conta_pedida' && supervisor && (
                <BotaoAcao icone={RotateCcw} onClick={() => acao(`/comandas/${id}/reabrir`)}>
                  Reabrir
                </BotaoAcao>
              )}
            </div>
          )}

          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 p-4 backdrop-blur lg:static lg:rounded-2xl lg:border-0 lg:bg-white lg:p-5 lg:shadow-sm lg:ring-1 lg:ring-slate-900/5">
            <div className="mx-auto flex max-w-2xl flex-col gap-2.5">
              <div className="flex items-end justify-between">
                <span className="text-sm text-slate-500">Total</span>
                <span className="text-2xl font-bold tracking-tight tabular-nums">{formatarReais(comanda.totalCentavos)}</span>
              </div>
              {emUso && operaCaixa && comanda.itensPendentes === 0 && comanda.totalCentavos > 0 && (
                <Link href={`/caixa/cobrar/${id}`} className="rounded-xl bg-emerald-600 py-3 text-center font-semibold text-white hover:bg-emerald-700">
                  Cobrar
                </Link>
              )}
              {aberta && (
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                  <Link
                    href={`/comandas/${id}/adicionar`}
                    className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-marca-600 py-3 text-center font-semibold text-marca-700 hover:bg-marca-50"
                  >
                    <Plus className="size-5" aria-hidden />
                    Adicionar item
                  </Link>
                  <button
                    onClick={() => acao(`/comandas/${id}/enviar`)}
                    disabled={comanda.itensPendentes === 0}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-marca-600 py-3 font-semibold text-white hover:bg-marca-700 disabled:opacity-40"
                  >
                    <Send className="size-4" aria-hidden />
                    Enviar ({comanda.itensPendentes})
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {painel === 'transferir' && (
        <Janela titulo="Transferir para a mesa" fechar={() => setPainel(null)}>
          <div className="grid grid-cols-4 gap-2">
            {mesas
              .filter((m) => m.id !== comanda.mesa?.id)
              .map((m) => (
                <button
                  key={m.id}
                  onClick={() => acao(`/comandas/${id}/transferir`, { method: 'POST', body: JSON.stringify({ mesaId: m.id }) })}
                  className={`rounded-xl border py-3 text-lg font-semibold hover:border-marca-400 hover:bg-marca-50 ${
                    m.comandas.length ? 'border-marca-200 bg-marca-50/50' : 'border-slate-200'
                  }`}
                >
                  {m.numero}
                </button>
              ))}
          </div>
        </Janela>
      )}

      {painel === 'juntar' && (
        <Janela titulo="Trazer os itens de qual comanda?" fechar={() => setPainel(null)}>
          {outras.length === 0 && <p className="text-sm text-slate-500">Não há outras comandas abertas.</p>}
          {outras.map((c) => (
            <button
              key={c.id}
              onClick={() => acao(`/comandas/${id}/juntar`, { method: 'POST', body: JSON.stringify({ comandaOrigemId: c.id }) })}
              className="flex justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
            >
              <span>
                {c.mesa ? `Mesa ${c.mesa.numero} · ` : ''}Comanda {c.numero}
              </span>
              <span className="font-semibold">{formatarReais(c.totalCentavos)}</span>
            </button>
          ))}
        </Janela>
      )}

      {cancelando && (
        <Janela titulo={`Cancelar "${cancelando.nome}"`} fechar={() => setCancelando(null)}>
          <form onSubmit={confirmarCancelamento} className="flex flex-col gap-3">
            <Campo rotulo="Motivo do cancelamento" autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: cliente desistiu" />
            <button className="rounded-xl bg-red-600 py-3 font-semibold text-white hover:bg-red-700">Cancelar item</button>
          </form>
        </Janela>
      )}
    </main>
  );
}

function BotaoAcao({ icone: Icone, onClick, children }: { icone: LucideIcon; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 font-medium text-slate-700 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50"
    >
      <Icone className="size-4 text-slate-400" aria-hidden />
      {children}
    </button>
  );
}
