// Confirmación automática: al colocar el último grano de la mano, la tirada se confirma sola tras una espera corta, en
// la que se puede deshacer. Es pura, sin DOM ni reloj propio: `render.ts` le pasa el tiempo que avanza su ticker y
// confirma cuando le dice que venció. Confirmar a mano (botón, Intro) sigue funcionando en cualquier momento.

/** Parámetros de la confirmación automática. */
export type ParametrosAutoconfirmar = {
  /**
   * Lo que se espera, en milisegundos de juego, desde que la mano queda completa hasta confirmar. Más alto: más
   * tiempo para arrepentirse, pero más espera en cada tirada. Más bajo: más ágil, pero deshacer cuesta más.
   */
  readonly esperaMs: number;
};

export const AUTOCONFIRMAR: ParametrosAutoconfirmar = { esperaMs: 1200 };

/** La cuenta atrás en curso (lo que falta, en milisegundos), o `null` si no hay ninguna. */
export type Autoconfirmacion = { readonly restanteMs: number } | null;

/**
 * La cuenta atrás que corresponde al estado: sin la mano completa (o sin poder jugar) no hay ninguna; con ella, sigue la
 * que había o empieza una nueva de `esperaMs`. Así, deshacer la cancela y volver a completar la mano la reinicia.
 */
export function programarAutoconfirmacion(
  listo: boolean,
  actual: Autoconfirmacion,
  parametros: ParametrosAutoconfirmar = AUTOCONFIRMAR,
): Autoconfirmacion {
  if (!listo) return null;
  return actual ?? { restanteMs: parametros.esperaMs };
}

/**
 * Avanza la cuenta atrás `deltaMs`, solo si `activa` (por ejemplo, no con la ayuda abierta). Cuando llega a 0 dice que
 * hay que confirmar y la cuenta desaparece. Sin cuenta, nada cambia.
 */
export function avanzarAutoconfirmacion(
  actual: Autoconfirmacion,
  deltaMs: number,
  activa: boolean,
): { readonly autoconfirmacion: Autoconfirmacion; readonly confirmar: boolean } {
  if (actual === null || !activa || !(deltaMs > 0)) return { autoconfirmacion: actual, confirmar: false };
  const restanteMs = actual.restanteMs - deltaMs;
  return restanteMs <= 0 ? { autoconfirmacion: null, confirmar: true } : { autoconfirmacion: { restanteMs }, confirmar: false };
}

/** Lo que va de la cuenta atrás, de 0 (empieza) a 1 (vence); 0 sin cuenta. */
export function progresoAutoconfirmacion(actual: Autoconfirmacion, parametros: ParametrosAutoconfirmar = AUTOCONFIRMAR): number {
  if (actual === null || !(parametros.esperaMs > 0)) return 0;
  return Math.min(1, Math.max(0, 1 - actual.restanteMs / parametros.esperaMs));
}
