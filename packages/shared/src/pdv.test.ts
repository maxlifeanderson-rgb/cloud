import { describe, expect, it } from 'vitest';
import { calcularConta, dividirIgual, fecharComandaSchema, pagamentoSchema, trocoCentavos } from './pdv';

describe('conta do PDV', () => {
  it('soma 10% de serviço arredondado e tira o desconto', () => {
    expect(calcularConta(12345, true, 345)).toEqual({
      subtotalCentavos: 12345,
      taxaServicoCentavos: 1235,
      descontoCentavos: 345,
      totalCentavos: 13235,
    });
    expect(calcularConta(5000, false).totalCentavos).toBe(5000);
  });

  it('divide sem perder centavos', () => {
    expect(dividirIgual(1000, 3)).toEqual([334, 333, 333]);
    expect(dividirIgual(1000, 3).reduce((a, b) => a + b)).toBe(1000);
    expect(dividirIgual(500, 0)).toEqual([500]);
  });

  it('troco só em dinheiro e recebido não pode ser menor', () => {
    expect(trocoCentavos({ forma: 'dinheiro', valorCentavos: 4500, recebidoCentavos: 5000 })).toBe(500);
    expect(trocoCentavos({ forma: 'pix_manual', valorCentavos: 4500 })).toBe(0);
    expect(pagamentoSchema.safeParse({ forma: 'dinheiro', valorCentavos: 5000, recebidoCentavos: 4000 }).success).toBe(false);
    expect(pagamentoSchema.safeParse({ forma: 'cartao_debito', valorCentavos: 5000, recebidoCentavos: 6000 }).success).toBe(false);
    expect(fecharComandaSchema.safeParse({ taxaServico: true, pagamentos: [] }).success).toBe(false);
  });
});
