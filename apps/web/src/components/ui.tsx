import Link from 'next/link';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export function Cabecalho({ titulo, voltarPara = '/painel' }: { titulo: string; voltarPara?: string }) {
  return (
    <header className="flex items-center gap-3">
      <Link href={voltarPara} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" aria-label="Voltar">
        ← Voltar
      </Link>
      <h1 className="text-xl font-bold">{titulo}</h1>
    </header>
  );
}

export function Campo({
  rotulo,
  erro,
  ...props
}: { rotulo: string; erro?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-sm font-medium">{rotulo}</span>
      <input
        {...props}
        className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-3 text-base disabled:bg-slate-100"
      />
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
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-sm font-medium">{rotulo}</span>
      <select {...props} className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-3 text-base">
        {children}
      </select>
    </label>
  );
}

export function Aviso({ tipo, children }: { tipo: 'erro' | 'sucesso'; children: ReactNode }) {
  const cores = tipo === 'erro' ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800';
  return <p className={`rounded-lg px-3 py-2 text-sm ${cores}`}>{children}</p>;
}

export function Botao({ children, ...props }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-60"
    >
      {children}
    </button>
  );
}
