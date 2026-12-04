import { z } from 'zod';

/** Dinheiro é sempre guardado em centavos (número inteiro). Nunca use float. */
export const centavosSchema = z.number().int();
export type Centavos = number;

const formatadorReal = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 1234 -> "R$ 12,34" */
export function formatarReais(centavos: Centavos): string {
  if (!Number.isInteger(centavos)) {
    throw new Error('Valor em centavos precisa ser inteiro');
  }
  // Intl usa espaço não separável entre "R$" e o número; trocamos por espaço normal.
  return formatadorReal.format(centavos / 100).replace(/\u00a0/g, ' ');
}

/** "12,34" ou "R$ 1.234,50" -> centavos inteiros. Retorna null se inválido. */
export function reaisParaCentavos(texto: string): Centavos | null {
  const limpo = texto.replace(/R\$/g, '').replace(/\s/g, '').trim();
  if (!/^-?\d{1,3}(\.?\d{3})*(,\d{1,2})?$/.test(limpo)) return null;
  const negativo = limpo.startsWith('-');
  const [inteiro, decimal = ''] = limpo.replace('-', '').replace(/\./g, '').split(',');
  const centavos = Number(inteiro) * 100 + Number(decimal.padEnd(2, '0'));
  return negativo ? -centavos : centavos;
}

/** Date -> "dd/mm/aaaa" no fuso de São Paulo por padrão. */
export function formatarData(data: Date, fusoHorario = 'America/Sao_Paulo'): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: fusoHorario,
  }).format(data);
}
