// Gestos de puntero (sobre todo táctiles) como una máquina de estados pura, sin DOM ni PixiJS: `render.ts` le pasa
// cuándo se pulsa, se mueve y se suelta, con el tiempo de su reloj, y hace lo que decide. Dos gestos:
//
// - Durante una cascada (o una repetición): mantener pulsado acelera mientras dure la pulsación; un toque corto la
//   salta (o cancela la repetición).
// - Mientras se coloca, con un dedo o un lápiz: al pulsar una celda se ve la vista previa de la candidata, que sigue al
//   dedo al arrastrar; al soltar sobre una celda se coloca ahí y al soltar fuera del tablero no pasa nada. Con un
//   ratón no hace falta: la vista previa sale al pasar por encima y el clic coloca.
// - Mientras se coloca, con cualquier puntero: se pulsa una ficha sin colocar de la mano y se arrastra hasta una
//   celda; al soltar sobre ella se coloca ahí. Si el puntero apenas se movió, es un toque normal sobre la ficha.

/** Parámetros de los gestos. */
export type ParametrosGestos = {
  /**
   * Lo que hay que mantener pulsado durante una cascada para que acelere en vez de saltar, en milisegundos. Más alto:
   * menos aceleraciones sin querer, pero tarda más en notarse. Más bajo: un toque algo lento ya no salta.
   */
  readonly mantenerMs: number;
  /**
   * Lo que hay que mover el puntero desde una ficha, en píxeles, para que deje de ser un toque y pase a ser un
   * arrastre. Más alto: menos arrastres sin querer al tocar; más bajo: el arrastre empieza antes.
   */
  readonly arrastreMinimoPx: number;
};

export const GESTOS: ParametrosGestos = { mantenerMs: 250, arrastreMinimoPx: 10 };

/** Un punto de la pantalla, en píxeles. */
export type PuntoGesto = { readonly x: number; readonly y: number };

/** Una celda de la rejilla, `{ x, y }` como en `celdas[y][x]`. */
export type CeldaGesto = { readonly x: number; readonly y: number };

/** El gesto en curso. */
export type Gesto =
  | { readonly tipo: 'ninguno' }
  /** Pulsado durante una cascada desde `desdeMs`; `acelerando` cuando ya pasó `mantenerMs`. */
  | { readonly tipo: 'cascada'; readonly desdeMs: number; readonly acelerando: boolean }
  /** Pulsado sobre el tablero mientras se coloca: la celda bajo el dedo, o `null` si salió del tablero. */
  | { readonly tipo: 'celda'; readonly celda: CeldaGesto | null }
  /**
   * Pulsado sobre la ficha `indice` de la mano mientras se coloca: dónde empezó, dónde está ahora el puntero, si ya
   * es un arrastre y la celda bajo la ficha arrastrada (o `null` fuera del tablero).
   */
  | {
      readonly tipo: 'ficha';
      readonly indice: number;
      readonly origen: PuntoGesto;
      readonly punto: PuntoGesto;
      readonly arrastrando: boolean;
      readonly celda: CeldaGesto | null;
    };

export const SIN_GESTO: Gesto = { tipo: 'ninguno' };

/** Dónde empieza una pulsación, según la fase y lo que hay debajo (lo decide quien llama). */
export type InicioGesto =
  /** Durante una cascada o una repetición (fuera del botón de ayuda). */
  | { readonly tipo: 'cascada' }
  /** Mientras se coloca, con un dedo o un lápiz y un grano seleccionado, sobre esta celda. */
  | { readonly tipo: 'celda'; readonly celda: CeldaGesto }
  /** Mientras se coloca, con cualquier puntero, sobre la ficha sin colocar `indice`, en `punto`. */
  | { readonly tipo: 'ficha'; readonly indice: number; readonly punto: PuntoGesto }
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
  | { readonly tipo: 'cancelar' }
  /** Soltar una ficha arrastrada sobre una celda: colocar ahí el grano `indice`. */
  | { readonly tipo: 'colocarFicha'; readonly indice: number; readonly celda: CeldaGesto }
  /** Soltar una ficha sin haberla arrastrado: es un toque normal, que atiende quien llama. */
  | { readonly tipo: 'toque' };

