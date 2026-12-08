'use client';

import { formatarReais, type CategoriaCardapio, type ComandaDetalhe, type ProdutoCardapio } from '@erp/shared';
import { ArrowLeft, Minus, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { EscolhaProduto, type ItemEscolhido } from '@/components/escolha-produto';
import { Aviso, Tecla } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useAtalhos } from '@/lib/usar-atalhos';
import { useUsuarioLogado } from '@/lib/usar-sessao';

interface Linha extends ItemEscolhido {
  chave: string;
  nome: string;
  unitarioCentavos: number;
  nomesAdicionais: string[];
}

/** "3*coca" ou "3 x coca": quantidade antes do nome. */
function lerBusca(texto: string) {
  const m = /^\s*(\d{1,2})\s*[*xX]\s*(.*)$/.exec(texto);
  return m ? { quantidade: Math.max(1, Number(m[1])), termo: m[2]!.trim().toLowerCase() } : { quantidade: 1, termo: texto.trim().toLowerCase() };
}

/** Venda de balcão feita só com o teclado: busca, Enter adiciona, F4 cobra. */
export default function VendaBalcao() {
  const router = useRouter();
  const { usuario } = useUsuarioLogado('caixa');
  const [categorias, setCategorias] = useState<CategoriaCardapio[] | null>(null);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [marcado, setMarcado] = useState(0);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [cliente, setCliente] = useState('');
  const [paraViagem, setParaViagem] = useState(false);
  const [escolhendo, setEscolhendo] = useState<{ produto: ProdutoCardapio; quantidade: number } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!usuario) return;
    chamarApi<CategoriaCardapio[]>('/cardapio')
      .then(setCategorias)
      .catch(() => setErro('Não foi possível carregar o cardápio'));
  }, [usuario]);

  const { quantidade, termo } = lerBusca(busca);
  const todos = (categorias ?? []).flatMap((c) => c.produtos).filter((p) => p.disponivel);
  const produtos = termo
    ? todos.filter((p) => p.nome.toLowerCase().includes(termo))
    : categoria
      ? todos.filter((p) => p.categoriaId === categoria)
      : todos;
  useEffect(() => setMarcado(0), [busca, categoria]);

  const total = linhas.reduce((s, l) => s + l.unitarioCentavos * l.quantidade, 0);
  const itens = linhas.reduce((s, l) => s + l.quantidade, 0);

  function focar() {
    setTimeout(() => campo.current?.focus(), 0);
  }

  function incluir(item: ItemEscolhido, unitario: number, nomesAdicionais: string[], nome: string) {
    setLinhas((atual) => {
      const simples = item.adicionais.length === 0 && !item.observacao;
      const igual = simples ? atual.find((l) => l.produtoId === item.produtoId && l.adicionais.length === 0 && !l.observacao) : undefined;
      if (igual) return atual.map((l) => (l === igual ? { ...l, quantidade: Math.min(99, l.quantidade + item.quantidade) } : l));
      return [...atual, { ...item, chave: crypto.randomUUID(), nome, unitarioCentavos: unitario, nomesAdicionais }];
    });
  }

  function escolher(p: ProdutoCardapio | undefined) {
    if (!p) return;
    if (p.gruposAdicionais.length > 0) {
      setEscolhendo({ produto: p, quantidade });
    } else {
      incluir({ produtoId: p.id, quantidade, observacao: '', adicionais: [] }, p.precoCentavos, [], p.nome);
    }
    setBusca('');
    focar();
  }

  function mudarQuantidade(chave: string, delta: number) {
    setLinhas((atual) =>
      atual.flatMap((l) => (l.chave !== chave ? [l] : l.quantidade + delta <= 0 ? [] : [{ ...l, quantidade: Math.min(99, l.quantidade + delta) }])),
    );
  }

  async function cobrar() {
    if (linhas.length === 0 || salvando) return;
    setErro(null);
    setSalvando(true);
    try {
      const comanda = await chamarApi<ComandaDetalhe>('/comandas', {
        method: 'POST',
        body: JSON.stringify({ mesaId: null, nomeCliente: cliente, paraViagem }),
      });
      for (const l of linhas) {
        await chamarApi(`/comandas/${comanda.id}/itens`, {
          method: 'POST',
          body: JSON.stringify({ produtoId: l.produtoId, quantidade: l.quantidade, observacao: l.observacao, adicionais: l.adicionais }),
        });
      }
      await chamarApi(`/comandas/${comanda.id}/enviar`, { method: 'POST' });
      router.push(`/caixa/cobrar/${comanda.id}`);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível registrar a venda');
      setSalvando(false);
    }
  }

  useAtalhos(
    {
      F4: () => void cobrar(),
      Escape: () => (busca ? setBusca('') : router.push('/caixa')),
      F3: () => campo.current?.focus(),
    },
    !escolhendo,
  );

  if (!categorias) return <p className="p-6 text-slate-500">{erro ?? 'Carregando…'}</p>;

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 lg:px-8">
      <header className="flex items-center gap-3">
        <Link
          href="/caixa"
          aria-label="Voltar"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Venda no balcão</h1>
      </header>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <section aria-label="Produtos" className="flex min-w-0 flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              ref={campo}
              autoFocus
              aria-label="Buscar produto"
              placeholder="Buscar produto (ex.: 2*suco) e Enter"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setMarcado((m) => Math.min(produtos.length - 1, m + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setMarcado((m) => Math.max(0, m - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  escolher(produtos[marcado]);
                } else if (e.key === 'Backspace' && busca === '' && linhas.length > 0) {
                  mudarQuantidade(linhas.at(-1)!.chave, -linhas.at(-1)!.quantidade);
                }
              }}
              className="w-full rounded-2xl border border-slate-300 bg-white py-4 pr-4 pl-12 text-lg shadow-sm focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
            />
          </div>
          {!termo && (
            <nav aria-label="Categorias" className="flex gap-2 overflow-x-auto pb-1">
              {[{ id: null, nome: 'Tudo' }, ...categorias].map((c) => (
                <button
                  key={c.id ?? 'tudo'}
                  onClick={() => {
                    setCategoria(c.id);
                    focar();
                  }}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
                    categoria === c.id ? 'bg-marca-600 text-white' : 'bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50'
                  }`}
                >
                  {c.nome}
                </button>
              ))}
            </nav>
          )}
          {produtos.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Nenhum produto encontrado.</p>}
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {produtos.map((p, i) => (
              <li key={p.id}>
                <button
                  onClick={() => escolher(p)}
                  onMouseEnter={() => setMarcado(i)}
                  className={`flex h-full w-full flex-col items-start gap-2 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 transition ${
                    i === marcado ? 'ring-2 ring-marca-500' : 'ring-slate-900/5 hover:ring-slate-900/15'
                  }`}
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-marca-50 text-sm font-bold text-marca-700" aria-hidden>
                    {p.nome.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="line-clamp-2 text-sm font-semibold">{p.nome}</span>
                  <span className="mt-auto text-sm text-slate-600 tabular-nums">{formatarReais(p.precoCentavos)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <aside aria-label="Pedido" className="flex flex-col gap-3 self-start rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 lg:sticky lg:top-20">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShoppingCart className="size-5 text-marca-600" aria-hidden /> Pedido
            <span className="font-normal text-slate-500">({itens})</span>
          </h2>
          {linhas.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Busque um produto e tecle <Tecla>Enter</Tecla>
            </p>
          ) : (
            <ul className="flex max-h-[45vh] flex-col divide-y divide-slate-100 overflow-y-auto">
              {linhas.map((l) => (
                <li key={l.chave} className="flex items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.nome}</p>
                    {(l.nomesAdicionais.length > 0 || l.observacao) && (
                      <p className="truncate text-xs text-slate-500">{[...l.nomesAdicionais, l.observacao].filter(Boolean).join(' · ')}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => mudarQuantidade(l.chave, -1)} aria-label={`Menos ${l.nome}`} className="grid size-7 place-items-center rounded-lg hover:bg-slate-100">
                      {l.quantidade === 1 ? <Trash2 className="size-4 text-red-600" aria-hidden /> : <Minus className="size-4" aria-hidden />}
                    </button>
                    <span className="w-6 text-center text-sm font-semibold tabular-nums">{l.quantidade}</span>
                    <button onClick={() => mudarQuantidade(l.chave, 1)} aria-label={`Mais ${l.nome}`} className="grid size-7 place-items-center rounded-lg hover:bg-slate-100">
                      <Plus className="size-4" aria-hidden />
                    </button>
                  </div>
                  <span className="w-20 text-right text-sm font-semibold tabular-nums">{formatarReais(l.unitarioCentavos * l.quantidade)}</span>
                </li>
              ))}
            </ul>
          )}
          <input
            aria-label="Nome do cliente"
            placeholder="Nome do cliente (opcional)"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
          />
          <div role="radiogroup" aria-label="Onde vai comer" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-medium">
            {[
              { valor: false, nome: 'Comer no local' },
              { valor: true, nome: 'Para viagem' },
            ].map((o) => (
              <button
                key={o.nome}
                role="radio"
                aria-checked={paraViagem === o.valor}
                onClick={() => {
                  setParaViagem(o.valor);
                  focar();
                }}
                className={`rounded-lg py-2 transition ${paraViagem === o.valor ? 'bg-white text-marca-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {o.nome}
              </button>
            ))}
          </div>
          <div className="flex items-end justify-between border-t border-slate-100 pt-3">
            <span className="text-sm text-slate-500">Total</span>
            <span className="text-3xl font-bold tracking-tight tabular-nums">{formatarReais(total)}</span>
          </div>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <button
            onClick={cobrar}
            disabled={linhas.length === 0 || salvando}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-4 text-lg font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-40"
          >
            {salvando ? 'Registrando…' : 'Cobrar'} <Tecla clara>F4</Tecla>
          </button>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
            <span><Tecla>↑</Tecla> <Tecla>↓</Tecla> escolher</span>
            <span><Tecla>Enter</Tecla> adicionar</span>
            <span><Tecla>⌫</Tecla> tirar último</span>
            <span><Tecla>Esc</Tecla> voltar</span>
          </p>
        </aside>
      </div>

      {escolhendo && (
        <EscolhaProduto
          produto={escolhendo.produto}
          quantidadeInicial={escolhendo.quantidade}
          fechar={() => {
            setEscolhendo(null);
            focar();
          }}
          confirmar={(item, unitario, nomes) => {
            incluir(item, unitario, nomes, escolhendo.produto.nome);
            setEscolhendo(null);
            focar();
          }}
        />
      )}
    </main>
  );
}
