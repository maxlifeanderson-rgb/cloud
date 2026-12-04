import { z } from 'zod';

export const UNIDADES_INSUMO = ['un', 'kg', 'g', 'l', 'ml'] as const;
export type UnidadeInsumo = (typeof UNIDADES_INSUMO)[number];
export const NOMES_UNIDADES: Record<UnidadeInsumo, string> = {
  un: 'unidade',
  kg: 'quilo (kg)',
  g: 'grama (g)',
  l: 'litro (l)',
  ml: 'mililitro (ml)',
};

/**
 * Quantidades de estoque trafegam como texto decimal com ponto e até 3 casas ("1.250"),
 * para nunca passar por float. Na tela o usuário digita com vírgula.
 */
export const quantidadeTextoSchema = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,3})?$/, 'Quantidade inválida (até 3 casas decimais)');

/** "1,5" ou "1.5" -> "1.5". Devolve null se não for um número válido com até 3 casas. */
export function normalizarQuantidade(texto: string): string | null {
  const limpo = texto.trim().replace(',', '.');
  return /^\d{1,10}(\.\d{1,3})?$/.test(limpo) ? limpo : null;
}

/** "1.500" -> "1,5"; "-0.250" -> "-0,25". */
export function formatarQuantidade(valor: string | number, unidade?: UnidadeInsumo): string {
  const n = Number(valor);
  const texto = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(n);
  return unidade ? `${texto} ${unidade}` : texto;
}

export const insumoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do insumo').max(80),
  unidade: z.enum(UNIDADES_INSUMO, { message: 'Escolha a unidade' }),
  estoqueMinimo: quantidadeTextoSchema,
});
export type InsumoEntrada = z.infer<typeof insumoSchema>;

export const movimentoEstoqueSchema = z
  .object({
    insumoId: z.string().uuid(),
    /** entrada: compra/recebimento; perda: estragou/quebrou; contagem: informa quanto tem de fato e o sistema ajusta. */
    tipo: z.enum(['entrada', 'perda', 'contagem']),
    quantidade: quantidadeTextoSchema,
    custoUnitCentavos: z.number().int().min(0).max(100_000_000).nullable().optional(),
    motivo: z
      .string()
      .trim()
      .max(200)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
  })
  .refine((m) => m.tipo === 'contagem' || Number(m.quantidade) > 0, {
    message: 'Quantidade precisa ser maior que zero',
    path: ['quantidade'],
  })
  .refine((m) => m.tipo !== 'perda' || (m.motivo ?? '').length >= 3, {
    message: 'Informe o motivo da perda',
    path: ['motivo'],
  });
export type MovimentoEstoqueEntrada = z.input<typeof movimentoEstoqueSchema>;

export const fichaTecnicaSchema = z.object({
  itens: z
    .array(
      z.object({
        insumoId: z.string().uuid(),
        quantidade: quantidadeTextoSchema.refine((q) => Number(q) > 0, 'Quantidade precisa ser maior que zero'),
      }),
    )
    .max(50)
    .refine((itens) => new Set(itens.map((i) => i.insumoId)).size === itens.length, 'Insumo repetido na ficha'),
});
export type FichaTecnicaEntrada = z.infer<typeof fichaTecnicaSchema>;

// ---- Respostas ----

export interface InsumoResposta {
  id: string;
  nome: string;
  unidade: UnidadeInsumo;
  estoqueMinimo: string;
  saldo: string;
  abaixoDoMinimo: boolean;
  /** Em quantos produtos ele aparece na ficha técnica. */
  usadoEm: number;
}

export interface MovimentoEstoqueResposta {
  id: string;
  tipo: 'entrada' | 'venda' | 'ajuste' | 'perda';
  quantidade: string;
  custoUnitCentavos: number | null;
  motivo: string | null;
  usuario: string | null;
  comandaNumero: number | null;
  criadoEm: string;
}

export interface FichaTecnicaResposta {
  produtoId: string;
  produto: string;
  itens: { insumoId: string; nome: string; unidade: UnidadeInsumo; quantidade: string }[];
}

export const NOMES_MOVIMENTO_ESTOQUE: Record<MovimentoEstoqueResposta['tipo'], string> = {
  entrada: 'Entrada',
  venda: 'Venda',
  ajuste: 'Contagem',
  perda: 'Perda',
};
