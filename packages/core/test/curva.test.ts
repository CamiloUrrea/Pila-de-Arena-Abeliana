// La curva de la partida es contenido de balance calibrado con el simulador (docs/simulador.md). Esta prueba protege
// sus valores: si alguno cambia, debe ser con una nueva corrida del simulador y su documentación, no relajando esto.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CONFIG_INICIAL, CURVA_PARTIDA, configDeRonda, crearRonda, validarConfig } from '../src/index.ts';
import type { CurvaPartida } from '../src/index.ts';

describe('curva de la partida', () => {
  it('tiene 5 rondas con lados 3, 4, 5, 6 y 6', () => {
    expect(CURVA_PARTIDA.rondas).toHaveLength(5);
    expect(CURVA_PARTIDA.rondas.map((c) => c.lado)).toEqual([3, 4, 5, 6, 6]);
  });

  it('protege las metas calibradas con poderes: 5000, 5200, 6300, 7700 y 10100 centésimas', () => {
    expect(CURVA_PARTIDA.rondas.map((c) => c.meta)).toEqual([5000, 5200, 6300, 7700, 10100]);
  });

  it('la ronda 1 es exactamente CONFIG_INICIAL', () => {
    expect(CURVA_PARTIDA.rondas[0]).toEqual(CONFIG_INICIAL);
  });

  it('solo cambian el lado y la meta: mano, tiradas, siembra, mazo, multiplicador y tope son los de CONFIG_INICIAL', () => {
    for (const c of CURVA_PARTIDA.rondas) expect({ ...c, lado: CONFIG_INICIAL.lado, meta: CONFIG_INICIAL.meta }).toEqual(CONFIG_INICIAL);
  });

  it('las metas crecen estrictamente', () => {
    const metas = CURVA_PARTIDA.rondas.map((c) => c.meta);
    for (let i = 1; i < metas.length; i++) expect(metas[i]).toBeGreaterThan(metas[i - 1] ?? Infinity);
  });

  it('cada configuración pasa validarConfig y crea una ronda válida', () => {
    for (const c of CURVA_PARTIDA.rondas) {
      expect(validarConfig(c)).toEqual({ ok: true, valor: c });
      expect(crearRonda(c, 1).ok).toBe(true);
    }
  });
});

describe('configDeRonda', () => {
  it.each([1, 2, 3, 4, 5])('la ronda %i da su configuración de la curva', (n) => {
    expect(configDeRonda(n)).toEqual({ ok: true, valor: CURVA_PARTIDA.rondas[n - 1] });
  });

  it.each([0, 6, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('la ronda %d está fuera de la curva: error tipado, sin lanzar', (n) => {
    expect(configDeRonda(n)).toEqual({ ok: false, error: { tipo: 'RondaFueraDeCurva', ronda: n, rondas: 5 } });
  });

  it('propiedad: con cualquier curva, acepta exactamente las rondas de 1 a su longitud', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 12 }), fc.integer({ min: -3, max: 15 }), (n, ronda) => {
        const curva: CurvaPartida = { rondas: Array.from({ length: n }, (_, i) => ({ ...CONFIG_INICIAL, meta: 100 + i })) };
        const r = configDeRonda(ronda, curva);
        expect(r.ok).toBe(ronda >= 1 && ronda <= n);
        if (r.ok) expect(r.valor.meta).toBe(99 + ronda);
      }),
    );
  });
});
