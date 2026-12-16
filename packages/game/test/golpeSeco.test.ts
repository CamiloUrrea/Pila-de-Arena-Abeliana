import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { GOLPE_INICIAL, GOLPE_SECO, pasarTiempo, registrarGolpes, zoomActual } from '../src/golpeSeco.ts';

describe('golpe seco', () => {
  it('sin golpes nuevos no congela ni empuja', () => {
    const e = registrarGolpes(GOLPE_INICIAL, { dano: 0, caidos: 0 });
    expect(e.congeladoMs).toBe(0);
    expect(zoomActual(e)).toBe(0);
    expect(pasarTiempo(e, 16).avanceMs).toBe(16);
  });

  it('un golpe congela poco; una caída, más; el mismo golpe visto otra vez no cuenta', () => {
    const g = registrarGolpes(GOLPE_INICIAL, { dano: 1, caidos: 0 });
    expect(g.congeladoMs).toBe(GOLPE_SECO.congelarGolpeMs);
    expect(registrarGolpes({ ...g, congeladoMs: 0 }, { dano: 1, caidos: 0 }).congeladoMs).toBe(0);
    const c = registrarGolpes(g, { dano: 2, caidos: 1 });
    expect(c.congeladoMs).toBe(GOLPE_SECO.congelarCaidaMs);
    expect(zoomActual(c)).toBeGreaterThan(zoomActual(g));
  });

  it('el congelado se consume con el tiempo real y luego la cascada avanza; el zoom se apaga hasta 0', () => {
    let e = registrarGolpes(GOLPE_INICIAL, { dano: 3, caidos: 2 });
    let avance = 0;
    for (let i = 0; i < 40; i++) {
      const p = pasarTiempo(e, 16);
      e = p.golpe;
      avance += p.avanceMs;
    }
    expect(avance).toBe(40 * 16 - GOLPE_SECO.congelarCaidaMs);
    expect(zoomActual(e)).toBe(0);
  });

  it('propiedad: el zoom nunca pasa del tope y el avance nunca es negativo', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 2 }), fc.integer({ min: 0, max: 100 })), { maxLength: 30 }), (pasos) => {
        let e = GOLPE_INICIAL;
        let dano = 0;
        let caidos = 0;
        for (const [d, c, ms] of pasos) {
          dano += d;
          caidos += c;
          e = registrarGolpes(e, { dano, caidos });
          if (zoomActual(e) > GOLPE_SECO.zoomMaximo + 1e-12) return false;
          const p = pasarTiempo(e, ms);
          if (p.avanceMs < 0) return false;
          e = p.golpe;
        }
        return true;
      }),
    );
  });
});
