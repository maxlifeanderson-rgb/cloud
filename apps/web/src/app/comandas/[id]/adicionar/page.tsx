'use client';

import { formatarReais, type CategoriaCardapio, type ProdutoCardapio } from '@erp/shared';
import { ArrowLeft, Search } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EscolhaProduto } from '@/components/escolha-produto';
import { chamarApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function AdicionarItem() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { usuario } = useUsuarioLogado('comandas');
  const [categorias, setCategorias] = useState<CategoriaCardapio[] | null>(null);
  const [categoriaAtual, setCategoriaAtual] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [produto, setProduto] = useState<ProdutoCardapio | null>(null);

  useEffect(() => {
    if (!usuario) return;
    void chamarApi<CategoriaCardapio[]>('/cardapio').then((c) => {
      setCategorias(c);
      setCategoriaAtual(c[0]?.id ?? null);
    });
  }, [usuario]);

  if (!categorias) return <p className="p-6 text-slate-500">Carregando…</p>;

  const termo = busca.trim().toLowerCase();
  const produtos = termo
    ? categorias.flatMap((c) => c.produtos).filter((p) => p.nome.toLowerCase().includes(termo))
    : (categorias.find((c) => c.id === categoriaAtual)?.produtos ?? []);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 lg:px-8">
      <header className="flex items-center gap-3">
        <button
          onClick={() => router.push(`/comandas/${id}`)}
          aria-label="Voltar à comanda"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <h1 className="text-2xl font-bold tracking-tight">Adicionar item</h1>
      </header>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          aria-label="Buscar produto"
          placeholder="Buscar produto"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full rounded-2xl border border-slate-300 bg-white py-3.5 pr-4 pl-12 text-base shadow-sm focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
        />
      </div>
      {!termo && (
        <nav aria-label="Categorias" className="flex gap-2 overflow-x-auto pb-1">
          {categorias.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoriaAtual(c.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
                c.id === categoriaAtual ? 'bg-marca-600 text-white' : 'bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50'
              }`}
            >
              {c.nome}
            </button>
          ))}
        </nav>
      )}
      {produtos.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Nenhum produto encontrado.</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {produtos.map((p) => (
          <li key={p.id}>
            <button
              disabled={!p.disponivel}
              onClick={() => setProduto(p)}
              className="flex h-full w-full flex-col items-start gap-2 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-900/5 transition hover:shadow-md hover:ring-marca-300 disabled:opacity-50 disabled:hover:shadow-sm"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-marca-100 to-marca-200 text-sm font-bold text-marca-700" aria-hidden>
                {p.nome.slice(0, 2).toUpperCase()}
              </span>
              <span className="line-clamp-2 font-semibold">{p.nome}</span>
              {p.descricao && <span className="line-clamp-2 text-xs text-slate-500">{p.descricao}</span>}
              <span className={`mt-auto text-sm font-medium ${p.disponivel ? 'text-slate-700' : 'text-red-700'}`}>
                {p.disponivel ? formatarReais(p.precoCentavos) : 'Esgotado'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {produto && (
        <EscolhaProduto
          produto={produto}
          fechar={() => setProduto(null)}
          confirmar={async (corpo) => {
            await chamarApi(`/comandas/${id}/itens`, { method: 'POST', body: JSON.stringify(corpo) });
            router.push(`/comandas/${id}`);
          }}
        />
      )}
    </main>
  );
}

