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
export const LISTA_AREAS = Object.keys(AREAS) as Area[];
export const areaSchema = z.enum(LISTA_AREAS as [Area, ...Area[]]);

/** O que cada área libera, para explicar ao dono na tela de perfis. */
export const DESCRICOES_AREAS: Record<Area, string> = {
  comandas: 'Abrir mesas, lançar e enviar pedidos',
  cozinha: 'Ver e preparar os pedidos',
  caixa: 'Cobrar contas, sangria e fechamento',
  cardapio: 'Cadastrar produtos e preços',
  estoque: 'Insumos, entradas e ficha técnica',
  relatorios: 'Painel, vendas e caixas',
  usuarios: 'Ver e cadastrar a equipe',
  restaurante: 'Ver os dados da empresa (só o dono altera)',
};

/** Perfis que o dono pode configurar (o dono sempre vê tudo). */
export const PERFIS_CONFIGURAVEIS = ['gerente', 'caixa', 'garcom', 'cozinha'] as const;
export type PerfilConfiguravel = (typeof PERFIS_CONFIGURAVEIS)[number];

/** Áreas que o perfil tem quando o dono ainda não mudou nada. */
export function areasPadrao(perfil: Perfil): Area[] {
  return LISTA_AREAS.filter((area) => (AREAS[area].perfis as readonly Perfil[]).includes(perfil));
}

/** Áreas valendo para o perfil: dono vê tudo; os outros, o que o dono salvou (ou o padrão). */
export function areasDoPerfil(perfil: Perfil, salvas?: readonly string[] | null): Area[] {
  if (perfil === 'dono') return [...LISTA_AREAS];
  if (!salvas) return areasPadrao(perfil);
  return LISTA_AREAS.filter((a) => salvas.includes(a));
}

/** Padrão do sistema (sem mudanças do dono). Use `usuario.areas` para o que vale de verdade. */
export function podeAcessar(perfil: Perfil, area: Area): boolean {
  return areasPadrao(perfil).includes(area);
}

export const perfisAcessoSchema = z.object({
  gerente: z.array(areaSchema).max(LISTA_AREAS.length),
  caixa: z.array(areaSchema).max(LISTA_AREAS.length),
  garcom: z.array(areaSchema).max(LISTA_AREAS.length),
  cozinha: z.array(areaSchema).max(LISTA_AREAS.length),
});
/** Áreas de cada perfil configurável. */
export type PerfisAcesso = z.infer<typeof perfisAcessoSchema>;
