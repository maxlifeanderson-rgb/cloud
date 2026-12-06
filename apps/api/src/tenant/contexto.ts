import { AsyncLocalStorage } from 'node:async_hooks';
import type { Area, Perfil } from '@erp/shared';

/** Dados de quem está fazendo a requisição atual. Preenchido pelo login (parte 3). */
export interface ContextoRequisicao {
  restauranteId?: string;
  usuarioId?: string;
  perfil?: Perfil;
  sessaoId?: string;
  /** Áreas que o usuário pode abrir (perfis de acesso do restaurante). */
  areas?: Area[];
}

export const contextoRequisicao = new AsyncLocalStorage<ContextoRequisicao>();

export function contextoAtual(): ContextoRequisicao | undefined {
  return contextoRequisicao.getStore();
}
