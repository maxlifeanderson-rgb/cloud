import { describe, expect, it } from 'vitest';
import { totalItemCentavos } from './comandas';

describe('totalItemCentavos', () => {
  it('soma adicionais ao preço e multiplica pela quantidade', () => {
    expect(
      totalItemCentavos({ precoUnitCentavos: 2890, quantidade: 2, status: 'novo', adicionais: [{ precoCentavos: 500 }] }),
    ).toBe(6780);
  });

  it('item cancelado vale zero', () => {
    expect(totalItemCentavos({ precoUnitCentavos: 2890, quantidade: 1, status: 'cancelado', adicionais: [] })).toBe(0);
  });
});
