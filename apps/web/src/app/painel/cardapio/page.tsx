'use client';

import { fiscalPendente, formatarReais, NOMES_SETORES, type CategoriaCardapio, type ProdutoCardapio } from '@erp/shared';
import { ChefHat, CircleAlert, Layers, Pencil, Plus, Search, Trash2, UtensilsCrossed, Wine } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Aviso, Janela } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

const TODAS = 'todas';

/** Chave liga/desliga para "disponível". */
function Chave({ ligada, aoMudar, rotulo }: { ligada: boolean; aoMudar: () => void; rotulo: string }) {
  return (
    <button
      role="switch"
      aria-checked={ligada}
      aria-label={rotulo}
      onClick={aoMudar}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${ligada ? 'bg-emerald-500' : 'bg-slate-300'}`}
    >
      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${ligada ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

function CartaoProduto({ produto, alternar }: { produto: ProdutoCardapio; alternar: () => void }) {
  const IconeSetor = produto.setorPreparo === 'bar' ? Wine : produto.setorPreparo === 'cozinha' ? ChefHat : UtensilsCrossed;
  return (
    <li
      aria-label={produto.nome}
      className={`group flex flex-col rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5 transition hover:shadow-md ${produto.disponivel ? '' : 'bg-slate-50'}`}
    >
      <Link href={`/painel/cardapio/produto/${produto.id}`} className="flex flex-1 gap-3 p-4">
        <span
          className={`grid size-14 shrink-0 place-items-center rounded-2xl text-lg font-bold ${
            produto.disponivel ? 'bg-gradient-to-br from-marca-100 to-marca-200 text-marca-700' : 'bg-slate-200 text-slate-500'
          }`}
          aria-hidden
        >
          {produto.nome.slice(0, 2).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={`font-semibold ${produto.disponivel ? '' : 'text-slate-500'}`}>{produto.nome}</span>
          {produto.descricao && <span className="line-clamp-2 text-sm text-slate-500">{produto.descricao}</span>}
          <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
              <IconeSetor className="size-3.5" aria-hidden /> {NOMES_SETORES[produto.setorPreparo]}
            </span>
            {produto.gruposAdicionais.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                <Layers className="size-3.5" aria-hidden />
                {produto.gruposAdicionais.length === 1 ? '1 grupo de adicionais' : `${produto.gruposAdicionais.length} grupos de adicionais`}
              </span>
            )}
            {fiscalPendente(produto) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                <CircleAlert className="size-3.5" aria-hidden /> Fiscal pendente
              </span>
            )}
          </span>
        </span>
      </Link>
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5">
        <span className="text-lg font-semibold tabular-nums">{formatarReais(produto.precoCentavos)}</span>
        <span className="flex items-center gap-2 text-sm">
          <span className={produto.disponivel ? 'text-emerald-700' : 'font-medium text-red-700'}>
            {produto.disponivel ? 'Disponível' : 'Esgotado'}
          </span>
          <Chave ligada={produto.disponivel} aoMudar={alternar} rotulo={`Disponível: ${produto.nome}`} />
        </span>
      </div>
    </li>
  );
}

export default function PaginaCardapio() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('cardapio');
  const [categorias, setCategorias] = useState<CategoriaCardapio[] | null>(null);
  const [selecionada, setSelecionada] = useState<string>(TODAS);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [janela, setJanela] = useState<{ tipo: 'nova' } | { tipo: 'editar' | 'apagar'; categoria: CategoriaCardapio } | null>(null);
  const [nomeCategoria, setNomeCategoria] = useState('');

  const carregar = useCallback(async () => {
    try {
      const c = await chamarApi<CategoriaCardapio[]>('/cardapio');
      setCategorias(c);
      return c;
    } catch {
      setErro('Não foi possível carregar o cardápio');
      return null;
    }
  }, []);

  useEffect(() => {
    if (usuario) void carregar();
  }, [usuario, carregar]);

  async function executar(acao: () => Promise<unknown>) {
    setErro(null);
    try {
      await acao();
      return await carregar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar');
      return null;
    }
  }

  async function salvarCategoria(evento: FormEvent) {
    evento.preventDefault();
    if (!janela || !nomeCategoria.trim()) return;
    const editando = janela.tipo === 'editar' ? janela.categoria : null;
    const nome = nomeCategoria.trim();
    setJanela(null);
    const lista = await executar(() =>
      editando
        ? chamarApi(`/cardapio/categorias/${editando.id}`, { method: 'PATCH', body: JSON.stringify({ nome }) })
        : chamarApi('/cardapio/categorias', { method: 'POST', body: JSON.stringify({ nome }) }),
    );
    const criada = lista?.find((c) => c.nome === nome);
    if (criada) setSelecionada(criada.id);
  }

  async function apagarCategoria(categoria: CategoriaCardapio) {
    setJanela(null);
    await executar(() => chamarApi(`/cardapio/categorias/${categoria.id}`, { method: 'DELETE' }));
    setSelecionada(TODAS);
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

  const todos = categorias.flatMap((c) => c.produtos);
  const esgotados = todos.filter((p) => !p.disponivel).length;
  const pendentes = todos.filter(fiscalPendente).length;
  const termo = busca.trim().toLowerCase();
  const visiveis = (selecionada === TODAS ? categorias : categorias.filter((c) => c.id === selecionada))
    .map((c) => ({ ...c, produtos: termo ? c.produtos.filter((p) => p.nome.toLowerCase().includes(termo)) : c.produtos }))
    .filter((c) => !termo || c.produtos.length > 0);
  const novoProduto = `/painel/cardapio/produto/novo${selecionada !== TODAS ? `?categoria=${selecionada}` : ''}`;

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Cardápio</h1>
          <p className="text-sm text-slate-500">
            {todos.length} produtos em {categorias.length} categorias
            {esgotados > 0 && <> · <span className="text-red-700">{esgotados} esgotados</span></>}
            {pendentes > 0 && <> · <span className="text-amber-700">{pendentes} com fiscal pendente</span></>}
          </p>
        </div>
        <Link
          href={novoProduto}
          className="flex items-center gap-2 rounded-xl bg-marca-600 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-marca-700"
        >
          <Plus className="size-5" aria-hidden /> Novo produto
        </Link>
      </header>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Categorias" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
          <p className="hidden px-3 pb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase lg:block">Categorias</p>
          {[{ id: TODAS, nome: 'Todas', produtos: todos } as Pick<CategoriaCardapio, 'id' | 'nome' | 'produtos'>, ...categorias].map((c) => {
            const ativa = selecionada === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setSelecionada(c.id)}
                aria-current={ativa ? 'true' : undefined}
                className={`flex shrink-0 items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
                  ativa ? 'bg-marca-600 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-900/5 hover:bg-slate-50 lg:bg-transparent lg:ring-0'
                }`}
              >
                <span className="truncate">{c.nome}</span>
                <span className={`rounded-full px-2 text-xs ${ativa ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{c.produtos.length}</span>
              </button>
            );
          })}
          <button
            onClick={() => {
              setNomeCategoria('');
              setJanela({ tipo: 'nova' });
            }}
            className="flex shrink-0 items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:border-marca-400 hover:text-marca-700 lg:mt-2"
          >
            <Plus className="size-4" aria-hidden /> Nova categoria
          </button>
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              aria-label="Buscar no cardápio"
              placeholder="Buscar produto"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-11 shadow-sm focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
            />
          </div>

          {categorias.length === 0 && (
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-6 py-12 text-center shadow-sm ring-1 ring-slate-900/5">
              <UtensilsCrossed className="size-10 text-marca-400" aria-hidden />
              <p className="font-semibold">Seu cardápio está vazio</p>
              <p className="text-sm text-slate-500">Comece criando uma categoria, como &quot;Pratos&quot; ou &quot;Bebidas&quot;.</p>
            </div>
          )}
          {termo && visiveis.length === 0 && <p className="text-center text-sm text-slate-500">Nenhum produto encontrado.</p>}

          {visiveis.map((categoria) => (
            <section key={categoria.id} aria-label={categoria.nome} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {categoria.nome} <span className="text-sm font-normal text-slate-500">({categoria.produtos.length})</span>
                </h2>
                <div className="flex items-center gap-1">
                  <Link
                    href={`/painel/cardapio/produto/novo?categoria=${categoria.id}`}
                    aria-label="Novo produto"
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-marca-700 hover:bg-marca-50"
                  >
                    <Plus className="size-4" aria-hidden /> Produto
                  </Link>
                  <button
                    onClick={() => {
                      setNomeCategoria(categoria.nome);
                      setJanela({ tipo: 'editar', categoria });
                    }}
                    aria-label={`Renomear ${categoria.nome}`}
                    className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                  >
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <button
                    onClick={() => setJanela({ tipo: 'apagar', categoria })}
                    aria-label={`Apagar ${categoria.nome}`}
                    className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
              {categoria.produtos.length === 0 ? (
                <Link
                  href={`/painel/cardapio/produto/novo?categoria=${categoria.id}`}
                  className="flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 hover:border-marca-300 hover:text-marca-700"
                >
                  <span>Sem produtos.</span>
                  <span className="font-medium">Toque para cadastrar o primeiro</span>
                </Link>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                  {categoria.produtos.map((produto) => (
                    <CartaoProduto key={produto.id} produto={produto} alternar={() => alternarEsgotado(produto)} />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>

      {janela && janela.tipo !== 'apagar' && (
        <Janela titulo={janela.tipo === 'nova' ? 'Nova categoria' : 'Renomear categoria'} fechar={() => setJanela(null)}>
          <form onSubmit={salvarCategoria} className="flex flex-col gap-3">
            <input
              autoFocus
              aria-label="Nome da categoria"
              placeholder="Ex.: Bebidas"
              value={nomeCategoria}
              onChange={(e) => setNomeCategoria(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-3 focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
            />
            <button className="rounded-xl bg-marca-600 py-3 font-semibold text-white hover:bg-marca-700">
              {janela.tipo === 'nova' ? 'Criar categoria' : 'Salvar'}
            </button>
          </form>
        </Janela>
      )}
      {janela?.tipo === 'apagar' && (
        <Janela titulo={`Apagar "${janela.categoria.nome}"?`} fechar={() => setJanela(null)}>
          <p className="text-sm text-slate-600">A categoria só pode ser apagada se estiver sem produtos.</p>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setJanela(null)} className="rounded-xl border border-slate-300 py-3 font-medium hover:bg-slate-50">
              Cancelar
            </button>
            <button
              onClick={() => apagarCategoria(janela.categoria)}
              className="rounded-xl bg-red-600 py-3 font-semibold text-white hover:bg-red-700"
            >
              Apagar
            </button>
          </div>
        </Janela>
      )}
    </main>
  );
}

