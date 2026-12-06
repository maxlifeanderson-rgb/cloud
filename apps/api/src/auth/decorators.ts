import { SetMetadata } from '@nestjs/common';
import type { Area, Perfil } from '@erp/shared';

export const CHAVE_PUBLICA = 'rotaPublica';
export const CHAVE_PERFIS = 'perfisPermitidos';
export const CHAVE_AREAS = 'areasPermitidas';

/** Rota aberta, sem login (ex.: /saude, /auth/login). */
export const Publica = () => SetMetadata(CHAVE_PUBLICA, true);

/**
 * Áreas que liberam a rota: entra quem tem pelo menos uma delas nos perfis de acesso do
 * restaurante (o dono escolhe; o dono sempre entra). É o jeito normal de proteger uma rota.
 */
export const Areas = (...areas: Area[]) => SetMetadata(CHAVE_AREAS, areas);

/**
 * Perfis fixos que podem usar a rota (regras que o dono não muda, ex.: só o dono altera a empresa).
 * Toda rota que não é @Publica() precisa de @Areas() ou @Perfis(); se tiver os dois, valem os dois. Toda rota que não é @Publica() precisa declarar isso;
 * rota sem declaração é bloqueada (regra de segurança: nada fica aberto por esquecimento).
 */
export const Perfis = (...perfis: Perfil[]) => SetMetadata(CHAVE_PERFIS, perfis);

/** Atalho para "qualquer usuário logado". */
export const TodosOsPerfis = () => Perfis('dono', 'gerente', 'caixa', 'garcom', 'cozinha');
