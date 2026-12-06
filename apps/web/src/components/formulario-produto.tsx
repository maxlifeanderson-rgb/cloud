'use client';

import {
  formatarReais,
  NOMES_SETORES,
  reaisParaCentavos,
  SETORES_PREPARO,
  type CategoriaCardapio,
  type ProdutoCardapio,
} from '@erp/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Aviso, Botao, Campo, Selecao } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';

interface AdicionalForm {
  id?: string;
  nome: string;
  preco: string;
}
interface GrupoForm {
  id?: string;
  nome: string;
  minimo: string;
  maximo: string;
  adicionais: AdicionalForm[];
}

const precoParaTexto = (centavos: number) => formatarReais(centavos).replace('R$ ', '');

export function FormularioProduto({
  categorias,
  existente,
  categoriaInicial,
}: {
  categorias: CategoriaCardapio[];
  existente?: ProdutoCardapio;
  categoriaInicial?: string;
}) {
  const router = useRouter();
  const [categoriaId, setCategoriaId] = useState(existente?.categoriaId ?? categoriaInicial ?? categorias[0]?.id ?? '');
  const [nome, setNome] = useState(existente?.nome ?? '');
  const [descricao, setDescricao] = useState(existente?.descricao ?? '');
  const [preco, setPreco] = useState(existente ? precoParaTexto(existente.precoCentavos) : '');
  const [setor, setSetor] = useState<string>(existente?.setorPreparo ?? 'cozinha');
  const [ncm, setNcm] = useState(existente?.ncm ?? '');
  const [cfop, setCfop] = useState(existente?.cfop ?? '');
  const [cest, setCest] = useState(existente?.cest ?? '');
  const [grupos, setGrupos] = useState<GrupoForm[]>(
    existente?.gruposAdicionais.map((g) => ({
      id: g.id,
      nome: g.nome,
      minimo: String(g.minimo),
      maximo: String(g.maximo),
      adicionais: g.adicionais.map((a) => ({ id: a.id, nome: a.nome, preco: precoParaTexto(a.precoCentavos) })),
    })) ?? [],
  );
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const alterarGrupo = (i: number, mudanca: Partial<GrupoForm>) =>
    setGrupos(grupos.map((g, j) => (j === i ? { ...g, ...mudanca } : g)));
  const alterarAdicional = (i: number, k: number, mudanca: Partial<AdicionalForm>) =>
    alterarGrupo(i, { adicionais: grupos[i]!.adicionais.map((a, j) => (j === k ? { ...a, ...mudanca } : a)) });

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    const precoCentavos = reaisParaCentavos(preco);
    if (precoCentavos === null) {
      setErro('Preço inválido. Use o formato 12,50');
      return;
    }
    const gruposAdicionais = [];
    for (const g of grupos) {
      const adicionais = [];
      for (const a of g.adicionais) {
        const centavos = reaisParaCentavos(a.preco || '0');
        if (centavos === null) {
          setErro(`Preço inválido no adicional "${a.nome}"`);
          return;
        }
        adicionais.push({ id: a.id, nome: a.nome, precoCentavos: centavos });
      }
      gruposAdicionais.push({ id: g.id, nome: g.nome, minimo: Number(g.minimo), maximo: Number(g.maximo), adicionais });
    }
    const corpo = { categoriaId, nome, descricao, precoCentavos, setorPreparo: setor, ncm, cfop, cest, gruposAdicionais };
    setSalvando(true);
    try {
      await chamarApi(existente ? `/cardapio/produtos/${existente.id}` : '/cardapio/produtos', {
        method: existente ? 'PUT' : 'POST',
        body: JSON.stringify({ ...corpo, disponivel: existente?.disponivel ?? true }),
      });
      router.push('/painel/cardapio');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar');
      setSalvando(false);
    }
  }

  async function remover() {
    if (!existente || !window.confirm(`Remover "${existente.nome}" do cardápio?`)) return;
    try {
      await chamarApi(`/cardapio/produtos/${existente.id}`, { method: 'DELETE' });
      router.push('/painel/cardapio');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível remover');
    }
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5 sm:grid-cols-2">
        <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
        <Campo rotulo="Preço (R$)" inputMode="decimal" placeholder="0,00" value={preco} onChange={(e) => setPreco(e.target.value)} />
        <Selecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Selecao>
        <Selecao rotulo="Preparo" value={setor} onChange={(e) => setSetor(e.target.value)}>
          {SETORES_PREPARO.map((s) => (
            <option key={s} value={s}>
              {NOMES_SETORES[s]}
            </option>
          ))}
        </Selecao>
        <div className="sm:col-span-2">
          <Campo rotulo="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>
      </div>

      <fieldset className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5 sm:grid-cols-3">
        <legend className="px-1 text-sm font-semibold">Dados fiscais (para a nota fiscal)</legend>
        <Campo rotulo="NCM (8 dígitos)" inputMode="numeric" value={ncm} onChange={(e) => setNcm(e.target.value)} />
        <Campo rotulo="CFOP (4 dígitos)" inputMode="numeric" value={cfop} onChange={(e) => setCfop(e.target.value)} />
        <Campo rotulo="CEST (opcional)" inputMode="numeric" value={cest} onChange={(e) => setCest(e.target.value)} />
        <p className="text-xs text-slate-500 sm:col-span-3">Confirme estes códigos com o seu contador.</p>
      </fieldset>

      <section className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
        <h2 className="font-semibold">Adicionais</h2>
        {grupos.map((grupo, i) => (
          <div key={grupo.id ?? `novo-${i}`} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_5rem]">
              <div className="col-span-2 sm:col-span-1">
                <Campo rotulo="Nome do grupo" value={grupo.nome} onChange={(e) => alterarGrupo(i, { nome: e.target.value })} />
              </div>
              <Campo rotulo="Mínimo" inputMode="numeric" value={grupo.minimo} onChange={(e) => alterarGrupo(i, { minimo: e.target.value })} />
              <Campo rotulo="Máximo" inputMode="numeric" value={grupo.maximo} onChange={(e) => alterarGrupo(i, { maximo: e.target.value })} />
            </div>
            {grupo.adicionais.map((adicional, k) => (
              <div key={adicional.id ?? `novo-${k}`} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-2">
                <Campo rotulo="Adicional" value={adicional.nome} onChange={(e) => alterarAdicional(i, k, { nome: e.target.value })} />
                <Campo rotulo="Preço (R$)" inputMode="decimal" placeholder="0,00" value={adicional.preco} onChange={(e) => alterarAdicional(i, k, { preco: e.target.value })} />
                <button
                  type="button"
                  onClick={() => alterarGrupo(i, { adicionais: grupo.adicionais.filter((_, j) => j !== k) })}
                  className="mb-1 rounded border border-slate-300 px-2 py-2 text-sm"
                  aria-label={`Tirar ${adicional.nome || 'adicional'}`}
                >
                  Tirar
                </button>
              </div>
            ))}
            <div className="flex gap-2 text-sm">
              <button
                type="button"
                onClick={() => alterarGrupo(i, { adicionais: [...grupo.adicionais, { nome: '', preco: '' }] })}
                className="rounded border border-slate-300 px-2 py-1"
              >
                + Adicional
              </button>
              <button
                type="button"
                onClick={() => setGrupos(grupos.filter((_, j) => j !== i))}
                className="rounded border border-slate-300 px-2 py-1"
              >
                Tirar grupo
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setGrupos([...grupos, { nome: '', minimo: '0', maximo: '1', adicionais: [{ nome: '', preco: '' }] }])}
          className="self-start rounded border border-slate-300 px-3 py-2 text-sm"
        >
          + Grupo de adicionais
        </button>
        <p className="text-xs text-slate-500">
          Exemplo: grupo &quot;Ponto da carne&quot; com mínimo 1 e máximo 1 obriga o garçom a escolher um.
        </p>
      </section>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Botao type="submit" disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar produto'}
      </Botao>
      {existente && (
        <button type="button" onClick={remover} className="text-sm text-red-700 underline">
          Remover do cardápio
        </button>
      )}
    </form>
  );
}
