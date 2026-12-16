import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CLAVE_DIARIO, anotarDiario, esFechaDiaria, fechaDiaria, leerMejorDiario, semillaDiaria } from '../src/diario.ts';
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

describe('desafío diario', () => {
  it('fechas con ceros a la izquierda', () => {
    expect(fechaDiaria(2026, 1, 5)).toBe('2026-01-05');
    expect(esFechaDiaria('2026-12-16')).toBe(true);
    expect(esFechaDiaria('2026-1-5')).toBe(false);
    expect(esFechaDiaria(20261216)).toBe(false);
  });

  it('la semilla es la misma para la misma fecha, de 32 bits, y cambia de un día a otro', () => {
    expect(semillaDiaria('2026-12-16')).toBe(semillaDiaria('2026-12-16'));
    expect(semillaDiaria('2026-12-16')).not.toBe(semillaDiaria('2026-12-17'));
    fc.assert(
      fc.property(fc.integer({ min: 2000, max: 2100 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }), (a, m, d) => {
        const s = semillaDiaria(fechaDiaria(a, m, d));
        return Number.isInteger(s) && s >= 0 && s <= 0xffffffff;
      }),
    );
  });

  it('guarda el mejor resultado del día y olvida los de otros días', () => {
    const almacen = almacenFalso();
    expect(leerMejorDiario(almacen, '2026-12-16')).toBeNull();
    expect(anotarDiario(almacen, '2026-12-16', 2).rondasSuperadas).toBe(2);
    expect(anotarDiario(almacen, '2026-12-16', 1).rondasSuperadas).toBe(2);
    expect(anotarDiario(almacen, '2026-12-16', 4).rondasSuperadas).toBe(4);
    expect(leerMejorDiario(almacen, '2026-12-16')).toEqual({ fecha: '2026-12-16', rondasSuperadas: 4 });
    expect(leerMejorDiario(almacen, '2026-12-17')).toBeNull();
    expect(anotarDiario(almacen, '2026-12-17', 0).rondasSuperadas).toBe(0);
  });

  it('un almacén roto o con basura no lanza', () => {
    const roto: Almacen = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
      removeItem: () => undefined,
    };
    expect(leerMejorDiario(roto, '2026-12-16')).toBeNull();
    expect(anotarDiario(roto, '2026-12-16', 3)).toEqual({ fecha: '2026-12-16', rondasSuperadas: 3 });
    const basura = almacenFalso();
    basura.datos[CLAVE_DIARIO] = '{no es json';
    expect(leerMejorDiario(basura, '2026-12-16')).toBeNull();
  });
});
