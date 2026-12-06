'use client';

import {
  formatarData,
  formatarQuantidade,
  formatarReais,
  NOMES_MOVIMENTO_ESTOQUE,
  normalizarQuantidade,
  type InsumoResposta,
  type MovimentoEstoqueResposta,
} from '@erp/shared';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CampoReais, formatarHora, textoParaCentavos } from '@/components/dinheiro';
import { Aviso, Botao, Cabecalho, Campo } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Tipo = 'entrada' | 'perda' | 'contagem';
const TIPOS: { valor: Tipo; nome: string; ajuda: string }[] = [
  { valor: 'entrada', nome: 'Entrada', ajuda: 'Chegou mercadoria. Informe quanto entrou.' },
  { valor: 'perda', nome: 'Perda', ajuda: 'Estragou, quebrou ou venceu. Informe quanto saiu e o motivo.' },
  { valor: 'contagem', nome: 'Contagem', ajuda: 'Contou o estoque? Informe quanto tem de verdade; o sistema ajusta a diferença.' },
];

export default function PaginaInsumo() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { usuario, erro: erroSessao } = useUsuarioLogado('estoque');
  const [insumo, setInsumo] = useState<InsumoResposta | null>(null);
  const [movimentos, setMovimentos] = useState<MovimentoEstoqueResposta[]>([]);
  const [tipo, setTipo] = useState<Tipo>('entrada');
  const [quantidade, setQuantidade] = useState('');
  const [custo, setCusto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState('');
  const [minimo, setMinimo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const carregar = useCallback(() => {
    Promise.all([chamarApi<InsumoResposta[]>('/estoque/insumos'), chamarApi<MovimentoEstoqueResposta[]>(`/estoque/insumos/${id}/movimentos`)])
      .then(([lista, movs]) => {
        const achado = lista.find((i) => i.id === id) ?? null;
        if (!achado) return setErro('Insumo não encontrado');
        setInsumo(achado);
        setMovimentos(movs);
      })
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar'));
  }, [id]);

  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);

  async function registrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setOk(null);
    const q = normalizarQuantidade(quantidade);
    if (q === null) return setErro('Quantidade inválida (ex.: 2 ou 0,5)');
    const custoUnitCentavos = tipo === 'entrada' && custo.trim() ? textoParaCentavos(custo) : null;
    if (custoUnitCentavos === null && tipo === 'entrada' && custo.trim()) return setErro('Custo inválido');
    try {
      const atualizado = await chamarApi<InsumoResposta>('/estoque/movimentos', {
        method: 'POST',
        body: JSON.stringify({ insumoId: id, tipo, quantidade: q, custoUnitCentavos, motivo }),
      });
      setInsumo(atualizado);
      setQuantidade('');
      setCusto('');
      setMotivo('');
      setOk('Registrado');
      carregar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível registrar');
    }
  }

  async function salvarEdicao(e: FormEvent) {
    e.preventDefault();
    if (!insumo) return;
    setErro(null);
    const estoqueMinimo = normalizarQuantidade(minimo || '0');
    if (estoqueMinimo === null) return setErro('Estoque mínimo inválido');
    try {
      setInsumo(
        await chamarApi<InsumoResposta>(`/estoque/insumos/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ nome, unidade: insumo.unidade, estoqueMinimo }),
        }),
      );
      setEditando(false);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar');
    }
  }

  async function desativar() {
    if (!insumo || !window.confirm(`Desativar "${insumo.nome}"? O histórico continua guardado.`)) return;
    try {
      await chamarApi(`/estoque/insumos/${id}`, { method: 'DELETE' });
      router.push('/painel/estoque');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível desativar');
    }
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!insumo) return <p className="p-6 text-slate-500">{erro ?? 'Carregando…'}</p>;

  const ajuda = TIPOS.find((t) => t.valor === tipo)!.ajuda;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-5">
      <Cabecalho titulo={insumo.nome} voltarPara="/painel/estoque" />

      <section className={`rounded-2xl p-4 shadow-sm ring-1 ring-slate-900/5 ${insumo.abaixoDoMinimo ? 'bg-red-50' : 'bg-white'}`}>
        <p className="text-sm text-slate-500">Saldo atual</p>
        <p className={`text-3xl font-bold ${insumo.abaixoDoMinimo ? 'text-red-700' : ''}`}>{formatarQuantidade(insumo.saldo, insumo.unidade)}</p>
        <p className="text-sm text-slate-600">
          Mínimo: {formatarQuantidade(insumo.estoqueMinimo, insumo.unidade)}
          {insumo.abaixoDoMinimo && <strong className="text-red-700"> · hora de repor</strong>}
        </p>
      </section>

      <form onSubmit={registrar} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
        <h2 className="font-bold">Registrar</h2>
        <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-3 gap-2">
          {TIPOS.map((t) => (
            <button
              key={t.valor}
              type="button"
              role="radio"
              aria-checked={tipo === t.valor}
              onClick={() => setTipo(t.valor)}
              className={`rounded-lg border-2 py-2 font-medium ${tipo === t.valor ? 'border-marca-600 bg-marca-600 text-white' : 'border-slate-200'}`}
            >
              {t.nome}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-600">{ajuda}</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo
            rotulo={`${tipo === 'contagem' ? 'Quantidade contada' : 'Quantidade'} (${insumo.unidade})`}
            inputMode="decimal"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
          />
          {tipo === 'entrada' && <CampoReais rotulo={`Custo por ${insumo.unidade} (opcional)`} valor={custo} aoMudar={setCusto} />}
        </div>
        <Campo
          rotulo={tipo === 'perda' ? 'Motivo' : 'Observação (opcional)'}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder={tipo === 'entrada' ? 'Ex.: nota 1234 do fornecedor' : tipo === 'perda' ? 'Ex.: venceu' : ''}
        />
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        {ok && <Aviso tipo="sucesso">{ok}</Aviso>}
        <Botao type="submit">Registrar {TIPOS.find((t) => t.valor === tipo)!.nome.toLowerCase()}</Botao>
      </form>

      <section aria-label="Histórico" className="flex flex-col gap-2">
        <h2 className="font-semibold">Histórico</h2>
        {movimentos.length === 0 && <p className="text-sm text-slate-500">Nenhum movimento ainda.</p>}
        <ul className="flex flex-col divide-y rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
          {movimentos.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <span className="min-w-0">
                <span className="block font-medium">
                  {NOMES_MOVIMENTO_ESTOQUE[m.tipo]}
                  {m.comandaNumero !== null && ` · comanda ${m.comandaNumero}`}
                </span>
                <span className="text-xs text-slate-500">
                  {formatarData(new Date(m.criadoEm))} {formatarHora(m.criadoEm)}
                  {m.usuario && ` · ${m.usuario}`}
                  {m.motivo && ` · ${m.motivo}`}
                  {m.custoUnitCentavos !== null && ` · ${formatarReais(m.custoUnitCentavos)}/${insumo.unidade}`}
                </span>
              </span>
              <span className={`shrink-0 font-semibold ${m.quantidade.startsWith('-') ? 'text-red-700' : 'text-green-700'}`}>
                {m.quantidade.startsWith('-') ? '' : '+'}
                {formatarQuantidade(m.quantidade, insumo.unidade)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {!editando ? (
        <div className="flex gap-2 text-sm">
          <button
            onClick={() => {
              setNome(insumo.nome);
              setMinimo(insumo.estoqueMinimo.replace('.', ','));
              setEditando(true);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2"
          >
            Editar nome e mínimo
          </button>
          <button onClick={desativar} className="rounded-lg border border-red-300 px-3 py-2 text-red-700">
            Desativar
          </button>
        </div>
      ) : (
        <form onSubmit={salvarEdicao} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          <Campo rotulo={`Estoque mínimo (${insumo.unidade})`} inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditando(false)} className="rounded-lg border border-slate-300 py-3">
              Voltar
            </button>
            <Botao type="submit">Salvar</Botao>
          </div>
        </form>
      )}
    </main>
  );
}
