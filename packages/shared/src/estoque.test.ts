import { describe, expect, it } from 'vitest';
import { fichaTecnicaSchema, formatarQuantidade, movimentoEstoqueSchema, normalizarQuantidade } from './estoque';

const id = '11111111-1111-4111-8111-111111111111';

describe('estoque', () => {
  it('aceita vírgula e no máximo 3 casas', () => {
    expect(normalizarQuantidade('1,5')).toBe('1.5');
    expect(normalizarQuantidade('0.125')).toBe('0.125');
    expect(normalizarQuantidade('0,1234')).toBeNull();
    expect(normalizarQuantidade('-1')).toBeNull();
  });

  it('mostra com vírgula e unidade', () => {
    expect(formatarQuantidade('1.500', 'kg')).toBe('1,5 kg');
    expect(formatarQuantidade('-0.250')).toBe('-0,25');
  });

  it('perda pede motivo; entrada precisa ser positiva; contagem pode ser zero', () => {
    expect(movimentoEstoqueSchema.safeParse({ insumoId: id, tipo: 'perda', quantidade: '1' }).success).toBe(false);
    expect(movimentoEstoqueSchema.safeParse({ insumoId: id, tipo: 'entrada', quantidade: '0' }).success).toBe(false);
    expect(movimentoEstoqueSchema.safeParse({ insumoId: id, tipo: 'contagem', quantidade: '0' }).success).toBe(true);
  });

  it('ficha não aceita insumo repetido', () => {
    const r = fichaTecnicaSchema.safeParse({ itens: [{ insumoId: id, quantidade: '1' }, { insumoId: id, quantidade: '2' }] });
    expect(r.success).toBe(false);
  });
});
