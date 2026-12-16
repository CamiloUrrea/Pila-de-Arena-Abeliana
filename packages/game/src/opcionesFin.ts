// Las opciones con botón grande del fin de ronda, puras: los poderes al ganar una ronda que no es la última y, al
// terminar la partida, «Revivir» (si se perdió y aún se puede), «Nueva partida» y «Desafío diario». Cada una dice qué continuación pide.
import type { Estado, IdPoder } from '@pila/core';
import type { Continuacion } from './juego.ts';
import { ofertaPoderes, puedeRevivir } from './partida.ts';
import type { EstadoPartida } from './partida.ts';
import { TEXTOS, describirPoder } from './textos.ts';

export type OpcionFin = {
  readonly nombre: string;
  readonly descripcion: string;
  readonly continuacion: Continuacion;
  /** El poder elegido, en las opciones de poder. */
  readonly poder: IdPoder | null;
};

/**
 * Las opciones del fin de la ronda `estado` en la partida `partida` (ninguna en práctica o con la ronda en juego). La
 * escena puede no estar aún en la fase de fin de la partida: se deduce de la fase del estado.
 */
export function opcionesFin(estado: Estado, partida: EstadoPartida | null): readonly OpcionFin[] {
  if (partida === null) return [];
  if (estado.fase === 'ganada' && partida.ronda < partida.rondas) {
    return ofertaPoderes({ ...partida, fase: 'rondaGanada' }).map((id) => ({ ...describirPoder(id), continuacion: 'siguienteRonda', poder: id }));
  }
  if (estado.fase === 'ganada' || estado.fase === 'perdida') {
    // La partida terminó: revivir (si aún se puede), una partida nueva o el desafío del día.
    const revive: OpcionFin[] =
      estado.fase === 'perdida' && puedeRevivir({ ...partida, fase: 'perdida' })
        ? [{ nombre: TEXTOS.revivir.nombre, descripcion: TEXTOS.revivir.descripcion(partida.ronda), continuacion: 'revivir', poder: null }]
        : [];
    return [
      ...revive,
      { ...TEXTOS.nuevaPartidaOpcion, continuacion: 'nuevaPartida', poder: null },
      { ...TEXTOS.desafioDiario, continuacion: 'desafioDiario', poder: null },
    ];
  }
  return [];
}
