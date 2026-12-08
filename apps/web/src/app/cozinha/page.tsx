'use client';

import type { ItemFila, PedidoFila } from '@erp/shared';
import { Hash } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useAvisoFila } from '@/lib/usar-aviso-fila';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Setor = 'todos' | 'cozinha' | 'bar';
type Etapa = ItemFila['status'];

const SETORES: { valor: Setor; nome: string }[] = [
  { valor: 'todos', nome: 'Tudo' },
  { valor: 'cozinha', nome: 'Cozinha' },
  { valor: 'bar', nome: 'Bar' },
];

const COLUNAS: { etapa: Etapa; titulo: string; botao: string; proximo: 'em_preparo' | 'pronto' | 'entregue'; cor: string }[] = [
  { etapa: 'novo', titulo: 'Novos', botao: 'Começar preparo', proximo: 'em_preparo', cor: 'border-sky-400' },
  { etapa: 'em_preparo', titulo: 'Em preparo', botao: 'Marcar pronto', proximo: 'pronto', cor: 'border-amber-400' },
  { etapa: 'pronto', titulo: 'Prontos', botao: 'Entregue', proximo: 'entregue', cor: 'border-green-500' },
];

/** Pedido atrasado fica vermelho depois deste tempo. */
const ATRASO_MIN = 15;
const CHAVE_SETOR = 'erp.cozinha.setor';

function minutosDesde(iso: string, agora: number) {
  return Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 60000));
}

/** Bip curto quando chega pedido novo (o navegador só toca depois do primeiro toque na tela). */
function tocarAviso() {
  try {
    const audio = new AudioContext();
    const osc = audio.createOscillator();
    osc.frequency.value = 880;
    osc.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.25);
  } catch {
    // sem som disponível
  }
}

