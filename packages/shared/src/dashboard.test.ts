import { describe, expect, it } from 'vitest';
import { variacaoPercentual } from './dashboard';

describe('variacaoPercentual', () => {
  it('calcula e arredonda; sem base devolve null', () => {
    expect(variacaoPercentual(150, 100)).toBe(50);
    expect(variacaoPercentual(90, 120)).toBe(-25);
    expect(variacaoPercentual(10, 0)).toBeNull();
  });
});
