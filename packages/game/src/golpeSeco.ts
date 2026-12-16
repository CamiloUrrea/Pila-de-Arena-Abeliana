// «Golpe seco»: lo que hace que cada golpe a un bicho se sienta. Puro: con el daño y las caídas vistos hasta el cuadro
// anterior y hasta este, decide cuánto se congela la cascada (hit-stop) y cuánto empuja el zoom del tablero.

export const GOLPE_SECO = {
  /** Congelado de la cascada al dañar a un bicho, en milisegundos reales. Más alto: golpe más pesado, cascada más lenta. */
  congelarGolpeMs: 55,
  /** Congelado al derribar a uno: más largo que el golpe, para que la caída pese. */
  congelarCaidaMs: 130,
  /** Duración del empujón de zoom del tablero tras un golpe. */
  zoomMs: 220,
  /** Aumento máximo del tablero en el empujón (0,035 = un 3,5 %) por golpe y por caída; se suma hasta el tope. */
  zoomGolpe: 0.015,
  zoomCaida: 0.035,
  zoomMaximo: 0.07,
} as const;

/** Lo visto de los bichos en un cuadro: daño total recibido y cuántos han caído. */
export type Vistos = { readonly dano: number; readonly caidos: number };

export type EstadoGolpe = {
  readonly vistos: Vistos;
  /** Milisegundos de congelado que quedan. */
  readonly congeladoMs: number;
  /** Empujón de zoom: amplitud y milisegundos que quedan. */
  readonly zoom: number;
  readonly zoomMs: number;
};

export const GOLPE_INICIAL: EstadoGolpe = { vistos: { dano: 0, caidos: 0 }, congeladoMs: 0, zoom: 0, zoomMs: 0 };

/** Con lo visto en el cuadro nuevo: si hay más daño o más caídas, congela y empuja el zoom. */
export function registrarGolpes(e: EstadoGolpe, ahora: Vistos): EstadoGolpe {
  const golpes = Math.max(0, ahora.dano - e.vistos.dano);
  const caidas = Math.max(0, ahora.caidos - e.vistos.caidos);
  if (golpes === 0 && caidas === 0) return { ...e, vistos: ahora };
  const congelar = caidas > 0 ? GOLPE_SECO.congelarCaidaMs : GOLPE_SECO.congelarGolpeMs;
  const actual = zoomActual(e);
  const zoom = Math.min(GOLPE_SECO.zoomMaximo, actual + golpes * GOLPE_SECO.zoomGolpe + caidas * GOLPE_SECO.zoomCaida);
  return { vistos: ahora, congeladoMs: Math.max(e.congeladoMs, congelar), zoom, zoomMs: GOLPE_SECO.zoomMs };
}

/**
 * Pasa `deltaMs` de tiempo real: devuelve el estado nuevo y cuánto de ese tiempo avanza la cascada (lo que no se
 * consume congelado). El zoom se va apagando siempre, también congelado.
 */
export function pasarTiempo(e: EstadoGolpe, deltaMs: number): { readonly golpe: EstadoGolpe; readonly avanceMs: number } {
  const congelado = Math.min(e.congeladoMs, deltaMs);
  return {
    golpe: { ...e, congeladoMs: e.congeladoMs - congelado, zoomMs: Math.max(0, e.zoomMs - deltaMs) },
    avanceMs: deltaMs - congelado,
  };
}

/** Aumento del tablero en este instante (0 sin empujón): sale de golpe y se apaga con una curva cuadrática. */
export function zoomActual(e: EstadoGolpe): number {
  if (e.zoomMs <= 0) return 0;
  const u = e.zoomMs / GOLPE_SECO.zoomMs;
  return e.zoom * u * u;
}
