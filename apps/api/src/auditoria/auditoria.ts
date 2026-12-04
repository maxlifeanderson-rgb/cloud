import type { AcaoAuditoria, Prisma } from '@prisma/client';
import { contextoAtual } from '../tenant/contexto';

// Campos que nunca vão para a auditoria.
const CAMPOS_SECRETOS = new Set(['senhaHash', 'tokenHash']);

function limpar(dados: object | null | undefined): Prisma.InputJsonValue | undefined {
  if (!dados) return undefined;
  const copia = JSON.parse(JSON.stringify(dados)) as Record<string, unknown>;
  for (const campo of CAMPOS_SECRETOS) {
    if (campo in copia) copia[campo] = '***';
  }
  return copia as Prisma.InputJsonValue;
}

/**
 * Registra quem mudou o quê e quando. Use dentro da mesma transação da mudança,
 * para a auditoria e a alteração serem gravadas juntas (ou nenhuma das duas).
 */
export async function registrarAuditoria(
  tx: Prisma.TransactionClient,
  registro: { entidade: string; entidadeId: string; acao: AcaoAuditoria; antes?: object | null; depois?: object | null },
) {
  const ctx = contextoAtual();
  if (!ctx?.restauranteId) throw new Error('Auditoria sem restaurante definido');
  await tx.auditoria.create({
    data: {
      restauranteId: ctx.restauranteId,
      usuarioId: ctx.usuarioId ?? null,
      entidade: registro.entidade,
      entidadeId: registro.entidadeId,
      acao: registro.acao,
      antes: limpar(registro.antes),
      depois: limpar(registro.depois),
    },
  });
}
