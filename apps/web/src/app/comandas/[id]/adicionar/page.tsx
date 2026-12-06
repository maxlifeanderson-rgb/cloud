'use client';

import { formatarReais, type CategoriaCardapio, type ProdutoCardapio } from '@erp/shared';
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
    <main className="mx-auto flex max-w-2xl flex-col gap-3 px-4 py-5">
      <header className="flex items-center gap-3">
        <button onClick={() => router.push(`/comandas/${id}`)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          ← Comanda
        </button>
        <h1 className="text-xl font-bold">Adicionar item</h1>
      </header>
      <input
        aria-label="Buscar produto"
        placeholder="Buscar produto"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        className="rounded-xl border border-slate-300 bg-white px-3 py-3 shadow-sm"
      />
      {!termo && (
        <nav className="flex gap-2 overflow-x-auto pb-1">
          {categorias.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoriaAtual(c.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm ${c.id === categoriaAtual ? 'bg-marca-600 text-white' : 'bg-white shadow-sm ring-1 ring-slate-900/5'}`}
            >
              {c.nome}
            </button>
          ))}
        </nav>
      )}
      <ul className="flex flex-col gap-2">
        {produtos.map((p) => (
          <li key={p.id}>
            <button
              disabled={!p.disponivel}
              onClick={() => setProduto(p)}
              className="flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-900/5 disabled:opacity-50"
            >
              <span className="font-semibold">{p.nome}</span>
              <span>{p.disponivel ? formatarReais(p.precoCentavos) : 'Esgotado'}</span>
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

