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
import { Banknote, CircleCheck, CreditCard, Minus, Plus, QrCode, Users, WalletCards, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CampoReais, centavosParaTexto, textoParaCentavos } from '@/components/dinheiro';
import { Aviso, Cabecalho, Tecla } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useAtalhos } from '@/lib/usar-atalhos';
import { useUsuarioLogado } from '@/lib/usar-sessao';

interface Pagamento {
  forma: FormaPagamento;
  valorCentavos: number;
  recebidoCentavos: number | null;
}

const TECLA_FORMA: Record<FormaPagamento, string> = { dinheiro: 'F1', cartao_credito: 'F2', cartao_debito: 'F3', pix_manual: 'F4' };
const ICONE_FORMA: Record<FormaPagamento, LucideIcon> = {
  dinheiro: Banknote,
  cartao_credito: CreditCard,
  cartao_debito: WalletCards,
  pix_manual: QrCode,
};

/**
 * Cobrança feita só com o teclado: F1–F4 escolhem a forma, Enter lança o pagamento
 * e, quando não falta nada, Enter conclui. Esc volta ao caixa.
 */
export default function PaginaCobrar() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { usuario, erro: erroSessao } = useUsuarioLogado('caixa');
  const [comanda, setComanda] = useState<ComandaDetalhe | null>(null);
  const [caixaAberto, setCaixaAberto] = useState<boolean | null>(null);
  const [taxa, setTaxa] = useState(false);
  const [desconto, setDesconto] = useState('');
  const [pessoas, setPessoas] = useState(1);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [forma, setForma] = useState<FormaPagamento>('dinheiro');
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [venda, setVenda] = useState<VendaResposta | null>(null);
  const campoValor = useRef<HTMLInputElement>(null);
  const botaoConcluir = useRef<HTMLButtonElement>(null);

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
  }, [sugerido]);

  // Quando não falta nada, o foco vai para "Concluir venda" (Enter conclui).
  const quitado = restante === 0 && pagamentos.length > 0;
  useEffect(() => {
    if (quitado) botaoConcluir.current?.focus();
  }, [quitado]);

  const digitado = textoParaCentavos(valor);
  // Em dinheiro, o que passa da parte sugerida é troco.
  const troco = forma === 'dinheiro' && digitado !== null && digitado > sugerido ? digitado - sugerido : 0;

  function focarValor() {
    const focar = () => {
      campoValor.current?.focus();
      campoValor.current?.select();
    };
    // Na hora, se o campo já está na tela (senão o que a pessoa digitar logo em seguida se perde).
    if (campoValor.current) focar();
    else setTimeout(focar, 0);
  }

  function escolherForma(f: FormaPagamento) {
    setForma(f);
    setErro(null);
    focarValor();
  }

  function adicionarPagamento() {
    setErro(null);
    if (!digitado || digitado <= 0) return setErro('Informe o valor do pagamento');
    if (forma === 'dinheiro') {
      const v = Math.min(digitado, sugerido || restante);
      setPagamentos([...pagamentos, { forma, valorCentavos: v, recebidoCentavos: digitado > v ? digitado : null }]);
    } else {
      if (digitado > restante) return setErro(`Falta só ${formatarReais(restante)}. Troco só em dinheiro.`);
      setPagamentos([...pagamentos, { forma, valorCentavos: digitado, recebidoCentavos: null }]);
    }
    focarValor();
  }

  async function concluir() {
    if (restante !== 0 || pagamentos.length === 0 || salvando || descontoCentavos === null) return;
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

  function enter() {
    if (restante === 0 && pagamentos.length > 0) void concluir();
    else adicionarPagamento();
  }

  useAtalhos(
    venda
      ? { Enter: () => router.push('/caixa'), Escape: () => router.push('/caixa') }
      : {
          F1: () => escolherForma('dinheiro'),
          F2: () => escolherForma('cartao_credito'),
          F3: () => escolherForma('cartao_debito'),
          F4: () => escolherForma('pix_manual'),
          F7: () => setTaxa((t) => !t),
          F8: () => document.getElementById('desconto')?.focus(),
          F9: () => setPessoas((p) => Math.min(20, p + 1)),
          'Shift+F9': () => setPessoas((p) => Math.max(1, p - 1)),
          Escape: () => router.push('/caixa'),
        },
    !!comanda,
  );

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (erro && !comanda) return <p className="p-6 text-red-800">{erro}</p>;
  if (!comanda || !conta || caixaAberto === null) return <p className="p-6 text-slate-500">Carregando…</p>;

  const titulo = `${comanda.mesa ? `Mesa ${comanda.mesa.numero} · ` : ''}${comanda.senha ? `Senha ${comanda.senha} · ` : ''}Comanda ${comanda.numero}`;

  if (venda) {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-5 px-4 py-10">
        <section className="flex flex-col items-center gap-3 rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-900/5">
          <span className="grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-600">
            <CircleCheck className="size-9" aria-hidden />
          </span>
          <h1 className="text-xl font-bold">Venda concluída</h1>
          <p className="text-slate-600">{titulo}</p>
          {comanda.senha && (
            <div aria-label="Senha do cliente" className="w-full rounded-2xl bg-marca-50 px-4 py-4 ring-1 ring-marca-200">
              <p className="text-sm font-semibold tracking-wide text-marca-700 uppercase">
                Senha {comanda.paraViagem ? '· para viagem' : '· comer no local'}
              </p>
              <p className="text-6xl font-black tracking-tight text-marca-700 tabular-nums">{comanda.senha}</p>
              {comanda.nomeCliente && <p className="text-slate-700">{comanda.nomeCliente}</p>}
            </div>
          )}
          <p className="text-4xl font-bold tracking-tight">{formatarReais(venda.totalCentavos)}</p>
          {venda.trocoCentavos > 0 && (
            <p className="mt-1 w-full rounded-2xl bg-amber-100 px-4 py-4 text-3xl font-bold text-amber-900">
              Troco: {formatarReais(venda.trocoCentavos)}
            </p>
          )}
          <ul className="text-sm text-slate-600">
            {venda.pagamentos.map((p, i) => (
              <li key={i}>
                {NOMES_FORMAS_PAGAMENTO[p.forma]}: {formatarReais(p.valorCentavos)}
              </li>
            ))}
          </ul>
        </section>
        <Link
          href="/caixa"
          autoFocus
          className="flex items-center justify-center gap-2 rounded-xl bg-marca-600 py-3 text-center font-semibold text-white hover:bg-marca-700"
        >
          Voltar ao caixa <Tecla clara>Enter</Tecla>
        </Link>
      </main>
    );
  }

  if (!caixaAberto) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">
        <Cabecalho titulo={`Cobrar ${titulo}`} voltarPara="/caixa" />
        <Aviso tipo="erro">O caixa está fechado. Abra o caixa para cobrar.</Aviso>
        <Link href="/caixa" className="rounded-xl bg-marca-600 py-3 text-center font-semibold text-white">
          Ir para o caixa
        </Link>
      </main>
    );
  }

  const itens = comanda.itens.filter((i) => i.status !== 'cancelado');
  const podeConcluir = restante === 0 && pagamentos.length > 0 && !salvando && descontoCentavos !== null;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 lg:px-8">
      <Cabecalho titulo={`Cobrar ${titulo}`} voltarPara="/caixa" />

      <div className="grid gap-5 lg:grid-cols-[1fr_420px]">
        <section aria-label="Conta" className="flex flex-col gap-3 self-start rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
          <h2 className="font-semibold">Conta</h2>
          <ul className="flex flex-col divide-y divide-slate-100 text-sm">
            {itens.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="font-medium tabular-nums">{i.quantidade}×</span> {i.nomeProduto}
                  {i.adicionais.length > 0 && <span className="text-slate-500"> (+ {i.adicionais.map((a) => a.nome).join(', ')})</span>}
                </span>
                <span className="shrink-0 tabular-nums">{formatarReais(i.totalCentavos)}</span>
              </li>
            ))}
          </ul>
          <dl className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Subtotal</dt>
              <dd className="tabular-nums">{formatarReais(conta.subtotalCentavos)}</dd>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={taxa} onChange={(e) => setTaxa(e.target.checked)} className="size-5 accent-marca-600" />
                Taxa de serviço ({TAXA_SERVICO_PERCENTUAL}%) <Tecla>F7</Tecla>
              </span>
              <span className="tabular-nums">{formatarReais(conta.taxaServicoCentavos)}</span>
            </label>
            <div className="grid grid-cols-[1fr_auto] items-end gap-3">
              <CampoReais
                id="desconto"
                rotulo="Desconto (F8)"
                valor={desconto}
                aoMudar={setDesconto}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    focarValor();
                  }
                }}
              />
            </div>
            {descontoCentavos === null && <p className="text-sm text-red-700">Desconto inválido</p>}
          </dl>
          <div className="flex items-end justify-between rounded-xl bg-slate-50 px-4 py-3">
            <span className="font-semibold">Total</span>
            <span className="text-3xl font-bold tracking-tight tabular-nums">{formatarReais(conta.totalCentavos)}</span>
          </div>

          <section aria-label="Dividir a conta" className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
            <div className="flex items-center gap-3">
              <Users className="size-5 text-slate-400" aria-hidden />
              <div>
                <p className="text-sm font-semibold">
                  Dividir a conta <Tecla>F9</Tecla>
                </p>
                <p className="text-sm text-slate-600">
                  {pessoas === 1 ? 'Uma pessoa paga tudo' : `${pessoas} pessoas · ${formatarReais(partes[pessoas - 1]!)} cada`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPessoas(Math.max(1, pessoas - 1))}
                aria-label="Menos pessoas"
                className="grid size-9 place-items-center rounded-full border border-slate-300 hover:bg-slate-50"
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <span className="w-6 text-center text-lg font-bold" aria-label="Pessoas">
                {pessoas}
              </span>
              <button
                onClick={() => setPessoas(Math.min(20, pessoas + 1))}
                aria-label="Mais pessoas"
                className="grid size-9 place-items-center rounded-full border border-slate-300 hover:bg-slate-50"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
          </section>
        </section>

        <section aria-label="Pagamento" className="flex flex-col gap-4 self-start rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5 lg:sticky lg:top-20">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-sm text-slate-500">{restante < 0 ? 'Pagamentos passam da conta' : 'Falta pagar'}</p>
              <p className={`text-3xl font-bold tracking-tight tabular-nums ${restante < 0 ? 'text-red-700' : restante === 0 ? 'text-emerald-600' : ''}`}>
                {formatarReais(Math.abs(restante))}
              </p>
            </div>
            {pessoas > 1 && restante > 0 && (
              <p className="text-sm text-slate-500">Pessoa {Math.min(pagamentos.length + 1, pessoas)} de {pessoas}</p>
            )}
          </div>

          {restante > 0 && (
            <>
              <div role="radiogroup" aria-label="Forma de pagamento" className="grid grid-cols-2 gap-2">
                {FORMAS_PAGAMENTO.map((f) => {
                  const Icone = ICONE_FORMA[f];
                  const ativo = forma === f;
                  return (
                    <button
                      key={f}
                      role="radio"
                      aria-checked={ativo}
                      aria-label={NOMES_FORMAS_PAGAMENTO[f]}
                      onClick={() => escolherForma(f)}
                      className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-3 font-semibold transition ${
                        ativo ? 'border-marca-600 bg-marca-50 text-marca-800' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icone className={`size-5 ${ativo ? 'text-marca-600' : 'text-slate-400'}`} aria-hidden />
                        {NOMES_FORMAS_PAGAMENTO[f]}
                      </span>
                      <Tecla>{TECLA_FORMA[f]}</Tecla>
                    </button>
                  );
                })}
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-slate-700">{forma === 'dinheiro' ? 'Valor recebido' : 'Valor'}</span>
                <div className="flex items-center rounded-xl border border-slate-300 bg-white shadow-sm focus-within:border-marca-500 focus-within:ring-4 focus-within:ring-marca-100">
                  <span className="pl-4 text-lg text-slate-500">R$</span>
                  <input
                    ref={campoValor}
                    autoFocus
                    aria-label={forma === 'dinheiro' ? 'Valor recebido' : 'Valor'}
                    inputMode="decimal"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        enter();
                      }
                    }}
                    placeholder="0,00"
                    className="w-full min-w-0 rounded-xl px-2 py-3 text-2xl font-semibold tabular-nums outline-none"
                  />
                </div>
              </label>
              {troco > 0 && (
                <p className="rounded-xl bg-amber-50 px-4 py-2 text-lg font-semibold text-amber-900">Troco: {formatarReais(troco)}</p>
              )}
              <button
                onClick={adicionarPagamento}
                className="flex items-center justify-center gap-2 rounded-xl border-2 border-marca-600 py-3 font-semibold text-marca-700 hover:bg-marca-50"
              >
                Lançar pagamento <Tecla>Enter</Tecla>
              </button>
            </>
          )}

          {pagamentos.length > 0 && (
            <ul aria-label="Pagamentos" className="flex flex-col gap-2">
              {pagamentos.map((p, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                  <span>
                    {NOMES_FORMAS_PAGAMENTO[p.forma]}
                    {p.recebidoCentavos !== null && p.recebidoCentavos > p.valorCentavos && (
                      <span className="text-slate-500"> (troco {formatarReais(p.recebidoCentavos - p.valorCentavos)})</span>
                    )}
                  </span>
                  <span className="flex items-center gap-2 font-semibold tabular-nums">
                    {formatarReais(p.valorCentavos)}
                    <button
                      onClick={() => setPagamentos(pagamentos.filter((_, j) => j !== i))}
                      aria-label={`Tirar pagamento ${i + 1}`}
                      className="grid size-7 place-items-center rounded-lg text-red-700 hover:bg-red-50"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {erro && <Aviso tipo="erro">{erro}</Aviso>}

          <button
            ref={botaoConcluir}
            onClick={concluir}
            disabled={!podeConcluir}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-4 text-lg font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-40"
          >
            Concluir venda {restante === 0 && <Tecla clara>Enter</Tecla>}
          </button>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>
              <Tecla>F1</Tecla>–<Tecla>F4</Tecla> forma
            </span>
            <span>
              <Tecla>Enter</Tecla> lançar / concluir
            </span>
            <span>
              <Tecla>Esc</Tecla> voltar
            </span>
          </p>
        </section>
      </div>
    </main>
  );
}
