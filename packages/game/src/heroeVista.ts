// Prototipo del modo Héroe, parte pura: qué gesto o tecla es qué movimiento, cuándo se resuelve cada pulso y cómo se
// describen los bichos para dibujarlos con el mismo dibujo que el modo Avalancha.
import type { EnemigoHeroe, Movimiento } from '@pila/core';
import { ENEMIGOS } from '@pila/core';
import { COMPAS, periodoMs } from './compas.ts';
import type { EnemigoDescrito } from './enemigos.ts';

/** Tempo de cada nivel del prototipo: un poco más lento que la Avalancha al empezar, para aprender a moverse. */
export function bpmHeroe(nivel: number): number {
  return 92 + 8 * Math.max(0, nivel - 1);
}

/** Dirección de un deslizamiento de `dx, dy` píxeles: la del eje mayor, o `null` si no llega a `minimo`. */
export function movimientoDeGesto(dx: number, dy: number, minimo: number): Movimiento | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < minimo) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'derecha' : 'izquierda';
  return dy > 0 ? 'abajo' : 'arriba';
}

const TECLAS: Readonly<Record<string, Movimiento>> = {
  ArrowUp: 'arriba',
  ArrowDown: 'abajo',
  ArrowLeft: 'izquierda',
  ArrowRight: 'derecha',
  w: 'arriba',
  s: 'abajo',
  a: 'izquierda',
  d: 'derecha',
};

/** El movimiento de una tecla (flechas o WASD), o `null`. */
export function movimientoDeTecla(tecla: string): Movimiento | null {
  return TECLAS[tecla] ?? TECLAS[tecla.toLowerCase()] ?? null;
}

/**
 * Instante (ms de reloj) en que se resuelve el pulso `indice`: un poco después del pulso, para que cuente la entrada
 * que llega algo tarde. Lo que entra antes de ese instante se aplica en ese pulso.
 */
export function instanteDePulso(indice: number, bpm: number): number {
  return indice * periodoMs(bpm) + COMPAS.ventanaBienMs;
}

/** Los bichos del modo Héroe como los describe el modo Avalancha, en posiciones fraccionarias si van de camino. */
export function describirBichosHeroe(
  enemigos: readonly EnemigoHeroe[],
  previos: ReadonlyMap<number, { readonly x: number; readonly y: number }>,
  u: number,
  golpes: ReadonlyMap<number, number>,
  lado: number,
): EnemigoDescrito[] {
  return enemigos.map((e) => {
    const p = previos.get(e.id) ?? e;
    const t = Math.min(1, Math.max(0, u));
    return {
      id: e.id,
      tipo: e.tipo,
      x: p.x + (e.x - p.x) * t,
      y: p.y + (e.y - p.y) * t,
      vida: e.vida,
      vidaMaxima: ENEMIGOS[e.tipo].vida,
      golpe: golpes.get(e.id) ?? 0,
      caido: false,
      peligro: e.espera === 1 && e.y === lado - 1,
      opacidad: 1,
      escapando: false,
      danoPrevisto: 0,
      caeriaPrevisto: false,
    };
  });
}
