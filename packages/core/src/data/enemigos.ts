// Los enemigos del modo Avalancha como datos: cuánta vida tienen, cada cuántas tiradas avanzan y cuántas filas
// bajan cada vez. Las reglas que los mueven y los dañan están en `avalancha.ts` y no dependen de cada tipo.
import type { DefinicionEnemigo, IdEnemigo } from '../tipos.ts';

/** Los tipos de enemigo, en su orden canónico. */
export const IDS_ENEMIGO: readonly IdEnemigo[] = ['escarabajo', 'caparazon', 'avispa'];

/** Si un texto es el identificador de un tipo de enemigo. */
export function esIdEnemigo(valor: unknown): valor is IdEnemigo {
  return IDS_ENEMIGO.some((id) => id === valor);
}

/**
 * - Escarabajo: el básico. 2 de vida; baja una fila cada tirada.
 * - Caparazón: lento y duro. 5 de vida; baja una fila cada 2 tiradas.
 * - Avispa: frágil y rápida. 1 de vida; baja dos filas cada tirada.
 */
export const ENEMIGOS: Readonly<Record<IdEnemigo, DefinicionEnemigo>> = {
  escarabajo: { id: 'escarabajo', vida: 2, avanzaCada: 1, filas: 1 },
  caparazon: { id: 'caparazon', vida: 5, avanzaCada: 2, filas: 1 },
  avispa: { id: 'avispa', vida: 1, avanzaCada: 1, filas: 2 },
};
