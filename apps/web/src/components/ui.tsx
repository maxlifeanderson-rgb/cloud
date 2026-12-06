import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export function Cabecalho({ titulo, voltarPara = '/painel' }: { titulo: string; voltarPara?: string }) {
  return (
    <header className="flex items-center gap-3">
      <Link
        href={voltarPara}
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50 hover:text-slate-900"
        aria-label="Voltar"
      >
        <ArrowLeft className="size-5" aria-hidden />
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
    </header>
  );
}

const CLASSE_CAMPO =
  'w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base shadow-sm transition focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none disabled:bg-slate-100';

export function Campo({
  rotulo,
  erro,
  ...props
}: { rotulo: string; erro?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium text-slate-700">{rotulo}</span>
      <input {...props} className={CLASSE_CAMPO} />
      {erro && <span className="text-sm text-red-700">{erro}</span>}
    </label>
  );
}

export function Selecao({
  rotulo,
  children,
  ...props
}: { rotulo: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium text-slate-700">{rotulo}</span>
      <select {...props} className={CLASSE_CAMPO}>
        {children}
      </select>
    </label>
  );
}

export function Aviso({ tipo, children }: { tipo: 'erro' | 'sucesso'; children: ReactNode }) {
  const cores = tipo === 'erro' ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-emerald-50 text-emerald-800 ring-emerald-200';
  return <p className={`rounded-xl px-3 py-2.5 text-sm ring-1 ${cores}`}>{children}</p>;
}

export function Botao({ children, ...props }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="rounded-xl bg-marca-600 px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-marca-700 disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/** Caixa branca padrão das telas. */
export function Cartao({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5 ${className}`}>{children}</section>;
}
