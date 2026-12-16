import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { fechaDiaria } from '../src/diario.ts';
import {
  CLAVE_PROGRESO,
  PREMIOS_RACHA,
  PROGRESO_INICIAL,
  cobrarDia,
  diaCivil,
  guardarProgreso,
  leerProgreso,
  monedasDeRonda,
  premioRacha,
} from '../src/progreso.ts';
import type { Almacen } from '../src/almacenamiento.ts';

function almacenFalso(): Almacen & { datos: Record<string, string> } {
  const datos: Record<string, string> = {};
  return {
    datos,
    getItem: (c) => datos[c] ?? null,
    setItem: (c, v) => {
      datos[c] = v;
    },
    removeItem: (c) => {
      delete datos[c];
    },
  };
}

describe('días de calendario', () => {
  it('1970-01-01 es el día 0 y los cambios de mes y de año (con bisiestos) suman 1', () => {
    expect(diaCivil('1970-01-01')).toBe(0);
    expect(diaCivil('2026-12-17') - diaCivil('2026-12-16')).toBe(1);
    expect(diaCivil('2027-01-01') - diaCivil('2026-12-31')).toBe(1);
    expect(diaCivil('2028-03-01') - diaCivil('2028-02-29')).toBe(1);
    expect(diaCivil('2027-03-01') - diaCivil('2027-02-28')).toBe(1);
  });

  it('coincide con el calendario de JavaScript', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60000 }), (n) => {
        const f = new Date(n * 86400000);
        return diaCivil(fechaDiaria(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate())) === n;
      }),
    );
  });
});

describe('racha', () => {
  it('el séptimo día vale más que los seis anteriores juntos, y el ciclo se repite', () => {
    const seis = PREMIOS_RACHA.slice(0, 6).reduce((a, b) => a + b, 0);
    expect(premioRacha(7)).toBeGreaterThan(seis);
    expect(premioRacha(8)).toBe(premioRacha(1));
    for (let d = 1; d < 7; d++) expect(premioRacha(d + 1)).toBeGreaterThan(premioRacha(d));
  });

  it('días seguidos suman racha, el mismo día no cobra otra vez y saltarse un día la reinicia', () => {
    let p = PROGRESO_INICIAL;
    const c1 = cobrarDia(p, '2026-12-16');
    expect(c1.premio).toBe(premioRacha(1));
    p = c1.progreso;
    expect(cobrarDia(p, '2026-12-16')).toEqual({ progreso: p, premio: null });
    p = cobrarDia(p, '2026-12-17').progreso;
    expect(p.racha).toBe(2);
    expect(p.monedas).toBe(premioRacha(1) + premioRacha(2));
    p = cobrarDia(p, '2026-12-19').progreso;
    expect(p.racha).toBe(1);
  });
});

describe('monedas y guardado', () => {
  it('monedas de una ronda', () => {
    expect(monedasDeRonda(3, false, false)).toBe(3);
    expect(monedasDeRonda(4, true, false)).toBe(9);
    expect(monedasDeRonda(4, true, true)).toBe(34);
  });

  it('ida y vuelta; lo corrupto o un almacén roto da el progreso inicial sin lanzar', () => {
    const almacen = almacenFalso();
    expect(leerProgreso(almacen)).toEqual(PROGRESO_INICIAL);
    const p = { monedas: 42, ultimoDia: '2026-12-16', racha: 3 };
    guardarProgreso(almacen, p);
    expect(leerProgreso(almacen)).toEqual(p);
    almacen.datos[CLAVE_PROGRESO] = '{"monedas":-1,"racha":0,"ultimoDia":null}';
    expect(leerProgreso(almacen)).toEqual(PROGRESO_INICIAL);
    const roto: Almacen = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => undefined,
    };
    expect(leerProgreso(roto)).toEqual(PROGRESO_INICIAL);
    expect(() => guardarProgreso(roto, p)).not.toThrow();
  });
});
