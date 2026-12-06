'use client';

import {
  formatarReais,
  NOMES_FORMAS_PAGAMENTO,
  variacaoPercentual,
  type Dashboard,
  type FormaPagamento,
  type UsuarioLogado,
} from '@erp/shared';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  ChefHat,
  CircleCheck,
  Clock,
  Flame,
  Minus,
  PackageX,
  Receipt,
  ShoppingBag,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Aviso } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';

/** Cor fixa por forma de pagamento (a cor segue a forma, não a posição). */
const COR_FORMA: Record<FormaPagamento, string> = {
  dinheiro: '#257de0',
  cartao_credito: '#f47230',
  cartao_debito: '#00b894',
  pix_manual: '#f2a600',
};
const COR_HOJE = 'var(--color-marca-500)';
const COR_SEMANA_PASSADA = '#cbd5e1';
const ATUALIZAR_A_CADA_MS = 60_000;

const reais = (centavos: number) => formatarReais(centavos);
/** R$ sem centavos, para eixos e números grandes. */
const reaisCurto = (centavos: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: centavos >= 100_000_00 ? 1 : 0,
    notation: centavos >= 100_000_00 ? 'compact' : 'standard',
  }).format(centavos / 100);

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaDaSemana = (iso: string) => DIAS_SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()]!;

function Cartao({ titulo, acao, children, className = '' }: { titulo: string; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section
      aria-label={titulo}
      className={`flex min-w-0 flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

function Variacao({ atual, anterior }: { atual: number; anterior: number }) {
  const v = variacaoPercentual(atual, anterior);
  if (v === null) return <span className="text-xs text-slate-500">sem base na semana passada</span>;
  const Icone = v > 0 ? ArrowUpRight : v < 0 ? ArrowDownRight : Minus;
  const cor = v > 0 ? 'bg-emerald-50 text-emerald-700' : v < 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600';
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
      <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold ${cor}`}>
        <Icone className="size-3.5" aria-hidden />
        {v > 0 ? '+' : ''}
        {v}%
      </span>
      vs. semana passada
    </span>
  );
}

