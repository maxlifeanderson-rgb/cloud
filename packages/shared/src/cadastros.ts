import { z } from 'zod';
import { perfilSchema } from './perfis';

const apenasDigitos = (texto: string) => texto.replace(/\D/g, '');

/** Confere os dígitos verificadores do CNPJ. Aceita com ou sem pontuação. */
export function cnpjValido(cnpj: string): boolean {
  const d = apenasDigitos(cnpj);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calcular = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = base.split('').reduce((total, n, i) => total + Number(n) * pesos[i]!, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const dv1 = calcular(d.slice(0, 12));
  const dv2 = calcular(d.slice(0, 12) + dv1);
  return d.endsWith(`${dv1}${dv2}`);
}

/** "11222333000181" -> "11.222.333/0001-81" */
export function formatarCnpj(cnpj: string): string {
  return apenasDigitos(cnpj).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

const textoOpcional = z
  .string()
  .trim()
  .max(200)
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

export const restauranteEdicaoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe a razão social').max(200),
  nomeFantasia: textoOpcional,
  cnpj: z
    .string()
    .transform(apenasDigitos)
    .refine(cnpjValido, 'CNPJ inválido'),
  inscricaoEstadual: textoOpcional,
  telefone: textoOpcional,
  cep: z
    .string()
    .transform(apenasDigitos)
    .refine((v) => v === '' || v.length === 8, 'CEP precisa ter 8 dígitos')
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  logradouro: textoOpcional,
  numero: textoOpcional,
  complemento: textoOpcional,
  bairro: textoOpcional,
  cidade: textoOpcional,
  uf: z
    .enum(UFS, { errorMap: () => ({ message: 'UF inválida' }) })
    .or(z.literal('').transform(() => null))
    .nullable()
    .optional(),
});
export type RestauranteEdicao = z.infer<typeof restauranteEdicaoSchema>;

export const restauranteSchema = z.object({
  id: z.string().uuid(),
  nome: z.string(),
  nomeFantasia: z.string().nullable(),
  cnpj: z.string(),
  inscricaoEstadual: z.string().nullable(),
  telefone: z.string().nullable(),
  cep: z.string().nullable(),
  logradouro: z.string().nullable(),
  numero: z.string().nullable(),
  complemento: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
});
export type RestauranteDados = z.infer<typeof restauranteSchema>;

const senhaSchema = z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres').max(200);

export const usuarioCriacaoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome').max(120),
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  perfil: perfilSchema,
  senha: senhaSchema,
});
export type UsuarioCriacao = z.infer<typeof usuarioCriacaoSchema>;

export const usuarioEdicaoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome').max(120).optional(),
  perfil: perfilSchema.optional(),
  ativo: z.boolean().optional(),
  /** Deixe em branco para manter a senha atual. */
  senha: senhaSchema.or(z.literal('').transform(() => undefined)).optional(),
});
export type UsuarioEdicao = z.infer<typeof usuarioEdicaoSchema>;

export const usuarioResumoSchema = z.object({
  id: z.string().uuid(),
  nome: z.string(),
  email: z.string(),
  perfil: perfilSchema,
  ativo: z.boolean(),
  ultimoLoginEm: z.string().nullable(),
});
export type UsuarioResumo = z.infer<typeof usuarioResumoSchema>;
