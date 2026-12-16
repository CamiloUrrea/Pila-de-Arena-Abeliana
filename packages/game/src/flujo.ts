// Fases del flujo de la pantalla y qué entrada se acepta en cada una. Es la única fuente de verdad del bloqueo de la
// interfaz: el render calcula la fase con `faseDeFlujo` y pasa cada gesto por `permitida`. Puro y sin estado.
import type { Estado } from '@pila/core';
import { terminarRonda } from './partida.ts';
import type { EstadoPartida } from './partida.ts';

/**
 * `jugando`: se colocan granos; `animando`: hay una cascada en curso. Con la ronda terminada: `fin` en modo práctica
 * (otra ronda suelta); y en una partida, `rondaGanada` (se puede seguir), `partidaPerdida` o `partidaGanada`.
 * `ayuda`: el panel «Cómo se juega» está abierto y tapa todo lo demás (la cascada se detiene mientras tanto).
 * `repeticion`: se está viendo otra vez la última cascada (tecla R), solo visual.
 * `reanudar`: al abrir el juego con una partida guardada, el panel que ofrece continuarla o empezar una nueva tapa
 * todo lo demás.
 */
export type FaseFlujo =
  | 'jugando'
  | 'animando'
  | 'fin'
  | 'rondaGanada'
  | 'partidaPerdida'
  | 'partidaGanada'
  | 'ayuda'
  | 'repeticion'
  | 'reanudar';

/** Todas las fases, en orden, para recorrerlas. */
export const FASES_FLUJO: readonly FaseFlujo[] = [
  'jugando',
  'animando',
  'fin',
  'rondaGanada',
  'partidaPerdida',
  'partidaGanada',
  'ayuda',
  'repeticion',
  'reanudar',
];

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
  | 'copiar'
  | 'abrirAyuda'
  | 'cerrarAyuda'
  | 'repetir'
  | 'cancelarRepeticion'
  | 'retomar'
  | 'descartarGuardado';

/**
 * `animando` si hay una cascada en curso; si no, `jugando` mientras la ronda está en `colocando`. Con la ronda
 * terminada: `fin` en modo práctica (`partida` `null`) y, en una partida, la fase que le corresponde según
 * `terminarRonda` (aunque la partida aún no se haya actualizado con el resultado).
 */
export function faseDeFlujo({
  animando,
  estado,
  partida = null,
  ayuda = false,
  repeticion = false,
  reanudar = false,
}: {
  readonly animando: boolean;
  readonly estado: Estado;
  readonly partida?: EstadoPartida | null;
  /** Si el panel de ayuda está abierto: entonces la fase es `ayuda`, pase lo que pase debajo. */
  readonly ayuda?: boolean;
  /** Si se está repitiendo la última cascada: entonces la fase es `repeticion` (salvo con la ayuda abierta). */
  readonly repeticion?: boolean;
  /** Si se ofrece retomar una partida guardada: entonces la fase es `reanudar`, pase lo que pase debajo. */
  readonly reanudar?: boolean;
}): FaseFlujo {
  if (reanudar) return 'reanudar';
  if (ayuda) return 'ayuda';
  if (repeticion) return 'repeticion';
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

/**
 * Acciones aceptadas en cada fase. Fuera de la ayuda y de la repetición, el ritmo, copiar el registro y abrir la ayuda
 * se pueden usar siempre; con la ayuda abierta, solo cerrarla. Repetir la última cascada se puede al jugar y en los
 * fines (si hay una última cascada: `repeticionDisponible`); durante la repetición, solo acelerar con Espacio,
 * cancelarla y cambiar el ritmo: la partida no recibe ningún otro gesto.
 */
const PERMITIDAS: Readonly<Record<FaseFlujo, ReadonlySet<AccionFlujo>>> = {
  jugando: new Set<AccionFlujo>(['seleccionar', 'ciclar', 'colocar', 'deshacer', 'confirmar', 'ritmo', 'copiar', 'abrirAyuda', 'repetir']),
  animando: new Set<AccionFlujo>(['saltar', 'acelerar', 'ritmo', 'copiar', 'abrirAyuda']),
  fin: new Set<AccionFlujo>(['otraRonda', 'ritmo', 'copiar', 'abrirAyuda', 'repetir']),
  rondaGanada: new Set<AccionFlujo>(['siguienteRonda', 'ritmo', 'copiar', 'abrirAyuda', 'repetir']),
  partidaPerdida: new Set<AccionFlujo>(['nuevaPartida', 'ritmo', 'copiar', 'abrirAyuda', 'repetir']),
  partidaGanada: new Set<AccionFlujo>(['nuevaPartida', 'ritmo', 'copiar', 'abrirAyuda', 'repetir']),
  ayuda: new Set<AccionFlujo>(['cerrarAyuda']),
  repeticion: new Set<AccionFlujo>(['acelerar', 'cancelarRepeticion', 'ritmo']),
  reanudar: new Set<AccionFlujo>(['retomar', 'descartarGuardado']),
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
    case 'ayuda':
    case 'repeticion':
    case 'reanudar':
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

/**
 * Qué hacen la tecla de ayuda (H o ?) y Escape: H abre la ayuda (salvo durante una repetición) y la cierra si está
 * abierta; Escape la cierra o cancela la repetición. En las demás fases, Escape no hace nada (`null`).
 */
export function interpretarAyuda(fase: FaseFlujo, tecla: 'ayuda' | 'escape'): AccionFlujo | null {
  if (fase === 'reanudar') return null;
  if (fase === 'ayuda') return 'cerrarAyuda';
  if (fase === 'repeticion') return tecla === 'escape' ? 'cancelarRepeticion' : null;
  return tecla === 'ayuda' ? 'abrirAyuda' : null;
}

/** Qué significa Intro en cada fase: confirmar, saltar la animación, continuar (`accionContinuar`) o cerrar la ayuda. */
export function interpretarAceptar(fase: FaseFlujo): AccionFlujo {
  if (fase === 'reanudar') return 'retomar';
  if (fase === 'ayuda') return 'cerrarAyuda';
  if (fase === 'repeticion') return 'cancelarRepeticion';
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
  if (fase === 'animando' || fase === 'repeticion') return 'acelerar';
  if (fase === 'ayuda') return repetida ? null : 'cerrarAyuda';
  if (repetida) return null;
  return interpretarAceptar(fase);
}
