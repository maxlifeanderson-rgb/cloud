import { z } from 'zod';
import type { Perfil } from './perfis';

export const STATUS_ITEM = ['pendente', 'novo', 'em_preparo', 'pronto', 'entregue', 'cancelado'] as const;
export type StatusItem = (typeof STATUS_ITEM)[number];
export const NOMES_STATUS_ITEM: Record<StatusItem, string> = {
  pendente: 'Não enviado',
  novo: 'Na fila',
  em_preparo: 'Em preparo',
  pronto: 'Pronto',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

export const STATUS_COMANDA = ['aberta', 'conta_pedida', 'fechada', 'cancelada', 'juntada'] as const;
export type StatusComanda = (typeof STATUS_COMANDA)[number];
export const NOMES_STATUS_COMANDA: Record<StatusComanda, string> = {
  aberta: 'Aberta',
  conta_pedida: 'Conta pedida',
  fechada: 'Fechada',
  cancelada: 'Cancelada',
  juntada: 'Juntada a outra',
};

/** Quem pode lançar e mexer em comandas. */
export const PERFIS_COMANDA: Perfil[] = ['dono', 'gerente', 'caixa', 'garcom'];
/** Quem pode cancelar item que a cozinha já começou a preparar, e reabrir conta. */
export const PERFIS_SUPERVISAO: Perfil[] = ['dono', 'gerente', 'caixa'];

export const mesaEntradaSchema = z.object({
  numero: z.number().int().min(1, 'Número da mesa precisa ser maior que zero').max(9999),
});

export const abrirComandaSchema = z.object({
  mesaId: z.string().uuid().nullable().optional(),
  nomeCliente: z
    .string()
    .trim()
    .max(80)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  /** Balcão: cliente vai levar (false = come no local). */
  paraViagem: z.boolean().optional(),
});
export type AbrirComanda = z.infer<typeof abrirComandaSchema>;

export const lancarItemSchema = z.object({
  produtoId: z.string().uuid(),
  quantidade: z.number().int().min(1, 'Quantidade mínima é 1').max(99),
  observacao: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  adicionais: z.array(z.string().uuid()).max(30).default([]),
});
export type LancarItem = z.input<typeof lancarItemSchema>;

export const cancelarItemSchema = z.object({
  motivo: z.string().trim().min(3, 'Informe o motivo do cancelamento').max(200),
});

export const transferirComandaSchema = z.object({ mesaId: z.string().uuid().nullable() });
export const juntarComandaSchema = z.object({ comandaOrigemId: z.string().uuid() });

// ---- Respostas ----

export interface ItemComandaResposta {
  id: string;
  produtoId: string;
  nomeProduto: string;
  quantidade: number;
  precoUnitCentavos: number;
  adicionais: { id: string; nome: string; precoCentavos: number }[];
  observacao: string | null;
  status: StatusItem;
  setorPreparo: 'cozinha' | 'bar' | 'nenhum';
  totalCentavos: number;
  lancadoPor: string;
  criadoEm: string;
}

export interface ComandaResumo {
  id: string;
  numero: number;
  mesa: { id: string; numero: number } | null;
  nomeCliente: string | null;
  /** Senha do dia (só pedidos de balcão). */
  senha: number | null;
  paraViagem: boolean;
  garcom: { id: string; nome: string };
  status: StatusComanda;
  abertaEm: string;
  totalCentavos: number;
  itensPendentes: number;
}

export interface ComandaDetalhe extends ComandaResumo {
  itens: ItemComandaResposta[];
}

export interface MesaResposta {
  id: string;
  numero: number;
  comandas: { id: string; numero: number; status: StatusComanda; totalCentavos: number }[];
}

/** Valor de um item: (preço do produto + adicionais) × quantidade. Itens cancelados valem zero. */
export function totalItemCentavos(item: {
  precoUnitCentavos: number;
  quantidade: number;
  status: StatusItem;
  adicionais: { precoCentavos: number }[];
}): number {
  if (item.status === 'cancelado') return 0;
  const adicionais = item.adicionais.reduce((soma, a) => soma + a.precoCentavos, 0);
  return (item.precoUnitCentavos + adicionais) * item.quantidade;
}
