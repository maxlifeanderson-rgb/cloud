import { z } from 'zod';

/** Perfis de acesso do sistema. */
export const PERFIS = ['dono', 'gerente', 'caixa', 'garcom', 'cozinha'] as const;
export const perfilSchema = z.enum(PERFIS);
export type Perfil = z.infer<typeof perfilSchema>;

export const NOMES_PERFIS: Record<Perfil, string> = {
  dono: 'Dono',
  gerente: 'Gerente',
  caixa: 'Caixa',
  garcom: 'Garçom',
  cozinha: 'Cozinha',
};
