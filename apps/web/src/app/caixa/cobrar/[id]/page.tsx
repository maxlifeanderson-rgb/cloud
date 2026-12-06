'use client';

import {
  calcularConta,
  dividirIgual,
  FORMAS_PAGAMENTO,
  formatarReais,
  NOMES_FORMAS_PAGAMENTO,
  TAXA_SERVICO_PERCENTUAL,
  type ComandaDetalhe,
  type FormaPagamento,
  type ResumoCaixa,
  type VendaResposta,
} from '@erp/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CampoReais, centavosParaTexto, textoParaCentavos } from '@/components/dinheiro';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

interface Pagamento {
  forma: FormaPagamento;
  valorCentavos: number;
  recebidoCentavos: number | null;
}

export default function PaginaCobrar() {
  const { id } = useParams<{ id: string }>();
  const { usuario, erro: erroSessao } = useUsuarioLogado('caixa');
  const [comanda, setComanda] = useState<ComandaDetalhe | null>(null);
  const [caixaAberto, setCaixaAberto] = useState<boolean | null>(null);
  const [taxa, setTaxa] = useState(false);
  const [desconto, setDesconto] = useState('');
  const [pessoas, setPessoas] = useState(1);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [forma, setForma] = useState<FormaPagamento>('dinheiro');
  const [valor, setValor] = useState('');
  const [recebido, setRecebido] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [venda, setVenda] = useState<VendaResposta | null>(null);

  useEffect(() => {
    if (!usuario) return;
    Promise.all([chamarApi<ComandaDetalhe>(`/comandas/${id}`), chamarApi<{ caixa: ResumoCaixa | null }>('/caixa/atual')])
      .then(([c, r]) => {
        setComanda(c);
        setTaxa(c.mesa !== null); // 10% sugerido para mesa; balcão começa sem
        setCaixaAberto(r.caixa !== null);
      })
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar a comanda'));
  }, [usuario, id]);

  const descontoCentavos = textoParaCentavos(desconto);
  const conta = comanda ? calcularConta(comanda.totalCentavos, taxa, descontoCentavos ?? 0) : null;
  const pago = pagamentos.reduce((s, p) => s + p.valorCentavos, 0);
  const restante = conta ? conta.totalCentavos - pago : 0;
  const partes = conta ? dividirIgual(conta.totalCentavos, pessoas) : [];
  // Próximo valor sugerido: a parte da próxima pessoa (ou o que falta).
  const sugerido = Math.max(0, Math.min(restante, pessoas > 1 ? (partes[pagamentos.length] ?? restante) : restante));

  // Sempre que muda a conta, a divisão ou um pagamento, sugere o próximo valor.
  useEffect(() => {
    setValor(sugerido > 0 ? centavosParaTexto(sugerido) : '');
    setRecebido('');
  }, [sugerido]);

  function adicionarPagamento() {
    setErro(null);
    const v = textoParaCentavos(valor);
    if (!v || v <= 0) return setErro('Informe o valor do pagamento');
    if (v > restante) return setErro(`Falta só ${formatarReais(restante)}`);
    let rec: number | null = null;
    if (forma === 'dinheiro' && recebido.trim() !== '') {
      rec = textoParaCentavos(recebido);
      if (rec === null || rec < v) return setErro('Valor recebido menor que o pagamento');
    }
    setPagamentos([...pagamentos, { forma, valorCentavos: v, recebidoCentavos: rec }]);
  }

  async function concluir() {
    setErro(null);
    setSalvando(true);
    try {
      const corpo = { taxaServico: taxa, descontoCentavos: descontoCentavos ?? 0, pagamentos };
      setVenda(await chamarApi<VendaResposta>(`/caixa/comandas/${id}/cobrar`, { method: 'POST', body: JSON.stringify(corpo) }));
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível concluir a venda');
    } finally {
      setSalvando(false);
    }
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (erro && !comanda) return <p className="p-6 text-red-800">{erro}</p>;
  if (!comanda || !conta || caixaAberto === null) return <p className="p-6 text-slate-500">Carregando…</p>;

  const titulo = `${comanda.mesa ? `Mesa ${comanda.mesa.numero} · ` : ''}Comanda ${comanda.numero}`;

  if (venda) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-5">
        <Cabecalho titulo="Venda concluída" voltarPara="/caixa" />
        <section className="flex flex-col items-center gap-2 rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-900/5">
          <p className="text-slate-600">{titulo}</p>
          <p className="text-3xl font-bold">{formatarReais(venda.totalCentavos)}</p>
          {venda.trocoCentavos > 0 && (
            <p className="mt-2 rounded-lg bg-amber-100 px-4 py-3 text-2xl font-bold text-amber-900">
              Troco: {formatarReais(venda.trocoCentavos)}
            </p>
          )}
          <ul className="mt-2 text-sm text-slate-600">
            {venda.pagamentos.map((p, i) => (
              <li key={i}>
                {NOMES_FORMAS_PAGAMENTO[p.forma]}: {formatarReais(p.valorCentavos)}
              </li>
            ))}
          </ul>
        </section>
        <Link href="/caixa" className="rounded-lg bg-marca-600 py-3 text-center font-semibold text-white">
          Voltar ao caixa
        </Link>
      </main>
    );
  }

  if (!caixaAberto) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-5">
        <Cabecalho titulo={`Cobrar ${titulo}`} voltarPara="/caixa" />
        <Aviso tipo="erro">O caixa está fechado. Abra o caixa para cobrar.</Aviso>
        <Link href="/caixa" className="rounded-lg bg-marca-600 py-3 text-center font-semibold text-white">
          Ir para o caixa
        </Link>
      </main>
    );
  }

  const itens = comanda.itens.filter((i) => i.status !== 'cancelado');
  const trocoPrevisto =
    forma === 'dinheiro' && recebido.trim() !== '' ? (textoParaCentavos(recebido) ?? 0) - (textoParaCentavos(valor) ?? 0) : 0;

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-5 pb-36">
      <Cabecalho titulo={`Cobrar ${titulo}`} voltarPara="/caixa" />

      <section aria-label="Conta" className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
        <ul className="flex flex-col gap-1 text-sm">
          {itens.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span className="min-w-0">
                {i.quantidade}× {i.nomeProduto}
                {i.adicionais.length > 0 && <span className="text-slate-500"> (+ {i.adicionais.map((a) => a.nome).join(', ')})</span>}
              </span>
              <span className="shrink-0">{formatarReais(i.totalCentavos)}</span>
            </li>
          ))}
        </ul>
        <hr />
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{formatarReais(conta.subtotalCentavos)}</span>
        </div>
        <label className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <input type="checkbox" checked={taxa} onChange={(e) => setTaxa(e.target.checked)} className="h-5 w-5" />
            Taxa de serviço ({TAXA_SERVICO_PERCENTUAL}%)
          </span>
          <span>{formatarReais(conta.taxaServicoCentavos)}</span>
        </label>
        <CampoReais rotulo="Desconto" valor={desconto} aoMudar={setDesconto} />
        {descontoCentavos === null && <p className="text-sm text-red-700">Desconto inválido</p>}
        <div className="flex justify-between text-xl font-bold">
          <span>Total</span>
          <span>{formatarReais(conta.totalCentavos)}</span>
        </div>
      </section>

      <section aria-label="Dividir a conta" className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
        <div>
          <p className="font-semibold">Dividir a conta</p>
          <p className="text-sm text-slate-600">
            {pessoas === 1 ? 'Uma pessoa paga tudo' : `${pessoas} pessoas · ${formatarReais(partes[pessoas - 1]!)} cada`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPessoas(Math.max(1, pessoas - 1))}
            aria-label="Menos pessoas"
            className="h-10 w-10 rounded-full border border-slate-300 text-xl"
          >
            −
          </button>
          <span className="w-6 text-center text-lg font-bold" aria-label="Pessoas">
            {pessoas}
          </span>
          <button
            onClick={() => setPessoas(Math.min(20, pessoas + 1))}
            aria-label="Mais pessoas"
            className="h-10 w-10 rounded-full border border-slate-300 text-xl"
          >
            +
          </button>
        </div>
      </section>

      {pagamentos.length > 0 && (
        <section aria-label="Pagamentos" className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="font-semibold">Pagamentos</h2>
          {pagamentos.map((p, i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <span>
                {NOMES_FORMAS_PAGAMENTO[p.forma]}
                {p.recebidoCentavos !== null && p.recebidoCentavos > p.valorCentavos && (
                  <span className="text-sm text-slate-500"> (troco {formatarReais(p.recebidoCentavos - p.valorCentavos)})</span>
                )}
              </span>
              <span className="flex items-center gap-3">
                {formatarReais(p.valorCentavos)}
                <button
                  onClick={() => setPagamentos(pagamentos.filter((_, j) => j !== i))}
                  aria-label={`Tirar pagamento ${i + 1}`}
                  className="text-red-700"
                >
                  ✕
                </button>
              </span>
            </div>
          ))}
        </section>
      )}

      {restante > 0 && (
        <section aria-label="Novo pagamento" className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="font-semibold">
            {pessoas > 1 ? `Pagamento da pessoa ${Math.min(pagamentos.length + 1, pessoas)}` : 'Forma de pagamento'}
          </h2>
          <div role="radiogroup" aria-label="Forma de pagamento" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FORMAS_PAGAMENTO.map((f) => (
              <button
                key={f}
                role="radio"
                aria-checked={forma === f}
                onClick={() => setForma(f)}
                className={`rounded-lg border-2 py-3 font-medium ${forma === f ? 'border-marca-600 bg-marca-600 text-white' : 'border-slate-200'}`}
              >
                {NOMES_FORMAS_PAGAMENTO[f]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <CampoReais rotulo="Valor" valor={valor} aoMudar={setValor} />
            {forma === 'dinheiro' && <CampoReais rotulo="Recebido" valor={recebido} aoMudar={setRecebido} />}
          </div>
          {trocoPrevisto > 0 && <p className="font-semibold text-amber-800">Troco: {formatarReais(trocoPrevisto)}</p>}
          <button onClick={adicionarPagamento} className="rounded-lg border-2 border-marca-600 py-3 font-semibold">
            Adicionar pagamento
          </button>
        </section>
      )}

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 p-4 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-500">{restante < 0 ? 'Pagamentos passam da conta' : 'Falta pagar'}</p>
            <p className={`text-xl font-bold ${restante < 0 ? 'text-red-700' : ''}`}>{formatarReais(Math.abs(restante))}</p>
          </div>
          <button
            onClick={concluir}
            disabled={restante !== 0 || pagamentos.length === 0 || salvando || descontoCentavos === null}
            className="rounded-lg bg-green-700 px-6 py-3 font-semibold text-white disabled:opacity-40"
          >
            Concluir venda
          </button>
        </div>
      </footer>
    </main>
  );
}
