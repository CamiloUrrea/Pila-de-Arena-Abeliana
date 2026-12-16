import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { COMPAS, FIEBRE, bpmDeRonda, fiebreLlena, notaDe, periodoMs, pulso, salto, sumarFiebre } from '../src/compas.ts';

describe('compás', () => {
  it('el tempo sube con la ronda', () => {
    expect(bpmDeRonda(1)).toBe(COMPAS.bpmBase);
    expect(bpmDeRonda(5)).toBeGreaterThan(bpmDeRonda(4));
  });

  it('el pulso cuenta los periodos y la fase va de 0 a 1', () => {
    const p = periodoMs(120);
    expect(pulso(0, 120)).toEqual({ indice: 0, fase: 0 });
    expect(pulso(p * 3 + p / 2, 120).indice).toBe(3);
    expect(pulso(p * 3 + p / 2, 120).fase).toBeCloseTo(0.5);
    fc.assert(fc.property(fc.double({ min: 0, max: 1e7, noNaN: true }), (t) => {
      const f = pulso(t, 100).fase;
      return f >= 0 && f < 1;
    }));
  });

  it('los bichos saltan justo tras el pulso y están en el suelo el resto', () => {
    expect(salto(0)).toBe(0);
    expect(salto(COMPAS.duracionSalto / 2)).toBeCloseTo(1);
    expect(salto(0.8)).toBe(0);
  });

  it('notas: perfecto en el pulso (antes o después), bien un poco más lejos, nada a medio pulso', () => {
    const p = periodoMs(100);
    expect(notaDe(p * 4 + 20, 100)).toBe('perfecto');
    expect(notaDe(p * 4 - 20, 100)).toBe('perfecto');
    expect(notaDe(p * 4 + 120, 100)).toBe('bien');
    expect(notaDe(p * 4 + p / 2, 100)).toBeNull();
  });

  it('la fiebre se llena con aciertos, no baja con fallos y no pasa del tope', () => {
    let c = 0;
    for (let i = 0; i < 4; i++) c = sumarFiebre(c, 'perfecto');
    expect(fiebreLlena(c)).toBe(false);
    c = sumarFiebre(c, null);
    expect(c).toBe(4 * FIEBRE.perfecto);
    c = sumarFiebre(sumarFiebre(c, 'perfecto'), 'bien');
    expect(c).toBe(FIEBRE.llena);
    expect(fiebreLlena(c)).toBe(true);
  });
});
