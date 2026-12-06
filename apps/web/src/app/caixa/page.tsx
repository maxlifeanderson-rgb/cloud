'use client';

import { formatarReais, NOMES_STATUS_COMANDA, type ComandaResumo, type ResumoCaixa } from '@erp/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CampoReais, textoParaCentavos } from '@/components/dinheiro';
import { ResumoCaixaCartao } from '@/components/resumo-caixa';
import { Aviso, Botao, Cabecalho, Campo } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Painel = 'sangria' | 'suprimento' | 'fechar' | null;

export default function PaginaCaixa() {
  const router = useRouter();
  const { usuario, erro: erroSessao } = useUsuarioLogado('caixa');
  const [caixa, setCaixa] = useState<ResumoCaixa | null | undefined>(undefined);
  const [fechado, setFechado] = useState<ResumoCaixa | null>(null);
  const [comandas, setComandas] = useState<ComandaResumo[]>([]);
  const [painel, setPainel] = useState<Painel>(null);
  const [valor, setValor] = useState('');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(() => {
    Promise.all([chamarApi<{ caixa: ResumoCaixa | null }>('/caixa/atual'), chamarApi<ComandaResumo[]>('/comandas')])
      .then(([r, c]) => {
        setCaixa(r.caixa);
        // Conta pedida primeiro; depois por número.
        setComandas([...c].sort((a, b) => Number(b.status === 'conta_pedida') - Number(a.status === 'conta_pedida') || a.numero - b.numero));
      })
      .catch(() => setErro('Não foi possível carregar o caixa'));
  }, []);

  useEffect(() => {
    if (!usuario) return;
    carregar();
    const intervalo = setInterval(carregar, 20000);
    return () => clearInterval(intervalo);
  }, [usuario, carregar]);

  function abrirPainel(qual: Painel) {
    setPainel(qual);
    setValor('');
    setTexto('');
    setErro(null);
  }

  async function enviar(caminho: string, corpo: object) {
    setErro(null);
    setSalvando(true);
    try {
      return await chamarApi<ResumoCaixa>(caminho, { method: 'POST', body: JSON.stringify(corpo) });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível concluir');
      return null;
    } finally {
      setSalvando(false);
    }
  }

  async function abrirCaixa(e: FormEvent) {
    e.preventDefault();
    const centavos = textoParaCentavos(valor);
    if (centavos === null) return setErro('Valor inválido. Use o formato 100,00');
    const r = await enviar('/caixa/abrir', { valorInicialCentavos: centavos });
    if (r) {
      setFechado(null);
      setValor('');
      setCaixa(r);
    }
  }

  async function movimentar(e: FormEvent) {
    e.preventDefault();
    const centavos = textoParaCentavos(valor);
    if (!centavos) return setErro('Informe um valor maior que zero');
    const r = await enviar('/caixa/movimentos', { tipo: painel, valorCentavos: centavos, motivo: texto });
    if (r) {
      setCaixa(r);
      setPainel(null);
    }
  }

  async function fecharCaixa(e: FormEvent) {
    e.preventDefault();
    const centavos = textoParaCentavos(valor);
    if (centavos === null) return setErro('Valor inválido. Use o formato 100,00');
    const r = await enviar('/caixa/fechar', { valorContadoCentavos: centavos, observacao: texto });
    if (r) {
      setFechado(r);
      setCaixa(null);
      setPainel(null);
    }
  }

  async function vendaBalcao() {
    setErro(null);
    try {
      const nova = await chamarApi<{ id: string }>('/comandas', { method: 'POST', body: JSON.stringify({ mesaId: null }) });
      router.push(`/comandas/${nova.id}/adicionar`);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível abrir a venda');
    }
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (caixa === undefined) return <p className="p-6 text-slate-500">Carregando…</p>;

  if (!caixa) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-5">
        <Cabecalho titulo="Caixa" />
        {fechado && (
          <>
            <Aviso tipo="sucesso">Caixa fechado.</Aviso>
            <ResumoCaixaCartao caixa={fechado} />
          </>
        )}
        <form onSubmit={abrirCaixa} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="text-lg font-bold">Abrir o caixa</h2>
          <p className="text-sm text-slate-600">Conte o dinheiro de troco que está na gaveta.</p>
          <CampoReais rotulo="Troco inicial" valor={valor} aoMudar={setValor} />
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Botao type="submit" disabled={salvando}>
            Abrir caixa
          </Botao>
        </form>
      </main>
    );
  }

  const contado = textoParaCentavos(valor);
  const diferenca = contado === null || valor.trim() === '' ? null : contado - caixa.dinheiroEsperadoCentavos;

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-5">
      <Cabecalho titulo="Caixa" />
      {erro && !painel && <Aviso tipo="erro">{erro}</Aviso>}

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-sm text-slate-500">Dinheiro na gaveta</p>
          <p className="text-2xl font-bold">{formatarReais(caixa.dinheiroEsperadoCentavos)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-sm text-slate-500">Vendido ({caixa.vendas})</p>
          <p className="text-2xl font-bold">{formatarReais(caixa.totalVendasCentavos)}</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button onClick={vendaBalcao} className="col-span-2 rounded-lg bg-green-700 py-3 font-semibold text-white sm:col-span-1">
          Venda no balcão
        </button>
        <button onClick={() => abrirPainel('sangria')} className="rounded-lg border border-slate-300 bg-white py-3 font-medium">
          Sangria
        </button>
        <button onClick={() => abrirPainel('suprimento')} className="rounded-lg border border-slate-300 bg-white py-3 font-medium">
          Suprimento
        </button>
        <button onClick={() => abrirPainel('fechar')} className="col-span-2 rounded-lg border-2 border-marca-600 bg-white py-3 font-semibold sm:col-span-1">
          Fechar caixa
        </button>
      </div>

      {(painel === 'sangria' || painel === 'suprimento') && (
        <form onSubmit={movimentar} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="text-lg font-bold">{painel === 'sangria' ? 'Sangria (tirar dinheiro)' : 'Suprimento (colocar dinheiro)'}</h2>
          <CampoReais rotulo="Valor" valor={valor} aoMudar={setValor} autoFocus />
          <Campo
            rotulo="Motivo"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={painel === 'sangria' ? 'Ex.: depósito no banco' : 'Ex.: mais troco'}
          />
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setPainel(null)} className="rounded-lg border border-slate-300 py-3">
              Voltar
            </button>
            <Botao type="submit" disabled={salvando}>
              Confirmar
            </Botao>
          </div>
        </form>
      )}

      {painel === 'fechar' && (
        <form onSubmit={fecharCaixa} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="text-lg font-bold">Fechar o caixa</h2>
          <p className="text-sm text-slate-600">
            Conte o dinheiro da gaveta. Pelo sistema deveria ter <strong>{formatarReais(caixa.dinheiroEsperadoCentavos)}</strong>.
          </p>
          <CampoReais rotulo="Dinheiro contado" valor={valor} aoMudar={setValor} autoFocus />
          {diferenca !== null && (
            <p className={`font-semibold ${diferenca === 0 ? 'text-green-700' : 'text-red-700'}`}>
              {diferenca === 0 ? 'Bateu certinho' : `${diferenca < 0 ? 'Faltando' : 'Sobrando'} ${formatarReais(Math.abs(diferenca))}`}
            </p>
          )}
          <Campo rotulo="Observação (opcional)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setPainel(null)} className="rounded-lg border border-slate-300 py-3">
              Voltar
            </button>
            <Botao type="submit" disabled={salvando || valor.trim() === ''}>
              Fechar caixa
            </Botao>
          </div>
        </form>
      )}

      <section aria-label="Comandas para cobrar" className="flex flex-col gap-2">
        <h2 className="font-semibold">Comandas abertas</h2>
        {comandas.length === 0 && <p className="text-sm text-slate-500">Nenhuma comanda aberta.</p>}
        {comandas.map((c) => {
          const nome = `${c.mesa ? `Mesa ${c.mesa.numero} · ` : ''}Comanda ${c.numero}${c.nomeCliente ? ` · ${c.nomeCliente}` : ''}`;
          const pronta = c.itensPendentes === 0 && c.totalCentavos > 0;
          return (
            <Link
              key={c.id}
              href={pronta ? `/caixa/cobrar/${c.id}` : `/comandas/${c.id}`}
              className={`flex items-center justify-between gap-3 rounded-2xl p-3 shadow-sm ring-1 ring-slate-900/5 ${
                c.status === 'conta_pedida' ? 'bg-amber-50 ring-2 ring-amber-400' : 'bg-white'
              }`}
            >
              <span className="min-w-0">
                <span className="block font-medium">{nome}</span>
                <span className="text-xs text-slate-500">
                  {NOMES_STATUS_COMANDA[c.status]}
                  {c.itensPendentes > 0 && ` · ${c.itensPendentes} item(ns) não enviado(s)`}
                </span>
              </span>
              <span className="shrink-0 font-semibold">{formatarReais(c.totalCentavos)}</span>
            </Link>
          );
        })}
      </section>

      <ResumoCaixaCartao caixa={caixa} />
    </main>
  );
}
