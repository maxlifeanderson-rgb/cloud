'use client';

import { formatarReais, reaisParaCentavos } from '@erp/shared';
import type { InputHTMLAttributes } from 'react';

/** Converte centavos para o texto do campo ("12,50"). */
export const centavosParaTexto = (centavos: number) => formatarReais(centavos).replace(/^R\$\s/, '');

/** Lê o texto do campo; vazio vale zero. Devolve null se não for um valor válido. */
export const textoParaCentavos = (texto: string) => (texto.trim() === '' ? 0 : reaisParaCentavos(texto));

/** Campo de valor em reais, com teclado numérico no celular. */
export function CampoReais({
  rotulo,
  valor,
  aoMudar,
  ...props
}: { rotulo: string; valor: string; aoMudar: (texto: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-sm font-medium">{rotulo}</span>
      <div className="flex items-center rounded-lg border border-slate-300 bg-white">
        <span className="pl-3 text-slate-500">R$</span>
        <input
          {...props}
          inputMode="decimal"
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          placeholder="0,00"
          className="w-full min-w-0 rounded-lg px-2 py-3 text-base outline-none"
        />
      </div>
    </label>
  );
}

/** "14:35" no fuso de São Paulo. */
export function formatarHora(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
}
