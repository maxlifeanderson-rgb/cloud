import { describe, expect, it } from 'vitest';
import { primeiroNome, proximaSenha, SENHA_MAXIMA } from './cozinha';

describe('proximaSenha', () => {
  it('começa em 1 no dia', () => {
    expect(proximaSenha(null)).toBe(1);
  });

  it('soma 1 à última', () => {
    expect(proximaSenha(41)).toBe(42);
  });

  it('volta a 1 depois da máxima', () => {
    expect(proximaSenha(SENHA_MAXIMA)).toBe(1);
  });
});

describe('primeiroNome', () => {
  it('mostra só o primeiro nome', () => {
    expect(primeiroNome('  Ana Paula Souza ')).toBe('Ana');
  });

  it('sem nome fica vazio', () => {
    expect(primeiroNome('')).toBeNull();
    expect(primeiroNome(null)).toBeNull();
  });
});
