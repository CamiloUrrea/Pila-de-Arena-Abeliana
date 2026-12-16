// Enemigos del modo Avalancha, puros: qué dibujar de cada uno en un instante. Durante una cascada, la vida que se
// muestra baja con cada derrumbe de su celda (los `golpes` del cuadro) y el enemigo que llega a 0 cae ahí mismo,
// antes de que el núcleo lo quite del estado al terminar la tirada.
import { ENEMIGOS } from '@pila/core';
import type { Estado, IdEnemigo } from '@pila/core';
import type { Cuadro, Marcha } from './cascada.ts';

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
  /** Opacidad, de 0 a 1: los que llegan aparecen y los que escapan se desvanecen. */
  readonly opacidad: number;
  /** Si está escapando por abajo (se dibuja en el color de peligro). */
  readonly escapando: boolean;
  /** Vista previa mientras se coloca: la vida que perdería con la mano colocada (0 si ninguna) y si caería. */
  readonly danoPrevisto: number;
  readonly caeriaPrevisto: boolean;
};

/**
 * Los enemigos de `estado` (ninguno fuera del modo Avalancha), con la vida y los golpes del cuadro de la cascada en
 * curso, si lo hay; cada golpe quita `danoPorGolpe` vidas (2 en una tirada en fiebre).
 */
export function describirEnemigos(
  estado: Estado,
  cuadro: Cuadro | null = null,
  prevision: ReadonlyMap<number, { readonly dano: number; readonly cae: boolean }> = new Map(),
  danoPorGolpe = 1,
): EnemigoDescrito[] {
  const a = estado.avalancha;
  if (a === undefined) return [];
  const lado = estado.config.lado;
  const golpes = new Map((cuadro?.golpes ?? []).map((g) => [`${g.x},${g.y}`, g.veces]));
  const impactos = new Map((cuadro?.impactos ?? []).map((i) => [`${i.x},${i.y}`, i.progreso]));
  return a.enemigos.map((e) => {
    const def = ENEMIGOS[e.tipo];
    const clave = `${e.x},${e.y}`;
    const vida = Math.max(0, e.vida - (golpes.get(clave) ?? 0) * danoPorGolpe);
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
      opacidad: 1,
      escapando: false,
      danoPrevisto: Math.min(vida, prevision.get(e.id)?.dano ?? 0),
      caeriaPrevisto: prevision.get(e.id)?.cae ?? false,
    };
  });
}

/** Sale rápido y se pasa un poco antes de asentarse. */
const conRebote = (u: number): number => {
  const c = 1.7;
  const v = u - 1;
  return 1 + (c + 1) * v ** 3 + c * v ** 2;
};

/**
 * Los bichos durante la marcha, con avance `u` de 0 a 1: los de `despues` (el estado tras la tirada) van de su celda
 * de antes a la nueva dando un saltito, los que llegan bajan desde fuera del tablero apareciendo y los que escapan
 * (de `antes`) caen por abajo desvaneciéndose. Las posiciones son fraccionarias, en unidades de celda.
 */
export function describirMarcha(antes: Estado, despues: Estado, marcha: Marcha, u: number): EnemigoDescrito[] {
  const t = Math.min(1, Math.max(0, u));
  const base = describirEnemigos(despues);
  const avances = new Map(marcha.avances.map((a) => [a.id, a]));
  const llegadas = new Set(marcha.llegadas.map((l) => l.id));
  const lista: EnemigoDescrito[] = base.map((e) => {
    const avance = avances.get(e.id);
    if (avance !== undefined) {
      const k = conRebote(t);
      const salto = 0.28 * Math.sin(Math.PI * t);
      return { ...e, x: avance.desde.x + (avance.hacia.x - avance.desde.x) * k, y: avance.desde.y + (avance.hacia.y - avance.desde.y) * k - salto };
    }
    if (llegadas.has(e.id)) return { ...e, y: e.y - 0.9 * (1 - conRebote(t)), opacidad: Math.min(1, t * 2) };
    return e;
  });
  const deAntes = new Map(describirEnemigos(antes).map((e) => [e.id, e]));
  for (const escape of marcha.escapes) {
    const e = deAntes.get(escape.id);
    if (e === undefined) continue;
    lista.push({ ...e, y: escape.y + 1.1 * t * t, opacidad: 1 - t, escapando: true, peligro: false });
  }
  return lista;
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
