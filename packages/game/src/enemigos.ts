// Enemigos del modo Avalancha, puros: qué dibujar de cada uno en un instante. Durante una cascada, la vida que se
// muestra baja con cada derrumbe de su celda (los `golpes` del cuadro) y el enemigo que llega a 0 cae ahí mismo,
// antes de que el núcleo lo quite del estado al terminar la tirada.
import { ENEMIGOS } from '@pila/core';
import type { Estado, IdEnemigo } from '@pila/core';
import type { Cuadro } from './cascada.ts';

export type EnemigoDescrito = {
  readonly id: number;
  readonly tipo: IdEnemigo;
  readonly x: number;
  readonly y: number;
  /** Vida que se muestra (nunca negativa) y la de su tipo. */
  readonly vida: number;
  readonly vidaMaxima: number;
  /** Intensidad del destello de golpe, de 0 a 1 (1 al empezar el derrumbe de su celda). */
  readonly golpe: number;
  /** Si ya cayó en esta cascada. */
  readonly caido: boolean;
  /** En la fila de abajo y le toca avanzar: escapa en la próxima tirada si no cae. */
  readonly peligro: boolean;
};

/**
 * Los enemigos de `estado` (ninguno fuera del modo Avalancha), con la vida y los golpes del cuadro de la cascada en
 * curso, si lo hay.
 */
export function describirEnemigos(estado: Estado, cuadro: Cuadro | null = null): EnemigoDescrito[] {
  const a = estado.avalancha;
  if (a === undefined) return [];
  const lado = estado.config.lado;
  const golpes = new Map((cuadro?.golpes ?? []).map((g) => [`${g.x},${g.y}`, g.veces]));
  const impactos = new Map((cuadro?.impactos ?? []).map((i) => [`${i.x},${i.y}`, i.progreso]));
  return a.enemigos.map((e) => {
    const def = ENEMIGOS[e.tipo];
    const clave = `${e.x},${e.y}`;
    const vida = Math.max(0, e.vida - (golpes.get(clave) ?? 0));
    const progreso = impactos.get(clave);
    return {
      id: e.id,
      tipo: e.tipo,
      x: e.x,
      y: e.y,
      vida,
      vidaMaxima: def.vida,
      golpe: progreso === undefined ? 0 : 1 - progreso,
      caido: vida === 0,
      peligro: e.espera === 0 && e.y + def.filas >= lado,
    };
  });
}

/** Resumen de la horda para los indicadores: vidas, enemigos derrotados y total de la horda. */
export type ResumenHorda = { readonly vidas: number; readonly vidasMaximas: number; readonly derrotados: number; readonly total: number };

/** Resumen de la horda de `estado`, o `null` fuera del modo Avalancha. */
export function resumenHorda(estado: Estado): ResumenHorda | null {
  const { horda } = estado.config;
  const a = estado.avalancha;
  if (horda === undefined || a === undefined) return null;
  const total = horda.llegadas.reduce((s, l) => s + l.length, 0);
  return { vidas: a.vidas, vidasMaximas: horda.vidas, derrotados: a.derrotados, total };
}
