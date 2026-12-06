'use client';

import { formatarReais, type CategoriaCardapio, type ProdutoCardapio } from '@erp/shared';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Aviso } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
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

function EscolhaProduto({
  produto,
  fechar,
  confirmar,
}: {
  produto: ProdutoCardapio;
  fechar: () => void;
  confirmar: (corpo: { produtoId: string; quantidade: number; observacao: string; adicionais: string[] }) => Promise<void>;
}) {
  const [quantidade, setQuantidade] = useState(1);
  const [observacao, setObservacao] = useState('');
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  function alternar(grupoId: string, adicionalId: string) {
    const grupo = produto.gruposAdicionais.find((g) => g.id === grupoId)!;
    const novo = new Set(escolhidos);
    if (novo.has(adicionalId)) {
      novo.delete(adicionalId);
    } else {
      if (grupo.maximo === 1) grupo.adicionais.forEach((a) => novo.delete(a.id));
      else if (grupo.adicionais.filter((a) => novo.has(a.id)).length >= grupo.maximo) return;
      novo.add(adicionalId);
    }
    setEscolhidos(novo);
  }

  const unitario =
    produto.precoCentavos +
    produto.gruposAdicionais.flatMap((g) => g.adicionais).filter((a) => escolhidos.has(a.id)).reduce((s, a) => s + a.precoCentavos, 0);

  async function adicionar() {
    for (const g of produto.gruposAdicionais) {
      const qtd = g.adicionais.filter((a) => escolhidos.has(a.id)).length;
      if (qtd < g.minimo) {
        setErro(`Escolha pelo menos ${g.minimo} em "${g.nome}"`);
        return;
      }
    }
    setSalvando(true);
    try {
      await confirmar({ produtoId: produto.id, quantidade, observacao, adicionais: [...escolhidos] });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível adicionar');
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-end bg-black/40 sm:items-center sm:justify-center" onClick={fechar}>
      <div
        role="dialog"
        aria-label={produto.nome}
        className="flex max-h-[90vh] w-full flex-col gap-4 overflow-y-auto rounded-t-2xl bg-white p-5 sm:max-w-md sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="text-lg font-bold">{produto.nome}</h2>
          {produto.descricao && <p className="text-sm text-slate-600">{produto.descricao}</p>}
        </div>
        {produto.gruposAdicionais.map((g) => (
          <fieldset key={g.id} className="flex flex-col gap-1">
            <legend className="mb-1 font-semibold">
              {g.nome}{' '}
              <span className="text-xs font-normal text-slate-500">
                {g.minimo > 0 ? `obrigatório, ` : ''}
                {g.maximo === 1 ? 'escolha 1' : `até ${g.maximo}`}
              </span>
            </legend>
            {g.adicionais.map((a) => (
              <label key={a.id} className={`flex items-center justify-between rounded-lg border p-3 ${a.disponivel ? '' : 'opacity-50'}`}>
                <span className="flex items-center gap-3">
                  <input
                    type={g.maximo === 1 ? 'radio' : 'checkbox'}
                    name={g.id}
                    disabled={!a.disponivel}
                    checked={escolhidos.has(a.id)}
                    onChange={() => alternar(g.id, a.id)}
                    className="h-5 w-5"
                  />
                  {a.nome}
                </span>
                <span className="text-sm">{a.precoCentavos > 0 ? `+ ${formatarReais(a.precoCentavos)}` : ''}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Observação</span>
          <input
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Ex.: sem cebola"
            className="rounded-lg border border-slate-300 px-3 py-3"
          />
        </label>
        <div className="flex items-center justify-center gap-6">
          <button aria-label="Diminuir" onClick={() => setQuantidade(Math.max(1, quantidade - 1))} className="h-12 w-12 rounded-full border text-2xl">
            −
          </button>
          <span aria-label="Quantidade" className="text-2xl font-bold">
            {quantidade}
          </span>
          <button aria-label="Aumentar" onClick={() => setQuantidade(Math.min(99, quantidade + 1))} className="h-12 w-12 rounded-full border text-2xl">
            +
          </button>
        </div>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <button onClick={adicionar} disabled={salvando} className="rounded-lg bg-marca-600 py-3 font-semibold text-white disabled:opacity-60">
          Adicionar · {formatarReais(unitario * quantidade)}
        </button>
      </div>
    </div>
  );
}
