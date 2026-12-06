import { describe, expect, it } from 'vitest';
import { areasDoPerfil, LISTA_AREAS, perfisAcessoSchema, podeAcessar } from './perfis';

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

describe('areasDoPerfil', () => {
  it('dono sempre tem todas as áreas, mesmo com algo salvo', () => {
    expect(areasDoPerfil('dono', [])).toHaveLength(LISTA_AREAS.length);
  });

  it('sem nada salvo usa o padrão', () => {
    expect(areasDoPerfil('garcom', null)).toEqual(['comandas']);
  });

  it('usa o que o dono salvou, na ordem das áreas e ignorando nomes desconhecidos', () => {
    expect(areasDoPerfil('garcom', ['caixa', 'comandas', 'xyz'])).toEqual(['comandas', 'caixa']);
  });

  it('valida as áreas enviadas', () => {
    expect(perfisAcessoSchema.safeParse({ gerente: ['caixa'], caixa: [], garcom: ['comandas'], cozinha: ['cozinha'] }).success).toBe(true);
    expect(perfisAcessoSchema.safeParse({ gerente: ['nada'], caixa: [], garcom: [], cozinha: [] }).success).toBe(false);
  });
});
