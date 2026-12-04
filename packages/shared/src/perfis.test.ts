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

  it('caixa e cozinha não veem dados do restaurante nem usuários', () => {
    expect(podeAcessar('caixa', 'restaurante')).toBe(false);
    expect(podeAcessar('cozinha', 'usuarios')).toBe(false);
  });
});
