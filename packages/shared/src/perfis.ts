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

/** Áreas do sistema e quais perfis podem entrar em cada uma. */
export const AREAS = {
  comandas: { nome: 'Comandas', perfis: ['dono', 'gerente', 'caixa', 'garcom'] },
  cozinha: { nome: 'Cozinha', perfis: ['dono', 'gerente', 'cozinha'] },
  caixa: { nome: 'Caixa (PDV)', perfis: ['dono', 'gerente', 'caixa'] },
  cardapio: { nome: 'Cardápio', perfis: ['dono', 'gerente'] },
  estoque: { nome: 'Estoque', perfis: ['dono', 'gerente'] },
  relatorios: { nome: 'Relatórios', perfis: ['dono', 'gerente'] },
  usuarios: { nome: 'Usuários', perfis: ['dono', 'gerente'] },
  restaurante: { nome: 'Dados do restaurante', perfis: ['dono', 'gerente'] }, // gerente só vê
} as const satisfies Record<string, { nome: string; perfis: readonly Perfil[] }>;

export type Area = keyof typeof AREAS;

export function podeAcessar(perfil: Perfil, area: Area): boolean {
  return (AREAS[area].perfis as readonly Perfil[]).includes(perfil);
}
