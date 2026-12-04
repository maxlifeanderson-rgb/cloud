import { SetMetadata } from '@nestjs/common';
import type { Perfil } from '@erp/shared';

export const CHAVE_PUBLICA = 'rotaPublica';
export const CHAVE_PERFIS = 'perfisPermitidos';

/** Rota aberta, sem login (ex.: /saude, /auth/login). */
export const Publica = () => SetMetadata(CHAVE_PUBLICA, true);

/**
 * Perfis que podem usar a rota. Toda rota que não é @Publica() precisa declarar isso;
 * rota sem declaração é bloqueada (regra de segurança: nada fica aberto por esquecimento).
 */
export const Perfis = (...perfis: Perfil[]) => SetMetadata(CHAVE_PERFIS, perfis);

/** Atalho para "qualquer usuário logado". */
export const TodosOsPerfis = () => Perfis('dono', 'gerente', 'caixa', 'garcom', 'cozinha');
