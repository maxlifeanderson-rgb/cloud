import { z } from 'zod';

export const SETORES_PREPARO = ['cozinha', 'bar', 'nenhum'] as const;
export const NOMES_SETORES: Record<(typeof SETORES_PREPARO)[number], string> = {
  cozinha: 'Cozinha',
  bar: 'Bar',
  nenhum: 'Não precisa de preparo',
};

const digitos = (qtd: number, nome: string) =>
  z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v === '' || v.length === qtd, `${nome} precisa ter ${qtd} dígitos`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const centavos = z.number().int('Valor inválido').min(0, 'O preço não pode ser negativo');

export const categoriaEntradaSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da categoria').max(80),
  ordem: z.number().int().optional(),
});
export type CategoriaEntrada = z.infer<typeof categoriaEntradaSchema>;

export const adicionalEntradaSchema = z.object({
  /** Presente ao editar um adicional que já existe. */
  id: z.string().uuid().optional(),
  nome: z.string().trim().min(1, 'Informe o nome do adicional').max(80),
  precoCentavos: centavos,
  disponivel: z.boolean().default(true),
});

export const grupoAdicionalEntradaSchema = z
  .object({
    id: z.string().uuid().optional(),
    nome: z.string().trim().min(1, 'Informe o nome do grupo de adicionais').max(80),
    minimo: z.number().int().min(0),
    maximo: z.number().int().min(1, 'O máximo precisa ser pelo menos 1'),
    adicionais: z.array(adicionalEntradaSchema).min(1, 'Cada grupo precisa de pelo menos um adicional'),
  })
  .refine((g) => g.minimo <= g.maximo, { message: 'O mínimo não pode ser maior que o máximo', path: ['minimo'] });

export const produtoEntradaSchema = z.object({
  categoriaId: z.string().uuid('Escolha a categoria'),
  nome: z.string().trim().min(1, 'Informe o nome do produto').max(120),
  descricao: z
    .string()
    .trim()
    .max(500)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  precoCentavos: centavos,
  disponivel: z.boolean().default(true),
  setorPreparo: z.enum(SETORES_PREPARO).default('cozinha'),
  unidade: z.string().trim().min(1).max(6).default('UN'),
  ncm: digitos(8, 'NCM'),
  cfop: digitos(4, 'CFOP'),
  cest: digitos(7, 'CEST'),
  gruposAdicionais: z.array(grupoAdicionalEntradaSchema).default([]),
});
export type ProdutoEntrada = z.input<typeof produtoEntradaSchema>;
export type ProdutoEntradaValidada = z.output<typeof produtoEntradaSchema>;

export const disponibilidadeSchema = z.object({ disponivel: z.boolean() });

// ---- Respostas ----

export interface AdicionalCardapio {
  id: string;
  nome: string;
  precoCentavos: number;
  disponivel: boolean;
}

export interface GrupoAdicionalCardapio {
  id: string;
  nome: string;
  minimo: number;
  maximo: number;
  adicionais: AdicionalCardapio[];
}

export interface ProdutoCardapio {
  id: string;
  categoriaId: string;
  nome: string;
  descricao: string | null;
  precoCentavos: number;
  disponivel: boolean;
  setorPreparo: (typeof SETORES_PREPARO)[number];
  unidade: string;
  ncm: string | null;
  cfop: string | null;
  cest: string | null;
  gruposAdicionais: GrupoAdicionalCardapio[];
}

export interface CategoriaCardapio {
  id: string;
  nome: string;
  ordem: number;
  produtos: ProdutoCardapio[];
}

/** Produto sem NCM ou CFOP ainda não pode sair em NFC-e. */
export function fiscalPendente(p: Pick<ProdutoCardapio, 'ncm' | 'cfop'>): boolean {
  return !p.ncm || !p.cfop;
}
