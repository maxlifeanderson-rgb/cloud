'use client';

import { fiscalPendente, formatarReais, type CategoriaCardapio, type ProdutoCardapio } from '@erp/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function PaginaCardapio() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('cardapio');
  const [categorias, setCategorias] = useState<CategoriaCardapio[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [novaCategoria, setNovaCategoria] = useState('');

  const carregar = useCallback(() => {
    chamarApi<CategoriaCardapio[]>('/cardapio')
      .then(setCategorias)
      .catch(() => setErro('Não foi possível carregar o cardápio'));
  }, []);

  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);

  async function executar(acao: () => Promise<unknown>) {
    setErro(null);
    try {
      await acao();
      carregar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar');
    }
  }

  function criarCategoria(evento: FormEvent) {
    evento.preventDefault();
    if (!novaCategoria.trim()) return;
    void executar(async () => {
      await chamarApi('/cardapio/categorias', { method: 'POST', body: JSON.stringify({ nome: novaCategoria }) });
      setNovaCategoria('');
    });
  }

  function renomear(categoria: CategoriaCardapio) {
    const nome = window.prompt('Novo nome da categoria', categoria.nome);
    if (!nome?.trim()) return;
    void executar(() =>
      chamarApi(`/cardapio/categorias/${categoria.id}`, { method: 'PATCH', body: JSON.stringify({ nome }) }),
    );
  }

  function apagar(categoria: CategoriaCardapio) {
    if (!window.confirm(`Apagar a categoria "${categoria.nome}"?`)) return;
    void executar(() => chamarApi(`/cardapio/categorias/${categoria.id}`, { method: 'DELETE' }));
  }

  function alternarEsgotado(produto: ProdutoCardapio) {
    void executar(() =>
      chamarApi(`/cardapio/produtos/${produto.id}/disponibilidade`, {
        method: 'PATCH',
        body: JSON.stringify({ disponivel: !produto.disponivel }),
      }),
    );
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!categorias) return <p className="p-6 text-slate-500">Carregando…</p>;

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
      <Cabecalho titulo="Cardápio" />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <form onSubmit={criarCategoria} className="flex gap-2">
        <input
          aria-label="Nome da nova categoria"
          placeholder="Nova categoria (ex.: Bebidas)"
          value={novaCategoria}
          onChange={(e) => setNovaCategoria(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
        />
        <button className="rounded-lg bg-marca-600 px-4 py-2 font-semibold text-white">Criar categoria</button>
      </form>

      {categorias.length === 0 && <p className="text-slate-500">Nenhuma categoria ainda. Crie a primeira acima.</p>}

      {categorias.map((categoria) => (
        <section key={categoria.id} aria-label={categoria.nome} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{categoria.nome}</h2>
            <div className="flex gap-2 text-sm">
              <button onClick={() => renomear(categoria)} className="rounded border border-slate-300 px-2 py-1">
                Renomear
              </button>
              <button onClick={() => apagar(categoria)} className="rounded border border-slate-300 px-2 py-1">
                Apagar
              </button>
              <Link
                href={`/painel/cardapio/produto/novo?categoria=${categoria.id}`}
                className="rounded bg-marca-600 px-2 py-1 font-semibold text-white"
              >
                Novo produto
              </Link>
            </div>
          </div>
          {categoria.produtos.length === 0 && <p className="text-sm text-slate-500">Sem produtos.</p>}
          <ul className="flex flex-col gap-2">
            {categoria.produtos.map((produto) => (
              <li
                key={produto.id}
                className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5 ${produto.disponivel ? '' : 'opacity-70'}`}
              >
                <Link href={`/painel/cardapio/produto/${produto.id}`} className="flex-1">
                  <p className="font-semibold">
                    {produto.nome}
                    {!produto.disponivel && (
                      <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs text-red-800">Esgotado</span>
                    )}
                    {fiscalPendente(produto) && (
                      <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Fiscal pendente</span>
                    )}
                  </p>
                  <p className="text-sm text-slate-600">
                    {formatarReais(produto.precoCentavos)}
                    {produto.gruposAdicionais.length > 0 &&
                      ` · ${produto.gruposAdicionais.length} grupo(s) de adicionais`}
                  </p>
                </Link>
                <button
                  onClick={() => alternarEsgotado(produto)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {produto.disponivel ? 'Marcar esgotado' : 'Voltou'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
