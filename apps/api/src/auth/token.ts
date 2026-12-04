import { createHash, randomBytes } from 'node:crypto';

/** Token aleatório entregue ao navegador. No banco guardamos só o hash. */
export function gerarToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Sessão dura 7 dias. */
export const DURACAO_SESSAO_MS = 7 * 24 * 60 * 60 * 1000;