export default function PaginaCozinha() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('cozinha');
  const [setor, setSetor] = useState<Setor>('todos');
  const [fila, setFila] = useState<PedidoFila[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [enviando, setEnviando] = useState<string | null>(null);
  const novosAntes = useRef<Set<string> | null>(null);

  useEffect(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_SETOR) as Setor | null;
      if (salvo && SETORES.some((s) => s.valor === salvo)) setSetor(salvo);
    } catch {
      // sem armazenamento: fica em "Tudo"
    }
  }, []);

  function escolherSetor(valor: Setor) {
    setSetor(valor);
    novosAntes.current = null;
    try {
      localStorage.setItem(CHAVE_SETOR, valor);
    } catch {
      // ignora
    }
  }

  const carregar = useCallback(() => {
    chamarApi<PedidoFila[]>(`/cozinha/fila?setor=${setor}`)
      .then((pedidos) => {
        const novos = new Set(pedidos.flatMap((p) => p.itens.filter((i) => i.status === 'novo').map((i) => i.id)));
        if (novosAntes.current && [...novos].some((id) => !novosAntes.current!.has(id))) tocarAviso();
        novosAntes.current = novos;
        setFila(pedidos);
        setAgora(Date.now());
        setErro(null);
      })
      .catch(() => setErro('Não foi possível atualizar os pedidos. Tentando de novo…'));
  }, [setor]);

  // Tempo real: o servidor avisa quando algo muda e a tela busca de novo (e a cada 30 s, por garantia).
  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);
  const aoVivo = useAvisoFila(!!usuario, carregar);

  async function avancar(pedido: PedidoFila, coluna: (typeof COLUNAS)[number]) {
    const itemIds = pedido.itens.filter((i) => i.status === coluna.etapa).map((i) => i.id);
    setEnviando(`${pedido.chave}:${coluna.etapa}`);
    try {
      await chamarApi('/cozinha/status', { method: 'POST', body: JSON.stringify({ itemIds, status: coluna.proximo }) });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível mudar o pedido');
    } finally {
      setEnviando(null);
      carregar();
    }
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!fila) return <p className="p-6 text-slate-500">Carregando…</p>;

  return (
    <main className="flex min-h-screen flex-col gap-4 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Cabecalho titulo="Cozinha" />
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/cozinha/senhas"
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium shadow-sm ring-1 ring-slate-900/10 hover:bg-slate-50"
          >
            <Hash className="size-4 text-marca-600" aria-hidden /> Senhas
          </Link>
          <div role="tablist" aria-label="Setor" className="flex rounded-lg border border-slate-300 bg-white p-1">
            {SETORES.map((s) => (
              <button
                key={s.valor}
                role="tab"
                aria-selected={setor === s.valor}
                onClick={() => escolherSetor(s.valor)}
                className={`rounded-md px-4 py-2 text-sm font-medium ${setor === s.valor ? 'bg-marca-600 text-white' : ''}`}
              >
                {s.nome}
              </button>
            ))}
          </div>
          <span className={`text-sm ${aoVivo ? 'text-green-700' : 'text-amber-700'}`}>
            {aoVivo ? '● Ao vivo' : '○ Reconectando…'}
          </span>
        </div>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="grid flex-1 gap-4 md:grid-cols-3">
        {COLUNAS.map((coluna) => {
          const pedidos = fila.filter((p) => p.itens.some((i) => i.status === coluna.etapa));
          return (
            <section key={coluna.etapa} aria-label={coluna.titulo} className="flex min-w-0 flex-col gap-3 rounded-xl bg-slate-100 p-3">
              <h2 className="font-bold">
                {coluna.titulo} <span className="font-normal text-slate-500">({pedidos.length})</span>
              </h2>
              {pedidos.length === 0 && <p className="text-sm text-slate-500">Nada aqui.</p>}
              {pedidos.map((pedido) => {
                const itens = pedido.itens.filter((i) => i.status === coluna.etapa);
                const minutos = minutosDesde(pedido.enviadoEm, agora);
                const atrasado = coluna.etapa !== 'pronto' && minutos >= ATRASO_MIN;
                const titulo = pedido.mesaNumero
                  ? `Mesa ${pedido.mesaNumero}`
                  : pedido.senha
                    ? `Senha ${pedido.senha}${pedido.nomeCliente ? ` · ${pedido.nomeCliente}` : ''}`
                    : `Comanda ${pedido.comandaNumero}`;
                return (
                  <article
                    key={pedido.chave}
                    aria-label={`Pedido ${pedido.mesaNumero ? titulo : `Comanda ${pedido.comandaNumero}`}`}
                    className={`flex flex-col gap-2 rounded-xl border-l-4 bg-white p-3 shadow-sm ${coluna.cor}`}
                  >
                    <header className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-bold">{titulo}</span>
                      <span className={`text-sm font-semibold ${atrasado ? 'text-red-700' : 'text-slate-600'}`}>
                        {minutos} min
                      </span>
                    </header>
                    <p className="text-xs text-slate-500">
                      Comanda {pedido.comandaNumero} · {pedido.garcom}
                    </p>
                    <ul className="flex flex-col gap-1">
                      {itens.map((item) => (
                        <li key={item.id} className="text-base">
                          <span className="font-bold">{item.quantidade}×</span> {item.nomeProduto}
                          {setor === 'todos' && <span className="ml-1 text-xs text-slate-500">({item.setorPreparo})</span>}
                          {item.adicionais.length > 0 && <p className="pl-5 text-sm text-slate-700">+ {item.adicionais.join(', ')}</p>}
                          {item.observacao && <p className="pl-5 text-sm font-semibold text-red-700">⚠ {item.observacao}</p>}
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => avancar(pedido, coluna)}
                      disabled={enviando === `${pedido.chave}:${coluna.etapa}`}
                      className="rounded-lg bg-marca-600 py-3 font-semibold text-white disabled:opacity-60"
                    >
                      {coluna.botao}
                    </button>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </main>
  );
}
