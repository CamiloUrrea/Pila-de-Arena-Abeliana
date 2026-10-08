// Resumen puro de una sesión a partir de sus registros, en el orden en que se jugaron.
import type { RegistroRonda } from './registro.ts';

export type ResumenSesion = {
  readonly rondas: number;
  readonly ganadas: number;
  readonly perdidas: number;
  /** Victorias consecutivas contadas desde la última ronda hacia atrás; una derrota la rompe. */
  readonly rachaActual: number;
  readonly mejorRacha: number;
  /** Registros en los que el jugador pulsó continuar. */
  readonly pidioOtra: number;
  /** Partidas distintas con alguna ronda registrada (las rondas de práctica no cuentan). */
  readonly partidas: number;
  /** La mayor ronda de partida registrada (`rondaPartida`), o 0 si no hay ninguna. */
  readonly mejorRonda: number;
};

export function resumenSesion(registros: readonly RegistroRonda[]): ResumenSesion {
  let ganadas = 0;
  let racha = 0;
  let mejorRacha = 0;
  let pidioOtra = 0;
  let mejorRonda = 0;
  const partidas = new Set<number>();
  for (const r of registros) {
    if (r.partida !== null) partidas.add(r.partida);
    if (r.rondaPartida !== null) mejorRonda = Math.max(mejorRonda, r.rondaPartida);
    if (r.resultado === 'ganada') {
      ganadas++;
      racha++;
      mejorRacha = Math.max(mejorRacha, racha);
    } else {
      racha = 0;
    }
    if (r.pidioOtra) pidioOtra++;
  }
  return {
    rondas: registros.length,
    ganadas,
    perdidas: registros.length - ganadas,
    rachaActual: racha,
    mejorRacha,
    pidioOtra,
    partidas: partidas.size,
    mejorRonda,
  };
}
