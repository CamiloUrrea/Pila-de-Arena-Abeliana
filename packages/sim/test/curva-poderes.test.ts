// Herramienta de calibración de la curva con poderes (src/curva-poderes.ts): sus funciones puras.
import { describe, expect, it } from 'vitest';
import { combinaciones, metaParaObjetivo, tasaConMeta, tasaResumen } from '../src/curva-poderes.ts';

describe('curva-poderes', () => {
  it('combinaciones da todas las de k elementos distintos, en orden', () => {
    expect(combinaciones(['a', 'b', 'c'], 0)).toEqual([[]]);
    expect(combinaciones(['a', 'b', 'c'], 2)).toEqual([['a', 'b'], ['a', 'c'], ['b', 'c']]);
    expect(combinaciones([1, 2, 3, 4, 5], 3)).toHaveLength(10);
  });

  it('tasaConMeta cuenta los potenciales mayores o iguales que la meta', () => {
    const m = [100, 200, 200, 300];
    expect(tasaConMeta(m, 50)).toBe(1);
    expect(tasaConMeta(m, 200)).toBe(0.75);
    expect(tasaConMeta(m, 201)).toBe(0.25);
    expect(tasaConMeta(m, 301)).toBe(0);
    expect(tasaConMeta([], 1)).toBe(0);
  });

  it('el criterio fuerte toma el máximo y el de media, la media', () => {
    const a = [100, 200];
    const b = [300, 400];
    expect(tasaResumen([a, b], 250, 'fuerte')).toBe(1);
    expect(tasaResumen([a, b], 250, 'media')).toBe(0.5);
  });

  it('metaParaObjetivo elige el múltiplo de 50 más cercano al objetivo, el menor si empatan', () => {
    const m = [100, 200, 300, 400];
    expect(metaParaObjetivo([m], 0.5)).toBe(250);
    expect(metaParaObjetivo([m], 1)).toBe(50);
  });
});
