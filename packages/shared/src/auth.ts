import { z } from 'zod';
import { areaSchema, perfilSchema } from './perfis';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  senha: z.string().min(1, 'Informe a senha'),
});
export type LoginEntrada = z.infer<typeof loginSchema>;

export const usuarioLogadoSchema = z.object({
  id: z.string().uuid(),
  nome: z.string(),
  email: z.string(),
  perfil: perfilSchema,
  /** Áreas que este usuário pode abrir (conforme os perfis de acesso do restaurante). */
  areas: z.array(areaSchema),
  restaurante: z.object({ id: z.string().uuid(), nome: z.string() }),
});
export type UsuarioLogado = z.infer<typeof usuarioLogadoSchema>;

export const respostaLoginSchema = z.object({
  token: z.string(),
  expiraEm: z.string(),
  usuario: usuarioLogadoSchema,
});
export type RespostaLogin = z.infer<typeof respostaLoginSchema>;
