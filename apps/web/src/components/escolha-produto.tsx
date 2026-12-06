'use client';

import { formatarReais, type ProdutoCardapio } from '@erp/shared';
import { Minus, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Aviso, Janela, Tecla } from '@/components/ui';
import { ErroApi } from '@/lib/api';

export interface ItemEscolhido {
  produtoId: string;
  quantidade: number;
  observacao: string;
  adicionais: string[];
}

/** Escolha de adicionais, observação e quantidade. Enter adiciona, Esc fecha. */
export function EscolhaProduto({
  produto,
  quantidadeInicial = 1,
  fechar,
  confirmar,
}: {
  produto: ProdutoCardapio;
  quantidadeInicial?: number;
  fechar: () => void;
  confirmar: (item: ItemEscolhido, unitarioCentavos: number, nomesAdicionais: string[]) => Promise<void> | void;
}) {
  const [quantidade, setQuantidade] = useState(quantidadeInicial);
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

  const adicionais = produto.gruposAdicionais.flatMap((g) => g.adicionais).filter((a) => escolhidos.has(a.id));
  const unitario = produto.precoCentavos + adicionais.reduce((s, a) => s + a.precoCentavos, 0);

  async function adicionar(e: FormEvent) {
    e.preventDefault();
    for (const g of produto.gruposAdicionais) {
      const qtd = g.adicionais.filter((a) => escolhidos.has(a.id)).length;
      if (qtd < g.minimo) {
        setErro(`Escolha pelo menos ${g.minimo} em "${g.nome}"`);
        return;
      }
    }
    setSalvando(true);
    try {
      await confirmar(
        { produtoId: produto.id, quantidade, observacao, adicionais: [...escolhidos] },
        unitario,
        adicionais.map((a) => a.nome),
      );
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível adicionar');
      setSalvando(false);
    }
  }

  return (
    <Janela titulo={produto.nome} fechar={fechar}>
      <form onSubmit={adicionar} className="flex flex-col gap-4">
        {produto.descricao && <p className="-mt-3 text-sm text-slate-600">{produto.descricao}</p>}
        {produto.gruposAdicionais.map((g, gi) => (
          <fieldset key={g.id} className="flex flex-col gap-1.5">
            <legend className="mb-1.5 font-semibold">
              {g.nome}{' '}
              <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${g.minimo > 0 ? 'bg-marca-50 text-marca-700' : 'bg-slate-100 text-slate-600'}`}>
                {g.minimo > 0 ? 'obrigatório · ' : ''}
                {g.maximo === 1 ? 'escolha 1' : `até ${g.maximo}`}
              </span>
            </legend>
            {g.adicionais.map((a, ai) => (
              <label
                key={a.id}
                className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 transition has-[:checked]:border-marca-500 has-[:checked]:bg-marca-50 ${
                  a.disponivel ? 'border-slate-200 hover:border-slate-300' : 'opacity-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <input
                    type={g.maximo === 1 ? 'radio' : 'checkbox'}
                    name={g.id}
                    disabled={!a.disponivel}
                    checked={escolhidos.has(a.id)}
                    onChange={() => alternar(g.id, a.id)}
                    autoFocus={gi === 0 && ai === 0}
                    className="size-5 accent-marca-600"
                  />
                  {a.nome}
                </span>
                <span className="text-sm text-slate-600">{a.precoCentavos > 0 ? `+ ${formatarReais(a.precoCentavos)}` : ''}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-700">Observação</span>
          <input
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Ex.: sem cebola"
            autoFocus={produto.gruposAdicionais.length === 0}
            className="rounded-xl border border-slate-300 px-3 py-3 focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
          />
        </label>
        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            aria-label="Diminuir"
            onClick={() => setQuantidade(Math.max(1, quantidade - 1))}
            className="grid size-11 place-items-center rounded-full border border-slate-300 hover:bg-slate-50"
          >
            <Minus className="size-5" aria-hidden />
          </button>
          <span aria-label="Quantidade" className="w-8 text-center text-2xl font-bold">
            {quantidade}
          </span>
          <button
            type="button"
            aria-label="Aumentar"
            onClick={() => setQuantidade(Math.min(99, quantidade + 1))}
            className="grid size-11 place-items-center rounded-full border border-slate-300 hover:bg-slate-50"
          >
            <Plus className="size-5" aria-hidden />
          </button>
        </div>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <button
          type="submit"
          disabled={salvando}
          className="flex items-center justify-center gap-2 rounded-xl bg-marca-600 py-3 font-semibold text-white shadow-sm hover:bg-marca-700 disabled:opacity-60"
        >
          Adicionar · {formatarReais(unitario * quantidade)}
          <Tecla clara>Enter</Tecla>
        </button>
      </form>
    </Janela>
  );
}
