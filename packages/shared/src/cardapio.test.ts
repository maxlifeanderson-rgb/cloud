import { describe, expect, it } from 'vitest';
import { fiscalPendente, produtoEntradaSchema } from './cardapio';

const base = { categoriaId: '7f1e7a52-4a2b-4a8e-9a49-1f6b0d3c1a11', nome: 'X-Burguer', precoCentavos: 2500 };

describe('produtoEntradaSchema', () => {
  it('aceita produto simples e aplica padrões', () => {
    const p = produtoEntradaSchema.parse(base);
    expect(p.setorPreparo).toBe('cozinha');
    expect(p.unidade).toBe('UN');
    expect(p.gruposAdicionais).toEqual([]);
  });

  it('limpa pontuação do NCM e recusa tamanho errado', () => {
    expect(produtoEntradaSchema.parse({ ...base, ncm: '2106.90.90' }).ncm).toBe('21069090');
    expect(produtoEntradaSchema.safeParse({ ...base, ncm: '123' }).success).toBe(false);
  });

  it('recusa preço negativo ou com fração de centavo', () => {
    expect(produtoEntradaSchema.safeParse({ ...base, precoCentavos: -1 }).success).toBe(false);
    expect(produtoEntradaSchema.safeParse({ ...base, precoCentavos: 10.5 }).success).toBe(false);
  });

  it('recusa grupo com mínimo maior que o máximo', () => {
    const r = produtoEntradaSchema.safeParse({
      ...base,
      gruposAdicionais: [{ nome: 'Ponto', minimo: 2, maximo: 1, adicionais: [{ nome: 'Mal passado', precoCentavos: 0 }] }],
    });
    expect(r.success).toBe(false);
  });
});

describe('fiscalPendente', () => {
  it('é pendente sem NCM ou CFOP', () => {
    expect(fiscalPendente({ ncm: null, cfop: '5102' })).toBe(true);
    expect(fiscalPendente({ ncm: '21069090', cfop: '5102' })).toBe(false);
  });
});