/** Empieza un gesto en `ahoraMs`. Fuera de una cascada o de una celda no hay gesto. */
export function empezarGesto(inicio: InicioGesto, ahoraMs: number): Gesto {
  switch (inicio.tipo) {
    case 'cascada':
      return { tipo: 'cascada', desdeMs: ahoraMs, acelerando: false };
    case 'celda':
      return { tipo: 'celda', celda: inicio.celda };
    case 'ficha':
      return { tipo: 'ficha', indice: inicio.indice, origen: inicio.punto, punto: inicio.punto, arrastrando: false, celda: null };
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

/**
 * El puntero se movió a `punto` con una ficha pulsada: pasa a ser un arrastre cuando se aleja `arrastreMinimoPx` o más
 * del origen (y ya no vuelve a ser un toque), y `celda` es la celda bajo la ficha arrastrada. Sin cambios devuelve el
 * mismo gesto. Los demás gestos no cambian.
 */
export function moverFicha(g: Gesto, punto: PuntoGesto, celda: CeldaGesto | null, parametros: ParametrosGestos = GESTOS): Gesto {
  if (g.tipo !== 'ficha') return g;
  const arrastrando = g.arrastrando || Math.hypot(punto.x - g.origen.x, punto.y - g.origen.y) >= parametros.arrastreMinimoPx;
  const celdaNueva = arrastrando ? celda : null;
  if (punto.x === g.punto.x && punto.y === g.punto.y && arrastrando === g.arrastrando && celdaNueva?.x === g.celda?.x && celdaNueva?.y === g.celda?.y) {
    return g;
  }
  return { ...g, punto, arrastrando, celda: celdaNueva };
}

/** La ficha que se está arrastrando y dónde, o `null` si no se arrastra ninguna. */
export function fichaArrastrada(g: Gesto): { readonly indice: number; readonly punto: PuntoGesto } | null {
  return g.tipo === 'ficha' && g.arrastrando ? { indice: g.indice, punto: g.punto } : null;
}

/** Si el gesto está acelerando la cascada. */
export function acelera(g: Gesto): boolean {
  return g.tipo === 'cascada' && g.acelerando;
}

/** La celda de la vista previa del gesto, o `null` si no hay. */
export function celdaDeGesto(g: Gesto): CeldaGesto | null {
  if (g.tipo === 'ficha') return g.celda;
  return g.tipo === 'celda' ? g.celda : null;
}

/**
 * Se suelta en `ahoraMs`: un toque más corto que `mantenerMs` durante la cascada la salta; uno más largo ya aceleró y
 * no hace nada más. Al colocar, se coloca en la celda bajo el dedo, si la hay. Una ficha arrastrada se coloca en la celda
 * bajo ella (o se cancela fuera del tablero); una ficha sin arrastrar es un toque. Tras soltar no queda gesto.
 */
export function soltarGesto(g: Gesto, ahoraMs: number, parametros: ParametrosGestos = GESTOS): DecisionGesto {
  switch (g.tipo) {
    case 'ninguno':
      return { tipo: 'ninguna' };
    case 'cascada':
      return acelera(avanzarGesto(g, ahoraMs, parametros)) ? { tipo: 'ninguna' } : { tipo: 'saltar' };
    case 'celda':
      return g.celda === null ? { tipo: 'cancelar' } : { tipo: 'colocar', celda: g.celda };
    case 'ficha':
      if (!g.arrastrando) return { tipo: 'toque' };
      return g.celda === null ? { tipo: 'cancelar' } : { tipo: 'colocarFicha', indice: g.indice, celda: g.celda };
  }
}
