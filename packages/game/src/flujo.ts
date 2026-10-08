// Fases del flujo de la pantalla y qué entrada se acepta en cada una. Es la única fuente de verdad del bloqueo de la
// interfaz: el render calcula la fase con `faseDeFlujo` y pasa cada gesto por `permitida`. Puro y sin estado.
import type { Estado } from '@pila/core';
import { terminarRonda } from './partida.ts';
import type { EstadoPartida } from './partida.ts';

/**
 * `jugando`: se colocan granos; `animando`: hay una cascada en curso. Con la ronda terminada: `fin` en modo práctica
 * (otra ronda suelta); y en una partida, `rondaGanada` (se puede seguir), `partidaPerdida` o `partidaGanada`.
 */
export type FaseFlujo = 'jugando' | 'animando' | 'fin' | 'rondaGanada' | 'partidaPerdida' | 'partidaGanada';

/** Todas las fases, en orden, para recorrerlas. */
export const FASES_FLUJO: readonly FaseFlujo[] = ['jugando', 'animando', 'fin', 'rondaGanada', 'partidaPerdida', 'partidaGanada'];

/** Acciones de entrada de la interfaz, ya traducidas de teclas y clics. */
export type AccionFlujo =
  | 'seleccionar'
  | 'ciclar'
  | 'colocar'
  | 'deshacer'
  | 'confirmar'
  | 'ritmo'
  | 'saltar'
  | 'acelerar'
  | 'otraRonda'
  | 'siguienteRonda'
  | 'nuevaPartida'
  | 'copiar';

/**
 * `animando` si hay una cascada en curso; si no, `jugando` mientras la ronda está en `colocando`. Con la ronda
 * terminada: `fin` en modo práctica (`partida` `null`) y, en una partida, la fase que le corresponde según
 * `terminarRonda` (aunque la partida aún no se haya actualizado con el resultado).
 */
export function faseDeFlujo({
  animando,
  estado,
  partida = null,
}: {
  readonly animando: boolean;
  readonly estado: Estado;
  readonly partida?: EstadoPartida | null;
}): FaseFlujo {
  if (animando) return 'animando';
  if (estado.fase === 'colocando') return 'jugando';
  if (partida === null) return 'fin';
  const tras = partida.fase === 'jugando' ? terminarRonda(partida, estado.fase) : partida;
  switch (tras.fase) {
    case 'rondaGanada':
      return 'rondaGanada';
    case 'ganada':
      return 'partidaGanada';
    case 'perdida':
    case 'jugando':
      return 'partidaPerdida';
  }
}

/** Acciones aceptadas en cada fase; el ritmo y copiar el registro se pueden usar siempre. */
const PERMITIDAS: Readonly<Record<FaseFlujo, ReadonlySet<AccionFlujo>>> = {
  jugando: new Set<AccionFlujo>(['seleccionar', 'ciclar', 'colocar', 'deshacer', 'confirmar', 'ritmo', 'copiar']),
  animando: new Set<AccionFlujo>(['saltar', 'acelerar', 'ritmo', 'copiar']),
  fin: new Set<AccionFlujo>(['otraRonda', 'ritmo', 'copiar']),
  rondaGanada: new Set<AccionFlujo>(['siguienteRonda', 'ritmo', 'copiar']),
  partidaPerdida: new Set<AccionFlujo>(['nuevaPartida', 'ritmo', 'copiar']),
  partidaGanada: new Set<AccionFlujo>(['nuevaPartida', 'ritmo', 'copiar']),
};

/** Si la acción se acepta en la fase. Cualquier combinación que no esté en la tabla se rechaza. */
export function permitida(fase: FaseFlujo, accion: AccionFlujo): boolean {
  return PERMITIDAS[fase].has(accion);
}

/**
 * Qué significa «continuar» (el botón del fin, Intro, Espacio o `R`) en cada fase de fin: otra ronda en práctica,
 * siguiente ronda tras ganar una y nueva partida al terminar la partida. Fuera de un fin, `null`.
 */
export function accionContinuar(fase: FaseFlujo): AccionFlujo | null {
  switch (fase) {
    case 'fin':
      return 'otraRonda';
    case 'rondaGanada':
      return 'siguienteRonda';
    case 'partidaPerdida':
    case 'partidaGanada':
      return 'nuevaPartida';
    case 'jugando':
    case 'animando':
      return null;
  }
}

/**
 * Si en esta fase la ronda ha terminado y hay que avisar a quien lleva el juego (`alFinDeRonda`): en todos los fines,
 * el de práctica y los tres de una partida. Es exactamente cuando hay algo con lo que continuar.
 */
export function esFinDeRonda(fase: FaseFlujo): boolean {
  return accionContinuar(fase) !== null;
}

/** Qué significa Intro en cada fase: confirmar, saltar la animación o continuar (`accionContinuar`). */
export function interpretarAceptar(fase: FaseFlujo): AccionFlujo {
  if (fase === 'jugando') return 'confirmar';
  if (fase === 'animando') return 'saltar';
  return accionContinuar(fase) ?? 'confirmar';
}

/**
 * Qué significa pulsar Espacio en cada fase: confirmar al jugar, acelerar la cascada mientras se mantiene (también
 * en sus repeticiones automáticas) y continuar en un fin. Fuera de la cascada, una repetición automática no
 * significa nada (`null`): así, mantener Espacio tras confirmar acelera la cascada sin continuar al final.
 */
export function interpretarEspacio(fase: FaseFlujo, repetida: boolean): AccionFlujo | null {
  if (fase === 'animando') return 'acelerar';
  if (repetida) return null;
  return interpretarAceptar(fase);
}
