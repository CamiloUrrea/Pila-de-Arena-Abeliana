import { describe, expect, it } from 'vitest';
import { DUELO_BASE, RIVALES_DUELO, iniciarDuelo, jugarDuelo } from '@pila/core';
import type { Almacen } from '../src/almacenamiento.ts';
import { disponer } from '../src/disposicion.ts';
import { CLAVE_DUELO, casillaEn, duracionOleada, guardarVictoria, leerRivalDesbloqueado, partePropia } from '../src/dueloVista.ts';

const memoria = (): Almacen & { datos: Map<string, string> } => {
  const datos = new Map<string, string>();
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => void datos.set(k, v), removeItem: (k) => void datos.delete(k) };
};

describe('dueloVista', () => {
  it('casillaEn encuentra la casilla bajo el dedo y nada fuera del tablero', () => {
    const d = disponer(400, 700, 5);
    const r = d.celdas[3]?.[1];
    expect(r).toBeDefined();
    if (r === undefined) return;
    expect(casillaEn(d, r.x + r.ancho / 2, r.y + r.alto / 2)).toEqual({ x: 1, y: 3 });
    expect(casillaEn(d, d.tablero.x - 5, d.tablero.y)).toBeNull();
  });

  it('las oleadas se aceleran sin bajar de un mínimo', () => {
    expect(duracionOleada(2)).toBeLessThan(duracionOleada(1));
    expect(duracionOleada(50)).toBe(70);
  });

  it('partePropia mide el territorio del jugador', () => {
    const e = iniciarDuelo(DUELO_BASE);
    expect(partePropia(e)).toBe(0.5);
    const r = jugarDuelo(e, { x: 0, y: 0 });
    expect(r === null ? 0 : partePropia(r.estado)).toBe(1);
  });

  it('ganar desbloquea el siguiente rival y lo guarda, sin pasarse del último ni bajar', () => {
    const a = memoria();
    expect(leerRivalDesbloqueado(a)).toBe(0);
    expect(guardarVictoria(a, 0)).toBe(1);
    expect(leerRivalDesbloqueado(a)).toBe(1);
    guardarVictoria(a, RIVALES_DUELO.length - 1);
    expect(leerRivalDesbloqueado(a)).toBe(RIVALES_DUELO.length - 1);
    guardarVictoria(a, 0);
    expect(leerRivalDesbloqueado(a)).toBe(RIVALES_DUELO.length - 1);
    a.datos.set(CLAVE_DUELO, 'basura');
    expect(leerRivalDesbloqueado(a)).toBe(0);
  });

  it('un almacén que falla no rompe nada', () => {
    const roto: Almacen = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => undefined };
    expect(leerRivalDesbloqueado(roto)).toBe(0);
    expect(guardarVictoria(roto, 2)).toBe(3);
  });
});
