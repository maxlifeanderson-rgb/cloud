import { config as carregarEnv } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';

// Lê o .env da raiz do projeto (as variáveis já definidas no sistema têm prioridade).
carregarEnv({ path: resolve(__dirname, '../../../.env'), quiet: true });

const envSchema = z.object({
  // Em servidores como o Railway a porta vem em PORT.
  API_PORT: z.coerce.number().int().default(Number(process.env.PORT ?? 3001)),
  WEB_URL: z.string().url().default('http://localhost:3000'),
});

export type Env = z.infer<typeof envSchema>;

export function lerEnv(): Env {
  const resultado = envSchema.safeParse(process.env);
  if (!resultado.success) {
    throw new Error(`Variáveis de ambiente inválidas: ${resultado.error.message}`);
  }
  return resultado.data;
}
