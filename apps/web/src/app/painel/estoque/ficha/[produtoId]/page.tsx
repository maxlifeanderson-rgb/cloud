'use client';

import { formatarQuantidade, normalizarQuantidade, type FichaTecnicaResposta, type InsumoResposta } from '@erp/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Aviso, Botao, Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

interface Linha {
  insumoId: string;
  quantidade: string;
}

export default function PaginaFichaTecnica() {
  const { produtoId } = useParams<{ produtoId: string }>();
  const router = useRouter();
  const { usuario, erro: erroSessao } = useUsuarioLogado('estoque');
  const [produto, setProduto] = useState<string | null>(null);
  const [insumos, setInsumos] = useState<InsumoResposta[]>([]);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!usuario) return;
    Promise.all([chamarApi<FichaTecnicaResposta>(`/estoque/fichas/${produtoId}`), chamarApi<InsumoResposta[]>('/estoque/insumos')])
      .then(([ficha, lista]) => {
        setProduto(ficha.produto);
        setInsumos(lista);
        setLinhas(ficha.itens.map((i) => ({ insumoId: i.insumoId, quantidade: i.quantidade.replace('.', ',') })));
      })
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar'));
  }, [usuario, produtoId]);

  const mudar = (i: number, campo: keyof Linha, valor: string) =>
    setLinhas(linhas.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));

  async function salvar() {
    setErro(null);
    const itens = [];
    for (const l of linhas) {
      if (!l.insumoId) return setErro('Escolha o insumo em todas as linhas');
      const quantidade = normalizarQuantidade(l.quantidade);
      if (!quantidade || Number(quantidade) <= 0) return setErro('Quantidade inválida (ex.: 0,150)');
      itens.push({ insumoId: l.insumoId, quantidade });
    }
    setSalvando(true);
    try {
      await chamarApi(`/estoque/fichas/${produtoId}`, { method: 'PUT', body: JSON.stringify({ itens }) });
      router.push('/painel/estoque');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar');
      setSalvando(false);
    }
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!produto) return <p className="p-6 text-slate-500">{erro ?? 'Carregando…'}</p>;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-5">
      <Cabecalho titulo={`Ficha: ${produto}`} voltarPara="/painel/estoque" />
      <p className="text-sm text-slate-600">Quanto de cada insumo vai em 1 unidade de {produto}.</p>
      {insumos.length === 0 && (
        <Aviso tipo="erro">
          Cadastre os insumos primeiro em <Link href="/painel/estoque" className="underline">Estoque</Link>.
        </Aviso>
      )}

      <ul aria-label="Itens da ficha" className="flex flex-col gap-2">
        {linhas.map((l, i) => {
          const unidade = insumos.find((x) => x.id === l.insumoId)?.unidade;
          return (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-end gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium">Insumo</span>
                <select
                  value={l.insumoId}
                  onChange={(e) => mudar(i, 'insumoId', e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-3"
                >
                  <option value="">Escolha</option>
                  {insumos.map((x) => (
                    <option key={x.id} value={x.id} disabled={linhas.some((o, j) => j !== i && o.insumoId === x.id)}>
                      {x.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium">Qtd. {unidade ? `(${unidade})` : ''}</span>
                <input
                  inputMode="decimal"
                  value={l.quantidade}
                  onChange={(e) => mudar(i, 'quantidade', e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-2 py-3"
                />
              </label>
              <button
                onClick={() => setLinhas(linhas.filter((_, j) => j !== i))}
                aria-label={`Tirar linha ${i + 1}`}
                className="mb-1 rounded-lg px-3 py-2 text-red-700"
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      {linhas.length === 0 && <p className="text-sm text-slate-500">Sem insumos. Este produto não dá baixa no estoque.</p>}
      <button
        onClick={() => setLinhas([...linhas, { insumoId: '', quantidade: '' }])}
        className="self-start rounded-lg border-2 border-marca-600 px-4 py-2 font-semibold"
      >
        Adicionar insumo
      </button>
      {linhas.some((l) => l.insumoId && normalizarQuantidade(l.quantidade)) && (
        <p className="text-sm text-slate-600">
          Cada venda tira:{' '}
          {linhas
            .filter((l) => l.insumoId && normalizarQuantidade(l.quantidade))
            .map((l) => {
              const x = insumos.find((y) => y.id === l.insumoId)!;
              return `${formatarQuantidade(normalizarQuantidade(l.quantidade)!, x.unidade)} de ${x.nome}`;
            })
            .join(', ')}
        </p>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Botao onClick={salvar} disabled={salvando}>
        Salvar ficha
      </Botao>
    </main>
  );
}
