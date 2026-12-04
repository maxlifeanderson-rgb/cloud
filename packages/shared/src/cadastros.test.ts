import { describe, expect, it } from 'vitest';
import { cnpjValido, formatarCnpj, restauranteEdicaoSchema, usuarioEdicaoSchema } from './cadastros';

describe('cnpjValido', () => {
  it('aceita CNPJ com e sem pontuação', () => {
    expect(cnpjValido('11222333000181')).toBe(true);
    expect(cnpjValido('11.222.333/0001-81')).toBe(true);
  });

  it('recusa dígito errado, tamanho errado e números repetidos', () => {
    expect(cnpjValido('11222333000182')).toBe(false);
    expect(cnpjValido('1122233300018')).toBe(false);
    expect(cnpjValido('00000000000000')).toBe(false);
  });

  it('formata', () => {
    expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81');
  });
});

describe('restauranteEdicaoSchema', () => {
  it('guarda CNPJ e CEP só com números e campos vazios como nulo', () => {
    const r = restauranteEdicaoSchema.parse({
      nome: 'Cantina',
      cnpj: '11.222.333/0001-81',
      cep: '01310-100',
      bairro: '',
      uf: 'SP',
    });
    expect(r.cnpj).toBe('11222333000181');
    expect(r.cep).toBe('01310100');
    expect(r.bairro).toBeNull();
  });

  it('recusa CNPJ inválido', () => {
    expect(restauranteEdicaoSchema.safeParse({ nome: 'X Y', cnpj: '123' }).success).toBe(false);
  });
});

describe('usuarioEdicaoSchema', () => {
  it('senha em branco significa manter a atual', () => {
    expect(usuarioEdicaoSchema.parse({ senha: '' }).senha).toBeUndefined();
  });
});
