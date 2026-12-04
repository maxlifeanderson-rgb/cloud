import { z } from 'zod';
import type { Perfil } from './perfis';

export const PERFIS_COZINHA: Perfil[] = ['dono', 'gerente', 'cozinha'];

/** Mudanças de status permitidas a partir de cada status. */
export const PROXIMO_STATUS = {
  novo: 'em_preparo',
  em_preparo: 'pronto',
  pronto: 'entregue',
} as const;

export const mudarStatusItensSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1).max(100),
  status: z.enum(['em_preparo', 'pronto', 'entregue']),
});
export type MudarStatusItens = z.infer<typeof mudarStatusItensSchema>;

export const setorFiltroSchema = z.enum(['cozinha', 'bar', 'todos']).default('todos');

export interface ItemFila {
  id: string;
  nomeProduto: string;
  quantidade: number;
  adicionais: string[];
  observacao: string | null;
  status: 'novo' | 'em_preparo' | 'pronto';
  setorPreparo: 'cozinha' | 'bar' | 'nenhum';
}

/** Um envio do garçom: os itens de uma comanda mandados juntos. */
export interface PedidoFila {
  chave: string;
  comandaId: string;
  comandaNumero: number;
  mesaNumero: number | null;
  garcom: string;
  enviadoEm: string;
  itens: ItemFila[];
}

/** Evento enviado por WebSocket quando a fila muda. */
export const EVENTO_FILA_MUDOU = 'fila:mudou';
