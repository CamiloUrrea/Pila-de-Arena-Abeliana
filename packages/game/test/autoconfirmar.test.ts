// Confirmación automática al completar la mano (`autoconfirmar.ts`).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  AUTOCONFIRMAR,
  avanzarAutoconfirmacion,
  programarAutoconfirmacion,
  progresoAutoconfirmacion,
} from '../src/autoconfirmar.ts';
import type { Autoconfirmacion } from '../src/autoconfirmar.ts';

const { esperaMs } = AUTOCONFIRMAR;

describe('confirmación automática', () => {
  it('sin la mano completa no hay cuenta atrás, y deshacer la cancela', () => {
    expect(programarAutoconfirmacion(false, null)).toBeNull();
    expect(programarAutoconfirmacion(false, { restanteMs: 300 })).toBeNull();
  });

  it('al completar la mano empieza una cuenta de esperaMs, y redibujar no la reinicia', () => {
    const a = programarAutoconfirmacion(true, null);
    expect(a).toEqual({ restanteMs: esperaMs });
    const avanzada = { restanteMs: 400 };
    expect(programarAutoconfirmacion(true, avanzada)).toBe(avanzada);
  });

  it('confirma justo al vencer, ni antes ni dos veces', () => {
    let a: Autoconfirmacion = programarAutoconfirmacion(true, null);
    let paso = avanzarAutoconfirmacion(a, esperaMs - 1, true);
    expect(paso.confirmar).toBe(false);
    a = paso.autoconfirmacion;
    paso = avanzarAutoconfirmacion(a, 1, true);
    expect(paso).toEqual({ autoconfirmacion: null, confirmar: true });
    expect(avanzarAutoconfirmacion(paso.autoconfirmacion, 1000, true).confirmar).toBe(false);
  });

  it('no avanza mientras no está activa (por ejemplo, con la ayuda abierta)', () => {
    const a = programarAutoconfirmacion(true, null);
    expect(avanzarAutoconfirmacion(a, 10 * esperaMs, false)).toEqual({ autoconfirmacion: a, confirmar: false });
  });

  it('el progreso va de 0 a 1', () => {
    expect(progresoAutoconfirmacion(null)).toBe(0);
    expect(progresoAutoconfirmacion({ restanteMs: esperaMs })).toBe(0);
    expect(progresoAutoconfirmacion({ restanteMs: esperaMs / 2 })).toBeCloseTo(0.5);
    expect(progresoAutoconfirmacion({ restanteMs: 0 })).toBe(1);
  });

  it('propiedad: con pasos positivos confirma exactamente una vez, cuando la suma llega a esperaMs', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 400 }), { minLength: 1, maxLength: 40 }), (pasos) => {
        let a: Autoconfirmacion = programarAutoconfirmacion(true, null);
        let suma = 0;
        let confirmaciones = 0;
        for (const d of pasos) {
          const antes = suma;
          suma += d;
          const paso = avanzarAutoconfirmacion(a, d, true);
          a = paso.autoconfirmacion;
          if (paso.confirmar) {
            confirmaciones++;
            expect(antes < esperaMs && suma >= esperaMs).toBe(true);
          }
        }
        expect(confirmaciones).toBe(suma >= esperaMs ? 1 : 0);
      }),
    );
  });
});
