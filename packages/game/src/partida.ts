// Flujo puro de una partida: en qué ronda va, qué pasa al ganar o perder cada una y el resumen final. El número de
// rondas, el lado y la configuración de cada ronda se leen de la curva del núcleo (`CURVA_PARTIDA`); nada aquí supone
// 8 rondas. La partida vive en memoria: no se guarda.
import { CURVA_PARTIDA, configDeRonda } from '@pila/core';
import type { Config, CurvaPartida, ErrorCurva, Resultado } from '@pila/core';
import type { RegistroRonda } from './registro.ts';

/**
 * `jugando`: hay una ronda en curso. `rondaGanada`: se ganó una ronda que no es la última y se puede seguir.
 * `ganada`: se ganó la última ronda. `perdida`: se perdió una ronda, y con ella la partida.
 */
export type FasePartida = 'jugando' | 'rondaGanada' | 'ganada' | 'perdida';

export type EstadoPartida = {
  /** Semilla de la partida (`?semilla=`); la de cada ronda se deriva con `semillaDeRonda`. */
  readonly semilla: number;
  /** Ronda en curso (o la última jugada), desde 1. */
  readonly ronda: number;
  /** Rondas de la curva. */
  readonly rondas: number;
  readonly fase: FasePartida;
};

/**
 * Partida nueva en la ronda `rondaInicial` (1 por defecto; `?ronda=` permite empezar más adelante). Una ronda fuera de
 * la curva devuelve `RondaFueraDeCurva`. Nunca lanza.
 */
export function crearPartida(
  semilla: number,
  rondaInicial = 1,
  curva: CurvaPartida = CURVA_PARTIDA,
): Resultado<EstadoPartida, ErrorCurva> {
  const config = configDeRonda(rondaInicial, curva);
  if (!config.ok) return config;
  return { ok: true, valor: { semilla, ronda: rondaInicial, rondas: curva.rondas.length, fase: 'jugando' } };
}

/** Configuración de la ronda en curso, de la curva. */
export function configDeRondaActual(p: EstadoPartida, curva: CurvaPartida = CURVA_PARTIDA): Resultado<Config, ErrorCurva> {
  return configDeRonda(p.ronda, curva);
}

/**
 * Configuración de la ronda siguiente, para anunciarla al ganar una ronda; `null` si la ronda en curso es la última.
 */
export function configSiguiente(p: EstadoPartida, curva: CurvaPartida = CURVA_PARTIDA): Config | null {
  const r = configDeRonda(p.ronda + 1, curva);
  return r.ok ? r.valor : null;
}

/**
 * Semilla de la ronda `ronda` de la partida con semilla `semillaPartida`: una función pura de 32 bits, sin flujos de
 * azar del núcleo. Suma a la semilla la ronda por la constante áurea (`0x9E3779B9`) y aplica el finalizador de
 * MurmurHash3, que es una biyección de 32 bits: con la misma semilla de partida, dos rondas distintas (de 1 a 2^32)
 * dan siempre semillas distintas.
 */
export function semillaDeRonda(semillaPartida: number, ronda: number): number {
  let h = (semillaPartida + Math.imul(ronda, 0x9e3779b9)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * La ronda en curso terminó con `resultado`: ganar una ronda que no es la última deja seguir (`rondaGanada`), ganar
 * la última gana la partida y perder cualquiera la pierde. Fuera de `jugando` no cambia nada.
 */
export function terminarRonda(p: EstadoPartida, resultado: 'ganada' | 'perdida'): EstadoPartida {
  if (p.fase !== 'jugando') return p;
  if (resultado === 'perdida') return { ...p, fase: 'perdida' };
  return { ...p, fase: p.ronda < p.rondas ? 'rondaGanada' : 'ganada' };
}

/** Pasa a la ronda siguiente tras ganar una. Solo desde `rondaGanada`; en otra fase no cambia nada. */
export function siguienteRonda(p: EstadoPartida): EstadoPartida {
  if (p.fase !== 'rondaGanada') return p;
  return { ...p, ronda: p.ronda + 1, fase: 'jugando' };
}

/** Si la partida terminó, ganada o perdida. */
export function partidaTerminada(p: EstadoPartida): boolean {
  return p.fase === 'ganada' || p.fase === 'perdida';
}

export type ResumenPartida = {
  /** Rondas ganadas de la partida. */
  readonly rondasSuperadas: number;
  /** La mayor ronda jugada, o 0 sin registros. */
  readonly rondaAlcanzada: number;
  /** Suma de los puntos finales de cada ronda jugada, en centésimas. */
  readonly puntosAcumulados: number;
  /** El mayor número de derrumbes en una sola tirada de la partida. */
  readonly avalanchaMax: number;
};

/** Resumen de una partida a partir de los registros de sus rondas (los que tienen su `partida`, de una sesión). */
export function resumenPartida(registros: readonly RegistroRonda[]): ResumenPartida {
  let rondasSuperadas = 0;
  let rondaAlcanzada = 0;
  let puntosAcumulados = 0;
  let avalanchaMax = 0;
  for (const r of registros) {
    if (r.resultado === 'ganada') rondasSuperadas++;
    rondaAlcanzada = Math.max(rondaAlcanzada, r.rondaPartida ?? 0);
    puntosAcumulados += r.puntos;
    avalanchaMax = Math.max(avalanchaMax, r.avalanchaMax);
  }
  return { rondasSuperadas, rondaAlcanzada, puntosAcumulados, avalanchaMax };
}
