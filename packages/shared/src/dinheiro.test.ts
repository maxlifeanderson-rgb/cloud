import { describe, expect, it } from 'vitest';
import { formatarData, formatarReais, reaisParaCentavos } from './dinheiro';

describe('formatarReais', () => {
  it('formata centavos em R$', () => {
    expect(formatarReais(1234)).toBe('R$ 12,34');
    expect(formatarReais(123456789)).toBe('R$ 1.234.567,89');
    expect(formatarReais(0)).toBe('R$ 0,00');
  });

  it('recusa valor que não é inteiro', () => {
    expect(() => formatarReais(12.5)).toThrow();
  });
});

describe('reaisParaCentavos', () => {
  it('converte texto em centavos', () => {
    expect(reaisParaCentavos('12,34')).toBe(1234);
    expect(reaisParaCentavos('R$ 1.234,5')).toBe(123450);
    expect(reaisParaCentavos('7')).toBe(700);
    expect(reaisParaCentavos('-3,10')).toBe(-310);
  });

  it('retorna null para texto inválido', () => {
    expect(reaisParaCentavos('abc')).toBeNull();
    expect(reaisParaCentavos('1,234')).toBeNull();
  });
});

describe('formatarData', () => {
  it('usa dd/mm/aaaa no fuso de São Paulo', () => {
    // 02:00 UTC do dia 5 ainda é dia 4 em São Paulo
    expect(formatarData(new Date('2026-12-05T02:00:00Z'))).toBe('04/12/2026');
  });
});
