import { z } from 'zod';
import type { Perfil } from './perfis';

/** Quem opera o caixa. */
export const PERFIS_CAIXA: Perfil[] = ['dono', 'gerente', 'caixa'];

export const FORMAS_PAGAMENTO = ['dinheiro', 'cartao_credito', 'cartao_debito', 'pix_manual'] as const;
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number];
export const NOMES_FORMAS_PAGAMENTO: Record<FormaPagamento, string> = {
  dinheiro: 'Dinheiro',
  cartao_credito: 'Crédito',
  cartao_debito: 'Débito',
  pix_manual: 'Pix',
};

/** Taxa de serviço opcional (os 10% do garçom). */
export const TAXA_SERVICO_PERCENTUAL = 10;

const centavos = (mensagem: string) => z.number().int(mensagem).min(0, mensagem).max(100_000_000, 'Valor alto demais');
const centavosPositivo = (mensagem: string) => z.number().int(mensagem).min(1, mensagem).max(100_000_000, 'Valor alto demais');

export const abrirCaixaSchema = z.object({
  valorInicialCentavos: centavos('Informe o troco inicial (pode ser zero)'),
});

export const movimentoCaixaSchema = z.object({
  tipo: z.enum(['sangria', 'suprimento']),
  valorCentavos: centavosPositivo('Informe um valor maior que zero'),
  motivo: z.string().trim().min(3, 'Informe o motivo').max(200),
});
export type MovimentoCaixaEntrada = z.infer<typeof movimentoCaixaSchema>;

export const fecharCaixaSchema = z.object({
  valorContadoCentavos: centavos('Informe o dinheiro contado na gaveta'),
  observacao: z
    .string()
    .trim()
    .max(300)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
});
export type FecharCaixa = z.infer<typeof fecharCaixaSchema>;

export const pagamentoSchema = z
  .object({
    forma: z.enum(FORMAS_PAGAMENTO),
    valorCentavos: centavosPositivo('Valor do pagamento precisa ser maior que zero'),
    /** Só dinheiro: quanto o cliente entregou (para calcular o troco). */
    recebidoCentavos: centavos('Valor recebido inválido').nullable().optional(),
  })
  .refine((p) => p.forma === 'dinheiro' || p.recebidoCentavos == null || p.recebidoCentavos === p.valorCentavos, {
    message: 'Só pagamento em dinheiro tem troco',
  })
  .refine((p) => p.recebidoCentavos == null || p.recebidoCentavos >= p.valorCentavos, {
    message: 'Valor recebido é menor que o pagamento',
  });
export type PagamentoEntrada = z.infer<typeof pagamentoSchema>;

export const fecharComandaSchema = z.object({
  taxaServico: z.boolean(),
  descontoCentavos: centavos('Desconto inválido').default(0),
  pagamentos: z.array(pagamentoSchema).min(1, 'Informe como o cliente pagou').max(20),
});
export type FecharComanda = z.input<typeof fecharComandaSchema>;

/** Conta de uma comanda: subtotal + taxa de serviço - desconto. Tudo em centavos. */
export function calcularConta(subtotalCentavos: number, taxaServico: boolean, descontoCentavos = 0) {
  const taxaServicoCentavos = taxaServico ? Math.round((subtotalCentavos * TAXA_SERVICO_PERCENTUAL) / 100) : 0;
  const totalCentavos = subtotalCentavos + taxaServicoCentavos - descontoCentavos;
  return { subtotalCentavos, taxaServicoCentavos, descontoCentavos, totalCentavos };
}

/** Divide um valor em partes iguais; os centavos que sobram vão nas primeiras partes. */
export function dividirIgual(totalCentavos: number, partes: number): number[] {
  const n = Math.max(1, Math.floor(partes));
  const base = Math.floor(totalCentavos / n);
  const resto = totalCentavos - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

/** Troco de um pagamento em dinheiro. */
export function trocoCentavos(p: { forma: FormaPagamento; valorCentavos: number; recebidoCentavos?: number | null }) {
  return p.forma === 'dinheiro' && p.recebidoCentavos != null ? p.recebidoCentavos - p.valorCentavos : 0;
}

// ---- Respostas ----

export interface ResumoCaixa {
  id: string;
  abertoPor: string;
  abertoEm: string;
  fechadoPor: string | null;
  fechadoEm: string | null;
  valorInicialCentavos: number;
  suprimentosCentavos: number;
  sangriasCentavos: number;
  /** Total recebido por forma (já sem o troco). */
  porForma: Record<FormaPagamento, number>;
  vendas: number;
  totalVendasCentavos: number;
  taxaServicoCentavos: number;
  descontosCentavos: number;
  /** Dinheiro que deveria estar na gaveta. */
  dinheiroEsperadoCentavos: number;
  valorContadoCentavos: number | null;
  /** Contado - esperado (negativo = faltou). */
  diferencaCentavos: number | null;
  observacaoFechamento: string | null;
  movimentos: { id: string; tipo: 'sangria' | 'suprimento'; valorCentavos: number; motivo: string; usuario: string; criadoEm: string }[];
}

export interface VendaResposta {
  id: string;
  comandaId: string;
  comandaNumero: number;
  subtotalCentavos: number;
  taxaServicoCentavos: number;
  descontoCentavos: number;
  totalCentavos: number;
  trocoCentavos: number;
  pagamentos: { forma: FormaPagamento; valorCentavos: number; recebidoCentavos: number | null; trocoCentavos: number }[];
  criadoEm: string;
}
