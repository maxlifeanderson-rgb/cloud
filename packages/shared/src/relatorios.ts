import { z } from 'zod';
import type { FormaPagamento } from './pdv';

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato aaaa-mm-dd');

/** Período do relatório, em dias do fuso do restaurante (as duas pontas entram). */
export const periodoSchema = z
  .object({ de: dataIso, ate: dataIso })
  .refine((p) => p.de <= p.ate, { message: 'A data inicial é depois da final' })
  .refine((p) => (Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000 <= 366, { message: 'Escolha um período de até 1 ano' });
export type Periodo = z.infer<typeof periodoSchema>;

export interface RelatorioVendas {
  periodo: Periodo;
  totais: {
    vendas: number;
    totalCentavos: number;
    ticketMedioCentavos: number;
    taxaServicoCentavos: number;
    descontoCentavos: number;
  };
  porDia: { dia: string; vendas: number; totalCentavos: number }[];
  /** Valor dos itens (preço + adicionais), sem taxa de serviço e sem desconto. */
  porProduto: { produtoId: string; produto: string; quantidade: number; totalCentavos: number }[];
  porGarcom: { garcomId: string; garcom: string; vendas: number; totalCentavos: number; taxaServicoCentavos: number }[];
  porForma: { forma: FormaPagamento; pagamentos: number; totalCentavos: number }[];
}

export interface CaixaDoPeriodo {
  id: string;
  abertoEm: string;
  fechadoEm: string | null;
  abertoPor: string;
  fechadoPor: string | null;
  vendas: number;
  totalVendasCentavos: number;
  /** Contado - esperado no fechamento (null se ainda aberto). */
  diferencaCentavos: number | null;
}

/** "2026-12-04" -> "04/12/2026" sem passar por fuso. */
export function formatarDiaIso(dia: string): string {
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}
