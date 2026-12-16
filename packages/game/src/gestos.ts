// Gestos de puntero (sobre todo táctiles) como una máquina de estados pura, sin DOM ni PixiJS: `render.ts` le pasa
// cuándo se pulsa, se mueve y se suelta, con el tiempo de su reloj, y hace lo que decide. Dos gestos:
//
// - Durante una cascada (o una repetición): mantener pulsado acelera mientras dure la pulsación; un toque corto la
//   salta (o cancela la repetición).
// - Mientras se coloca, con un dedo o un lápiz: al pulsar una celda se ve la vista previa de la candidata, que sigue al
//   dedo al arrastrar; al soltar sobre una celda se coloca ahí y al soltar fuera del tablero no pasa nada. Con un
//   ratón no hace falta: la vista previa sale al pasar por encima y el clic coloca.

/** Parámetros de los gestos. */
export type ParametrosGestos = {
  /**
   * Lo que hay que mantener pulsado durante una cascada para que acelere en vez de saltar, en milisegundos. Más alto:
   * menos aceleraciones sin querer, pero tarda más en notarse. Más bajo: un toque algo lento ya no salta.
   */
  readonly mantenerMs: number;
};

export const GESTOS: ParametrosGestos = { mantenerMs: 250 };

/** Una celda de la rejilla, `{ x, y }` como en `celdas[y][x]`. */
export type CeldaGesto = { readonly x: number; readonly y: number };

/** El gesto en curso. */
export type Gesto =
  | { readonly tipo: 'ninguno' }
  /** Pulsado durante una cascada desde `desdeMs`; `acelerando` cuando ya pasó `mantenerMs`. */
  | { readonly tipo: 'cascada'; readonly desdeMs: number; readonly acelerando: boolean }
  /** Pulsado sobre el tablero mientras se coloca: la celda bajo el dedo, o `null` si salió del tablero. */
  | { readonly tipo: 'celda'; readonly celda: CeldaGesto | null };

export const SIN_GESTO: Gesto = { tipo: 'ninguno' };

/** Dónde empieza una pulsación, según la fase y lo que hay debajo (lo decide quien llama). */
export type InicioGesto =
  /** Durante una cascada o una repetición (fuera del botón de ayuda). */
  | { readonly tipo: 'cascada' }
  /** Mientras se coloca, con un dedo o un lápiz y un grano seleccionado, sobre esta celda. */
  | { readonly tipo: 'celda'; readonly celda: CeldaGesto }
  /** Cualquier otra cosa: el clic o toque normal se encarga. */
  | { readonly tipo: 'otro' };

/** Lo que hay que hacer al soltar. */
export type DecisionGesto =
  /** Nada que hacer (no había gesto, o era una aceleración que ya terminó). */
  | { readonly tipo: 'ninguna' }
  /** Un toque corto durante la cascada: saltarla (o cancelar la repetición). */
  | { readonly tipo: 'saltar' }
  /** Soltar sobre una celda al colocar: colocar ahí el grano seleccionado. */
  | { readonly tipo: 'colocar'; readonly celda: CeldaGesto }
  /** Soltar fuera del tablero al colocar: no colocar. */
  | { readonly tipo: 'cancelar' };

/** Empieza un gesto en `ahoraMs`. Fuera de una cascada o de una celda no hay gesto. */
export function empezarGesto(inicio: InicioGesto, ahoraMs: number): Gesto {
  switch (inicio.tipo) {
    case 'cascada':
      return { tipo: 'cascada', desdeMs: ahoraMs, acelerando: false };
    case 'celda':
      return { tipo: 'celda', celda: inicio.celda };
    case 'otro':
      return SIN_GESTO;
  }
}

/** Avanza el reloj: una pulsación durante la cascada pasa a acelerar cuando dura `mantenerMs` o más. */
export function avanzarGesto(g: Gesto, ahoraMs: number, parametros: ParametrosGestos = GESTOS): Gesto {
  if (g.tipo !== 'cascada' || g.acelerando || !(ahoraMs - g.desdeMs >= parametros.mantenerMs)) return g;
  return { ...g, acelerando: true };
}

/** El dedo se movió: en el gesto de celda, la celda bajo él (o `null` fuera del tablero). */
export function moverGesto(g: Gesto, celda: CeldaGesto | null): Gesto {
  if (g.tipo !== 'celda') return g;
  if (g.celda?.x === celda?.x && g.celda?.y === celda?.y) return g;
  return { tipo: 'celda', celda };
}

/** Si el gesto está acelerando la cascada. */
export function acelera(g: Gesto): boolean {
  return g.tipo === 'cascada' && g.acelerando;
}

/** La celda de la vista previa del gesto, o `null` si no hay. */
export function celdaDeGesto(g: Gesto): CeldaGesto | null {
  return g.tipo === 'celda' ? g.celda : null;
}

/**
 * Se suelta en `ahoraMs`: un toque más corto que `mantenerMs` durante la cascada la salta; uno más largo ya aceleró y
 * no hace nada más. Al colocar, se coloca en la celda bajo el dedo, si la hay. Tras soltar no queda gesto.
 */
export function soltarGesto(g: Gesto, ahoraMs: number, parametros: ParametrosGestos = GESTOS): DecisionGesto {
  switch (g.tipo) {
    case 'ninguno':
      return { tipo: 'ninguna' };
    case 'cascada':
      return acelera(avanzarGesto(g, ahoraMs, parametros)) ? { tipo: 'ninguna' } : { tipo: 'saltar' };
    case 'celda':
      return g.celda === null ? { tipo: 'cancelar' } : { tipo: 'colocar', celda: g.celda };
  }
}
