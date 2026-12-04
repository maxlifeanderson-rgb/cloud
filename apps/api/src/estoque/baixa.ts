import { Prisma } from '@prisma/client';

/**
 * Baixa automática: para cada item vendido, tira do estoque o que a ficha técnica do produto manda.
 * Roda dentro da transação da venda. Estoque pode ficar negativo (a venda nunca é barrada por isso);
 * o alerta de mínimo avisa o gerente.
 */
export async function baixarEstoqueDaVenda(
  tx: Prisma.TransactionClient,
  venda: { restauranteId: string; vendaId: string; usuarioId: string; itens: { produtoId: string; quantidade: number }[] },
) {
  if (venda.itens.length === 0) return;
  const fichas = await tx.fichaTecnica.findMany({
    where: { produtoId: { in: [...new Set(venda.itens.map((i) => i.produtoId))] }, insumo: { ativo: true } },
  });
  const porInsumo = new Map<string, Prisma.Decimal>();
  for (const item of venda.itens) {
    for (const ficha of fichas.filter((f) => f.produtoId === item.produtoId)) {
      const atual = porInsumo.get(ficha.insumoId) ?? new Prisma.Decimal(0);
      porInsumo.set(ficha.insumoId, atual.plus(ficha.quantidade.times(item.quantidade)));
    }
  }
  if (porInsumo.size === 0) return;
  await tx.movimentoEstoque.createMany({
    data: [...porInsumo].map(([insumoId, quantidade]) => ({
      restauranteId: venda.restauranteId,
      insumoId,
      tipo: 'venda' as const,
      quantidade: quantidade.negated(),
      usuarioId: venda.usuarioId,
      vendaId: venda.vendaId,
    })),
  });
}
