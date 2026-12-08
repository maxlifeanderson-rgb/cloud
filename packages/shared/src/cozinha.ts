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
  senha: number | null;
  nomeCliente: string | null;
  garcom: string;
  enviadoEm: string;
  itens: ItemFila[];
}

/** Evento enviado por WebSocket quando a fila muda. */
export const EVENTO_FILA_MUDOU = 'fila:mudou';

/** A senha volta a 1 depois desta (e também todo dia). */
export const SENHA_MAXIMA = 999;

/** Próxima senha do dia a partir da última dada (null = primeira do dia). */
export function proximaSenha(ultima: number | null | undefined): number {
  if (!ultima || ultima >= SENHA_MAXIMA) return 1;
  return ultima + 1;
}

/** Só o primeiro nome, para mostrar no letreiro sem expor o nome inteiro do cliente. */
export function primeiroNome(nome: string | null | undefined): string | null {
  const primeiro = nome?.trim().split(/\s+/)[0];
  return primeiro ? primeiro : null;
}

/** Um pedido de balcão no painel de senhas. */
export interface SenhaPainel {
  comandaId: string;
  senha: number;
  nomeCliente: string | null;
  paraViagem: boolean;
  /** preparando: ainda tem item na cozinha/bar. pronta: tudo pronto, esperando o cliente retirar. */
  etapa: 'preparando' | 'pronta';
  abertaEm: string;
  prontaEm: string | null;
  chamadaEm: string | null;
  itens: { nome: string; quantidade: number; status: 'pendente' | 'novo' | 'em_preparo' | 'pronto' | 'entregue' }[];
}

export interface PainelSenhas {
  preparando: SenhaPainel[];
  prontas: SenhaPainel[];
}
