import { describe, expect, it } from 'vitest';
import { cadenaDe, colorChispas, estallidoDe, numeroChispas } from '../src/estallido.ts';
import { TEMA } from '../src/tema.ts';

const { chispas, cadena } = TEMA.animacion.estallido;

describe('estallido de un derrumbe', () => {
  it('las chispas salen del centro de la celda y se apagan al terminar el impacto', () => {
    const inicio = estallidoDe({ x: 2, y: 3, progreso: 0, k: 1 });
    expect(inicio.chispas).toHaveLength(chispas.base);
    for (const c of inicio.chispas) expect(c).toMatchObject({ x: 2, y: 3, opacidad: 1 });
    expect(inicio.onda.radio).toBe(0);
    const fin = estallidoDe({ x: 2, y: 3, progreso: 1, k: 1 });
    for (const c of fin.chispas) {
      expect(c.opacidad).toBe(0);
      expect(Math.hypot(c.x - 2, c.y - 3)).toBeLessThanOrEqual(chispas.distancia + 1e-12);
    }
    expect(fin.onda.opacidad).toBe(0);
  });

  it('es determinista y más numeroso y de otro color en oleadas altas', () => {
    expect(estallidoDe({ x: 1, y: 1, progreso: 0.4, k: 3 })).toEqual(estallidoDe({ x: 1, y: 1, progreso: 0.4, k: 3 }));
    expect(numeroChispas(1)).toBe(chispas.base);
    expect(numeroChispas(3)).toBeGreaterThan(numeroChispas(1));
    expect(numeroChispas(1000)).toBe(chispas.maximo);
    expect(colorChispas(1)).not.toBe(colorChispas(3));
    expect(colorChispas(1000)).toBe(chispas.colores.at(-1));
  });
});

describe('texto de cadena', () => {
  it('no aparece antes de su oleada ni fuera de las oleadas', () => {
    expect(cadenaDe(null)).toBeNull();
    expect(cadenaDe({ oleada: cadena.desdeOleada - 1, multiplicador: '×1', progreso: 0.5 })).toBeNull();
  });

  it('entra grande, se asienta y se apaga al final de la oleada', () => {
    const e = (progreso: number) => cadenaDe({ oleada: cadena.desdeOleada, multiplicador: '×1,5', progreso });
    expect(e(0)?.escala).toBeCloseTo(1.6, 12);
    expect(e(0.5)).toEqual({ oleada: cadena.desdeOleada, escala: 1, opacidad: 1 });
    expect(e(1)?.opacidad).toBe(0);
    const alta = cadenaDe({ oleada: cadena.desdeOleada + 4, multiplicador: '×3', progreso: 0.5 });
    expect(alta?.escala).toBeGreaterThan(1);
  });
});
