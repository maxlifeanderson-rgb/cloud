import { describe, expect, it } from 'vitest';
import { podeAcessar } from './perfis';

describe('podeAcessar', () => {
  it('dono acessa tudo', () => {
    expect(podeAcessar('dono', 'restaurante')).toBe(true);
    expect(podeAcessar('dono', 'caixa')).toBe(true);
  });

  it('garçom só acessa comandas', () => {
    expect(podeAcessar('garcom', 'comandas')).toBe(true);
    expect(podeAcessar('garcom', 'caixa')).toBe(false);
    expect(podeAcessar('garcom', 'usuarios')).toBe(false);
  });

  it('gerente não altera dados do restaurante', () => {
    expect(podeAcessar('gerente', 'restaurante')).toBe(false);
  });
});
