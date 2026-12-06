'use client';

import {
  formatarQuantidade,
  NOMES_UNIDADES,
  normalizarQuantidade,
  UNIDADES_INSUMO,
  type CategoriaCardapio,
  type FichaTecnicaResposta,
  type InsumoResposta,
  type UnidadeInsumo,
} from '@erp/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Aviso, Botao, Cabecalho, Campo, Selecao } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Aba = 'insumos' | 'fichas';

export default function PaginaEstoque() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('estoque');
  const [aba, setAba] = useState<Aba>('insumos');
  const [insumos, setInsumos] = useState<InsumoResposta[] | null>(null);
  const [fichas, setFichas] = useState<FichaTecnicaResposta[]>([]);
  const [categorias, setCategorias] = useState<CategoriaCardapio[]>([]);
  const [novo, setNovo] = useState(false);
  const [nome, setNome] = useState('');
  const [unidade, setUnidade] = useState<UnidadeInsumo | ''>('');
  const [minimo, setMinimo] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    Promise.all([
      chamarApi<InsumoResposta[]>('/estoque/insumos'),
      chamarApi<FichaTecnicaResposta[]>('/estoque/fichas'),
      chamarApi<CategoriaCardapio[]>('/cardapio'),
    ])
      .then(([i, f, c]) => {
        setInsumos(i);
        setFichas(f);
        setCategorias(c);
      })
      .catch(() => setErro('Não foi possível carregar o estoque'));
  }, []);

  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);

  async function criar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    const estoqueMinimo = normalizarQuantidade(minimo || '0');
    if (!unidade) return setErro('Escolha a unidade');
    if (estoqueMinimo === null) return setErro('Estoque mínimo inválido (ex.: 2 ou 0,5)');
    try {
      await chamarApi('/estoque/insumos', { method: 'POST', body: JSON.stringify({ nome, unidade, estoqueMinimo }) });
      setNovo(false);
      setNome('');
      setUnidade('');
      setMinimo('');
      carregar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar');
    }
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!insumos) return <p className="p-6 text-slate-500">Carregando…</p>;

  const baixos = insumos.filter((i) => i.abaixoDoMinimo);
  const fichaPorProduto = new Map(fichas.map((f) => [f.produtoId, f]));

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-5">
      <Cabecalho titulo="Estoque" />
      <div role="tablist" aria-label="Estoque" className="flex rounded-lg border border-slate-300 bg-white p-1">
        {(['insumos', 'fichas'] as const).map((a) => (
          <button
            key={a}
            role="tab"
            aria-selected={aba === a}
            onClick={() => setAba(a)}
            className={`flex-1 rounded-md py-2 text-sm font-medium ${aba === a ? 'bg-marca-600 text-white' : ''}`}
          >
            {a === 'insumos' ? 'Insumos' : 'Fichas técnicas'}
          </button>
        ))}
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {aba === 'insumos' && (
        <>
          {baixos.length > 0 && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
              {baixos.length === 1 ? '1 insumo está' : `${baixos.length} insumos estão`} no mínimo ou abaixo:{' '}
              {baixos.map((i) => i.nome).join(', ')}
            </p>
          )}
          {!novo ? (
            <button onClick={() => setNovo(true)} className="self-start rounded-lg bg-marca-600 px-4 py-2 font-semibold text-white">
              Novo insumo
            </button>
          ) : (
            <form onSubmit={criar} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
              <h2 className="font-bold">Novo insumo</h2>
              <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Carne moída" />
              <div className="grid grid-cols-2 gap-3">
                <Selecao rotulo="Unidade" value={unidade} onChange={(e) => setUnidade(e.target.value as UnidadeInsumo)}>
                  <option value="">Escolha</option>
                  {UNIDADES_INSUMO.map((u) => (
                    <option key={u} value={u}>
                      {NOMES_UNIDADES[u]}
                    </option>
                  ))}
                </Selecao>
                <Campo rotulo="Estoque mínimo" inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} placeholder="0" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setNovo(false)} className="rounded-lg border border-slate-300 py-3">
                  Voltar
                </button>
                <Botao type="submit">Salvar</Botao>
              </div>
            </form>
          )}

          <ul aria-label="Insumos" className="flex flex-col gap-2">
            {insumos.length === 0 && <p className="text-slate-500">Nenhum insumo cadastrado.</p>}
            {insumos.map((i) => (
              <li key={i.id}>
                <Link
                  href={`/painel/estoque/${i.id}`}
                  className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5 ${i.abaixoDoMinimo ? 'ring-2 ring-red-300' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{i.nome}</span>
                    <span className="text-xs text-slate-500">
                      Mínimo {formatarQuantidade(i.estoqueMinimo, i.unidade)}
                      {i.usadoEm > 0 && ` · em ${i.usadoEm} ficha(s)`}
                    </span>
                  </span>
                  <span className={`shrink-0 text-right font-semibold ${i.abaixoDoMinimo ? 'text-red-700' : ''}`}>
                    {formatarQuantidade(i.saldo, i.unidade)}
                    {i.abaixoDoMinimo && <span className="block text-xs font-medium">repor</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {aba === 'fichas' && (
        <section aria-label="Fichas técnicas" className="flex flex-col gap-4">
          <p className="text-sm text-slate-600">
            A ficha diz quanto de cada insumo vai em uma unidade do produto. Cada venda tira isso do estoque sozinha.
          </p>
          {categorias.map((c) => (
            <div key={c.id} className="flex flex-col gap-2">
              <h2 className="font-semibold">{c.nome}</h2>
              {c.produtos.map((p) => {
                const ficha = fichaPorProduto.get(p.id);
                return (
                  <Link
                    key={p.id}
                    href={`/painel/estoque/ficha/${p.id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{p.nome}</span>
                      <span className="text-xs text-slate-500">
                        {ficha
                          ? ficha.itens.map((i) => `${formatarQuantidade(i.quantidade, i.unidade)} ${i.nome}`).join(' · ')
                          : 'Sem ficha técnica'}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm text-slate-500">{ficha ? 'Editar' : 'Montar'}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