function Indicador({
  rotulo,
  valor,
  icone: Icone,
  rodape,
  destaque = false,
}: {
  rotulo: string;
  valor: string;
  icone: LucideIcon;
  rodape: ReactNode;
  destaque?: boolean;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-2 rounded-2xl p-4 shadow-sm ring-1 sm:gap-3 sm:p-5 ${
        destaque ? 'bg-gradient-to-br from-marca-500 to-marca-700 text-white ring-marca-700/20' : 'bg-white ring-slate-900/5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={`text-sm font-medium ${destaque ? 'text-marca-50' : 'text-slate-500'}`}>{rotulo}</p>
        <span className={`grid size-8 shrink-0 place-items-center rounded-xl sm:size-9 ${destaque ? 'bg-white/15' : 'bg-marca-50 text-marca-600'}`}>
          <Icone className="size-5" aria-hidden />
        </span>
      </div>
      <p className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{valor}</p>
      <div className={destaque ? '[&_*]:!text-white [&>span>span]:!bg-white/20' : ''}>{rodape}</div>
    </div>
  );
}

/** Colunas por hora: hoje (cor da marca) e o mesmo dia da semana passada (cinza). */
function VendasPorHora({ dados }: { dados: Dashboard['porHora'] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const comVenda = dados.filter((h) => h.hojeCentavos > 0 || h.semanaPassadaCentavos > 0).map((h) => h.hora);
  const horaAgora = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  );
  const de = Math.min(11, ...comVenda, horaAgora);
  const ate = Math.max(23, ...comVenda);
  const horas = dados.filter((h) => h.hora >= de && h.hora <= ate);
  const maior = Math.max(...horas.map((h) => Math.max(h.hojeCentavos, h.semanaPassadaCentavos)), 0);
  // Escala com números redondos.
  const passo = (() => {
    const bruto = Math.max(maior, 100_00) / 4;
    const base = 10 ** Math.floor(Math.log10(bruto));
    return [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto)!;
  })();
  const topo = passo * 4;
  const L = 640;
  const A = 220;
  const esq = 56;
  const base = A - 24;
  const faixa = (L - esq) / horas.length;
  const barra = Math.min(12, (faixa - 6) / 2);
  const y = (v: number) => base - (v / topo) * (base - 8);
  const focada = foco === null ? null : horas.find((h) => h.hora === foco);

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: COR_HOJE }} aria-hidden /> Hoje
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: COR_SEMANA_PASSADA }} aria-hidden /> Mesmo dia da semana passada
        </span>
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <svg
          viewBox={`0 0 ${L} ${A}`}
          className="w-full min-w-[560px]"
          role="img"
          aria-label="Vendas por hora, hoje e no mesmo dia da semana passada"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <line x1={esq} x2={L} y1={y(passo * i)} y2={y(passo * i)} stroke="#e2e8f0" strokeWidth={1} />
              <text x={esq - 8} y={y(passo * i)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
                {reaisCurto(passo * i)}
              </text>
            </g>
          ))}
          {horas.map((h, i) => {
            const x = esq + i * faixa + faixa / 2;
            const coluna = (valor: number, dx: number, cor: string) => {
              if (valor <= 0) return null;
              const topoY = y(valor);
              const alt = base - topoY;
              const r = Math.min(4, alt);
              const x0 = x + dx;
              return (
                <path
                  d={`M${x0},${base} V${topoY + r} Q${x0},${topoY} ${x0 + r},${topoY} H${x0 + barra - r} Q${x0 + barra},${topoY} ${x0 + barra},${topoY + r} V${base} Z`}
                  fill={cor}
                />
              );
            };
            return (
              <g key={h.hora} onMouseEnter={() => setFoco(h.hora)} onMouseLeave={() => setFoco(null)}>
                {foco === h.hora && <rect x={x - faixa / 2} y={0} width={faixa} height={base} fill="#f1f5f9" rx={6} />}
                {coluna(h.semanaPassadaCentavos, -barra - 1, COR_SEMANA_PASSADA)}
                {coluna(h.hojeCentavos, 1, COR_HOJE)}
                {(i % 2 === 0 || horas.length <= 12) && (
                  <text x={x} y={A - 6} textAnchor="middle" className="fill-slate-500 text-[11px] tabular-nums">
                    {h.hora}h
                  </text>
                )}
                <rect x={x - faixa / 2} y={0} width={faixa} height={A} fill="transparent" />
              </g>
            );
          })}
          <line x1={esq} x2={L} y1={base} y2={base} stroke="#cbd5e1" strokeWidth={1} />
        </svg>
      </div>
      {focada && (
        <div
          className="pointer-events-none absolute top-8 z-10 w-52 -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
          style={{
            left: `${Math.min(85, Math.max(15, ((esq + (horas.indexOf(focada) + 0.5) * faixa) / L) * 100))}%`,
          }}
        >
          <p className="mb-1 font-semibold">
            {focada.hora}h às {focada.hora + 1}h
          </p>
          <p className="flex justify-between gap-3">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-sm" style={{ background: COR_HOJE }} /> Hoje
            </span>
            <span className="tabular-nums">{reais(focada.hojeCentavos)}</span>
          </p>
          <p className="flex justify-between gap-3">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-sm" style={{ background: COR_SEMANA_PASSADA }} /> Semana passada
            </span>
            <span className="tabular-nums">{reais(focada.semanaPassadaCentavos)}</span>
          </p>
        </div>
      )}
      <table className="sr-only">
        <caption>Vendas por hora</caption>
        <thead>
          <tr>
            <th>Hora</th>
            <th>Hoje</th>
            <th>Semana passada</th>
          </tr>
        </thead>
        <tbody>
          {horas.map((h) => (
            <tr key={h.hora}>
              <td>{h.hora}h</td>
              <td>{reais(h.hojeCentavos)}</td>
              <td>{reais(h.semanaPassadaCentavos)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Últimos 7 dias: uma série, colunas finas, valor do dia de hoje em destaque. */
function Semana({ dias, hoje }: { dias: Dashboard['ultimos7Dias']; hoje: string }) {
  const maior = Math.max(1, ...dias.map((d) => d.totalCentavos));
  const total = dias.reduce((s, d) => s + d.totalCentavos, 0);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-500">
        Total na semana: <span className="font-semibold text-slate-900">{reais(total)}</span>
      </p>
      <ul className="flex h-36 items-end gap-2">
        {dias.map((d) => (
          <li
            key={d.dia}
            className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            title={`${diaDaSemana(d.dia)}: ${reais(d.totalCentavos)} em ${d.vendas} vendas`}
          >
            <div
              className={`w-full max-w-6 rounded-t-[4px] ${d.dia === hoje ? 'bg-marca-500' : 'bg-marca-200 group-hover:bg-marca-300'}`}
              style={{
                height: `${Math.max(d.totalCentavos > 0 ? 3 : 0, (d.totalCentavos / maior) * 100)}%`,
              }}
            />
            <span className={`text-xs ${d.dia === hoje ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{diaDaSemana(d.dia)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MaisVendidos({ itens }: { itens: Dashboard['topProdutosHoje'] }) {
  if (itens.length === 0) return <Vazio texto="Nenhuma venda ainda hoje." />;
  const maior = Math.max(...itens.map((i) => i.totalCentavos));
  return (
    <ol className="flex flex-col gap-3.5">
      {itens.map((p, i) => (
        <li key={p.produto} className="flex items-center gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600">
            {i + 1}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium">{p.produto}</span>
              <span className="shrink-0 tabular-nums text-slate-600">
                {p.quantidade} un · <span className="font-semibold text-slate-900">{reais(p.totalCentavos)}</span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100">
              <div className="h-1.5 rounded-full bg-marca-500" style={{ width: `${(p.totalCentavos / maior) * 100}%` }} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Formas({ formas }: { formas: Dashboard['formasHoje'] }) {
  const total = formas.reduce((s, f) => s + f.totalCentavos, 0);
  if (total === 0) return <Vazio texto="Nenhum pagamento ainda hoje." />;
  const pct = (v: number) => Math.round((v / total) * 100);
  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex h-2 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={formas.map((f) => `${NOMES_FORMAS_PAGAMENTO[f.forma]} ${pct(f.totalCentavos)}%`).join(', ')}
      >
        {formas.map((f) => (
          <div
            key={f.forma}
            style={{
              width: `${(f.totalCentavos / total) * 100}%`,
              background: COR_FORMA[f.forma],
            }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-2.5">
        {formas.map((f) => (
          <li key={f.forma} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: COR_FORMA[f.forma] }} aria-hidden />
              {NOMES_FORMAS_PAGAMENTO[f.forma]}
            </span>
            <span className="tabular-nums text-slate-600">
              <span className="font-semibold text-slate-900">{reais(f.totalCentavos)}</span> · {pct(f.totalCentavos)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LinhaOperacao({
  icone: Icone,
  rotulo,
  valor,
  alerta = false,
}: {
  icone: LucideIcon;
  rotulo: string;
  valor: ReactNode;
  alerta?: boolean;
}) {
  return (
    <li className="flex items-center gap-3">
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-xl ${alerta ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}
      >
        <Icone className="size-[18px]" aria-hidden />
      </span>
      <span className="flex-1 text-sm text-slate-600">{rotulo}</span>
      <span className={`text-sm font-semibold tabular-nums ${alerta ? 'text-amber-800' : 'text-slate-900'}`}>{valor}</span>
    </li>
  );
}

function Operacao({ agora }: { agora: Dashboard['agora'] }) {
  const ocupacao = agora.mesasTotal ? Math.round((agora.mesasOcupadas / agora.mesasTotal) * 100) : 0;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-end justify-between">
          <p className="text-sm text-slate-600">Mesas ocupadas</p>
          <p className="text-sm text-slate-600">
            <span className="text-2xl font-semibold text-slate-900">{agora.mesasOcupadas}</span> de {agora.mesasTotal}
          </p>
        </div>
        <div
          className="h-2 rounded-full bg-marca-100"
          role="meter"
          aria-label="Ocupação das mesas"
          aria-valuenow={ocupacao}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-2 rounded-full bg-marca-500" style={{ width: `${ocupacao}%` }} />
        </div>
      </div>
      <ul className="flex flex-col gap-3">
        <LinhaOperacao icone={Receipt} rotulo="Comandas abertas" valor={agora.comandasAbertas} />
        <LinhaOperacao icone={Wallet} rotulo="Contas pedidas" valor={agora.contasPedidas} alerta={agora.contasPedidas > 0} />
        <LinhaOperacao icone={ChefHat} rotulo="Itens na cozinha" valor={agora.itensNaCozinha} />
        <LinhaOperacao
          icone={agora.itensAtrasados > 0 ? TriangleAlert : CircleCheck}
          rotulo="Atrasados (15 min ou mais)"
          valor={agora.itensAtrasados}
          alerta={agora.itensAtrasados > 0}
        />
        <LinhaOperacao
          icone={Clock}
          rotulo="Preparo médio hoje"
          valor={agora.preparoMedioMin === null ? '—' : `${agora.preparoMedioMin} min`}
        />
      </ul>
    </div>
  );
}

function Vazio({ texto }: { texto: string }) {
  return <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{texto}</p>;
}

function Carregando() {
  return (
    <div className="grid animate-pulse gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Carregando indicadores">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-36 rounded-2xl bg-slate-200/70" />
      ))}
      <div className="h-72 rounded-2xl bg-slate-200/70 sm:col-span-2 xl:col-span-3" />
      <div className="h-72 rounded-2xl bg-slate-200/70 sm:col-span-2 xl:col-span-1" />
    </div>
  );
}

function saudacao() {
  const hora = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  );
  return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Painel do dono e do gerente. */
export function PainelGestor({ usuario }: { usuario: UsuarioLogado }) {
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null);

  const carregar = useCallback(() => {
    chamarApi<Dashboard>('/dashboard')
      .then((d) => {
        setDados(d);
        setErro(null);
        setAtualizadoEm(new Date());
      })
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar os indicadores.'));
  }, []);

  useEffect(() => {
    carregar();
    const id = setInterval(carregar, ATUALIZAR_A_CADA_MS);
    return () => clearInterval(id);
  }, [carregar]);

  const dataExtenso = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
  const dataHoje = dataExtenso.charAt(0).toUpperCase() + dataExtenso.slice(1);

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-marca-700">{dataHoje}</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Olá, {usuario.nome}</h1>
          <p className="text-sm text-slate-500">{saudacao()}! Este é o resumo do seu restaurante hoje.</p>
        </div>
        {atualizadoEm && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="size-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
            Atualizado às{' '}
            {atualizadoEm.toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        )}
      </header>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {!dados && !erro && <Carregando />}

      {dados && (
        <>
          <section aria-label="Indicadores de hoje" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*:first-child]:col-span-2 [&>*:last-child]:col-span-2 sm:[&>*]:col-span-1">
            <Indicador
              destaque
              rotulo="Faturamento hoje"
              valor={reais(dados.vendasHoje.totalCentavos)}
              icone={Banknote}
              rodape={<Variacao atual={dados.vendasHoje.totalCentavos} anterior={dados.vendasSemanaPassada.totalCentavos} />}
            />
            <Indicador
              rotulo="Vendas"
              valor={String(dados.vendasHoje.vendas)}
              icone={ShoppingBag}
              rodape={<Variacao atual={dados.vendasHoje.vendas} anterior={dados.vendasSemanaPassada.vendas} />}
            />
            <Indicador
              rotulo="Ticket médio"
              valor={reais(dados.vendasHoje.ticketMedioCentavos)}
              icone={Receipt}
              rodape={<Variacao atual={dados.vendasHoje.ticketMedioCentavos} anterior={dados.vendasSemanaPassada.ticketMedioCentavos} />}
            />
            <Indicador
              rotulo="Em aberto agora"
              valor={reais(dados.agora.valorEmAbertoCentavos)}
              icone={Flame}
              rodape={
                <span className="text-xs text-slate-500">
                  {dados.agora.comandasAbertas} {dados.agora.comandasAbertas === 1 ? 'comanda aberta' : 'comandas abertas'}
                </span>
              }
            />
          </section>

          <div className="grid gap-4 xl:grid-cols-3">
            <Cartao titulo="Vendas por hora" className="xl:col-span-2">
              <VendasPorHora dados={dados.porHora} />
            </Cartao>
            <Cartao
              titulo="Operação agora"
              acao={
                <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden /> ao vivo
                </span>
              }
            >
              <Operacao agora={dados.agora} />
            </Cartao>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <Cartao titulo="Mais vendidos hoje">
              <MaisVendidos itens={dados.topProdutosHoje} />
            </Cartao>
            <Cartao titulo="Formas de pagamento hoje">
              <Formas formas={dados.formasHoje} />
            </Cartao>
            <Cartao titulo="Últimos 7 dias" className="lg:col-span-2 xl:col-span-1">
              <Semana dias={dados.ultimos7Dias} hoje={dados.hoje} />
            </Cartao>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Cartao titulo="Caixa">
              {dados.caixa.aberto ? (
                <div className="flex items-center gap-4">
                  <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <Wallet className="size-6" aria-hidden />
                  </span>
                  <div>
                    <p className="text-sm text-slate-600">
                      Aberto por <span className="font-medium text-slate-900">{dados.caixa.abertoPor}</span>
                    </p>
                    <p className="text-xl font-semibold">{reais(dados.caixa.dinheiroNaGavetaCentavos ?? 0)}</p>
                    <p className="text-xs text-slate-500">em dinheiro na gaveta</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
                    <Wallet className="size-6" aria-hidden />
                  </span>
                  <p className="text-sm text-slate-600">O caixa está fechado.</p>
                </div>
              )}
            </Cartao>
            <Cartao titulo="Insumos acabando">
              {dados.estoqueBaixo.total === 0 ? (
                <div className="flex items-center gap-3 text-sm text-slate-600">
                  <CircleCheck className="size-5 text-emerald-600" aria-hidden /> Nenhum insumo abaixo do mínimo.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="flex items-center gap-2 text-sm text-amber-800">
                    <PackageX className="size-5" aria-hidden />
                    {dados.estoqueBaixo.total} {dados.estoqueBaixo.total === 1 ? 'insumo abaixo' : 'insumos abaixo'} do mínimo
                  </p>
                  <ul className="flex flex-wrap gap-2">
                    {dados.estoqueBaixo.insumos.map((i) => (
                      <li key={i.id} className="rounded-full bg-amber-50 px-3 py-1 text-sm text-amber-900 ring-1 ring-amber-200">
                        {i.nome}
                      </li>
                    ))}
                    {dados.estoqueBaixo.total > dados.estoqueBaixo.insumos.length && (
                      <li className="px-1 py-1 text-sm text-slate-500">
                        e mais {dados.estoqueBaixo.total - dados.estoqueBaixo.insumos.length}
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </Cartao>
          </div>
        </>
      )}
    </main>
  );
}
