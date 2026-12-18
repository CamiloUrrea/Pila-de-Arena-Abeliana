// Modo Duelo, parte pura de la vista: qué casilla hay bajo el dedo, a qué ritmo se muestran las oleadas de una cadena,
// cómo va el tira y afloja del territorio y qué rival toca (guardado en el almacén inyectado, sin lanzar).
import { RIVALES_DUELO, recuento } from '@pila/core';
import type { EstadoDuelo } from '@pila/core';
import type { Almacen } from './almacenamiento.ts';
import type { Disposicion } from './disposicion.ts';

/** Una casilla del tablero, `casillas[y][x]`. */
export type Coordenada = { readonly x: number; readonly y: number };

/** Clave del progreso del duelo: el índice del rival más alto desbloqueado. */
export const CLAVE_DUELO = 'pila-arena-abeliana:duelo';

/** La casilla bajo el punto `(px, py)`, o `null` si cae fuera de todas (incluido el hueco entre celdas). */
export function casillaEn(disp: Disposicion, px: number, py: number): Coordenada | null {
  for (let y = 0; y < disp.celdas.length; y++) {
    const fila = disp.celdas[y] ?? [];
    for (let x = 0; x < fila.length; x++) {
      const r = fila[x];
      if (r !== undefined && px >= r.x && px <= r.x + r.ancho && py >= r.y && py <= r.y + r.alto) return { x, y };
    }
  }
  return null;
}

/** Milisegundos que dura la oleada `k` (desde 1) de una cadena: cada vez más rápida, para que la cadena acelere. */
export function duracionOleada(k: number): number {
  return Math.max(70, 210 - 22 * (Math.max(1, k) - 1));
}

/** Parte del territorio del jugador, de 0 a 1 (0,5 si el tablero está vacío): la barra del tira y afloja. */
export function partePropia(e: EstadoDuelo): number {
  const r = recuento(e.casillas);
  const total = r.casillas[0] + r.casillas[1];
  return total === 0 ? 0.5 : r.casillas[0] / total;
}

/** Índice del rival más alto desbloqueado (0 si no hay nada guardado o no se puede leer). */
export function leerRivalDesbloqueado(almacen: Almacen): number {
  try {
    const n = Number(almacen.getItem(CLAVE_DUELO) ?? '0');
    return Number.isInteger(n) ? Math.min(Math.max(0, n), RIVALES_DUELO.length - 1) : 0;
  } catch {
    return 0;
  }
}

/** Al ganar al rival `indice`, desbloquea el siguiente (sin bajar lo ya desbloqueado). Devuelve el rival que toca. */
export function guardarVictoria(almacen: Almacen, indice: number): number {
  const siguiente = Math.min(indice + 1, RIVALES_DUELO.length - 1);
  const nuevo = Math.max(leerRivalDesbloqueado(almacen), siguiente);
  try {
    almacen.setItem(CLAVE_DUELO, String(nuevo));
  } catch {
    // Sin almacén se sigue jugando; solo no se recuerda.
  }
  return siguiente;
}
