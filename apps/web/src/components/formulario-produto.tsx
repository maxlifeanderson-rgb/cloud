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
import { ChefHat, PackageCheck, Plus, Trash2, Wine, X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Aviso, Botao, Campo, Janela, Selecao } from '@/components/ui';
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
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);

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
    if (!existente) return;
    setConfirmarRemocao(false);
    try {
      await chamarApi(`/cardapio/produtos/${existente.id}`, { method: 'DELETE' });
      router.push('/painel/cardapio');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível remover');
    }
  }

  const precoPrevia = reaisParaCentavos(preco);
  const categoriaNome = categorias.find((c) => c.id === categoriaId)?.nome;

  return (
    <form onSubmit={salvar} className="flex flex-col gap-5 pb-24" noValidate>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Secao titulo="Informações" descricao="O que aparece para o garçom e no caixa.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Campo rotulo="Nome" placeholder="Ex.: Filé à parmegiana" value={nome} onChange={(e) => setNome(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Campo rotulo="Descrição" placeholder="Ingredientes, tamanho, para quantas pessoas…" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
              </div>
              <Campo rotulo="Preço (R$)" inputMode="decimal" placeholder="0,00" value={preco} onChange={(e) => setPreco(e.target.value)} />
              <Selecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </Selecao>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-sm font-medium text-slate-700">Onde é preparado</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {SETORES_PREPARO.map((s) => {
                  const Icone = s === 'cozinha' ? ChefHat : s === 'bar' ? Wine : PackageCheck;
                  return (
                    <label
                      key={s}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm font-medium transition has-[:checked]:border-marca-500 has-[:checked]:bg-marca-50 has-[:checked]:text-marca-800"
                    >
                      <input type="radio" name="setor" value={s} checked={setor === s} onChange={() => setSetor(s)} className="sr-only" />
                      <Icone className="size-5 text-slate-400" aria-hidden />
                      {NOMES_SETORES[s]}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </Secao>

          <Secao
            titulo="Adicionais"
            descricao='Opções que o cliente escolhe. Ex.: grupo "Ponto da carne" com mínimo 1 e máximo 1 obriga o garçom a escolher um.'
          >
            {grupos.length === 0 && <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">Nenhum grupo de adicionais.</p>}
            {grupos.map((grupo, i) => (
              <div key={grupo.id ?? `novo-${i}`} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_auto]">
                  <div className="col-span-2 sm:col-span-1">
                    <Campo rotulo="Nome do grupo" placeholder="Ex.: Molho" value={grupo.nome} onChange={(e) => alterarGrupo(i, { nome: e.target.value })} />
                  </div>
                  <Campo rotulo="Mínimo" inputMode="numeric" value={grupo.minimo} onChange={(e) => alterarGrupo(i, { minimo: e.target.value })} />
                  <Campo rotulo="Máximo" inputMode="numeric" value={grupo.maximo} onChange={(e) => alterarGrupo(i, { maximo: e.target.value })} />
                  <button
                    type="button"
                    onClick={() => setGrupos(grupos.filter((_, j) => j !== i))}
                    aria-label={`Tirar grupo ${grupo.nome || i + 1}`}
                    className="col-span-2 mb-1 flex items-center justify-center gap-1 rounded-xl px-3 py-2.5 text-sm text-red-700 hover:bg-red-50 sm:col-span-1"
                  >
                    <Trash2 className="size-4" aria-hidden /> <span className="sm:hidden">Tirar grupo</span>
                  </button>
                </div>
                <div className="flex flex-col gap-2 border-l-2 border-marca-200 pl-3">
                  {grupo.adicionais.map((adicional, k) => (
                    <div key={adicional.id ?? `novo-${k}`} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-end gap-2">
                      <Campo rotulo="Adicional" placeholder="Ex.: Cheddar" value={adicional.nome} onChange={(e) => alterarAdicional(i, k, { nome: e.target.value })} />
                      <Campo
                        rotulo="Preço (R$)"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={adicional.preco}
                        onChange={(e) => alterarAdicional(i, k, { preco: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => alterarGrupo(i, { adicionais: grupo.adicionais.filter((_, j) => j !== k) })}
                        className="mb-1 grid size-11 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"
                        aria-label={`Tirar ${adicional.nome || 'adicional'}`}
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => alterarGrupo(i, { adicionais: [...grupo.adicionais, { nome: '', preco: '' }] })}
                    className="flex items-center gap-1 self-start rounded-lg px-2 py-1.5 text-sm font-medium text-marca-700 hover:bg-marca-50"
                  >
                    <Plus className="size-4" aria-hidden /> Adicional
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setGrupos([...grupos, { nome: '', minimo: '0', maximo: '1', adicionais: [{ nome: '', preco: '' }] }])}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-3 text-sm font-medium text-slate-600 hover:border-marca-400 hover:text-marca-700"
            >
              <Plus className="size-4" aria-hidden /> Grupo de adicionais
            </button>
          </Secao>
        </div>

        <div className="flex flex-col gap-5 lg:sticky lg:top-20 lg:self-start">
          <Secao titulo="Prévia">
            <div className="flex gap-3">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-marca-100 to-marca-200 text-lg font-bold text-marca-700" aria-hidden>
                {(nome || '?').slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{nome || 'Nome do produto'}</p>
                <p className="text-xs text-slate-500">{categoriaNome}</p>
                <p className="mt-1 text-lg font-semibold">{precoPrevia === null ? '—' : formatarReais(precoPrevia)}</p>
              </div>
            </div>
          </Secao>
          <Secao titulo="Dados fiscais" descricao="Para a nota fiscal. Confirme os códigos com o seu contador.">
            <Campo rotulo="NCM (8 dígitos)" inputMode="numeric" placeholder="0000.00.00" value={ncm} onChange={(e) => setNcm(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="CFOP (4 dígitos)" inputMode="numeric" placeholder="5102" value={cfop} onChange={(e) => setCfop(e.target.value)} />
              <Campo rotulo="CEST (opcional)" inputMode="numeric" value={cest} onChange={(e) => setCest(e.target.value)} />
            </div>
          </Secao>
          {existente && (
            <button
              type="button"
              onClick={() => setConfirmarRemocao(true)}
              className="flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              <Trash2 className="size-4" aria-hidden /> Remover do cardápio
            </button>
          )}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <div className="min-w-0 flex-1">{erro && <Aviso tipo="erro">{erro}</Aviso>}</div>
          <button
            type="button"
            onClick={() => router.push('/painel/cardapio')}
            className="rounded-xl px-4 py-3 font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancelar
          </button>
          <Botao type="submit" disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar produto'}
          </Botao>
        </div>
      </div>

      {confirmarRemocao && existente && (
        <Janela titulo={`Remover "${existente.nome}"?`} fechar={() => setConfirmarRemocao(false)}>
          <p className="text-sm text-slate-600">Ele sai do cardápio. As vendas antigas continuam nos relatórios.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirmarRemocao(false)} className="rounded-xl border border-slate-300 py-3 font-medium hover:bg-slate-50">
              Cancelar
            </button>
            <button type="button" onClick={remover} className="rounded-xl bg-red-600 py-3 font-semibold text-white hover:bg-red-700">
              Remover
            </button>
          </div>
        </Janela>
      )}
    </form>
  );
}

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
      <div>
        <h2 className="font-semibold">{titulo}</h2>
        {descricao && <p className="text-sm text-slate-500">{descricao}</p>}
      </div>
      {children}
    </section>
  );
}
