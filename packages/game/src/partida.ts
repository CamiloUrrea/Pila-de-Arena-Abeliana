// Flujo puro de una partida: en qué ronda va, qué pasa al ganar o perder cada una y el resumen final. El número de
// rondas, el lado y la configuración de cada ronda se leen de la curva del núcleo (`CURVA_PARTIDA` por defecto, la
// del modo Avalancha); nada aquí supone un número fijo de rondas. La partida vive en memoria: no se guarda.
import { CURVA_AVALANCHA, IDS_PODER, PODERES_AVALANCHA, aplicarPoderes, barajar, configDeRonda, derivarFlujo } from '@pila/core';
import type { Config, CurvaPartida, ErrorConfig, ErrorCurva, IdPoder, Resultado } from '@pila/core';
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
  /** Poderes elegidos al ganar rondas, en orden; se aplican a la configuración de cada ronda siguiente. */
  readonly poderes: readonly IdPoder[];
  /** Si ya se usó el revivir de la partida (una vez por partida). */
  readonly revivida?: true;
  /** Fecha («AAAA-MM-DD») si es la partida del desafío diario de ese día. */
  readonly diario?: string;
};

/** La curva de la partida del juego: la del modo Avalancha. */
export const CURVA_PARTIDA: CurvaPartida = CURVA_AVALANCHA;

/** Los poderes que se ofrecen en la partida: los del modo Avalancha si la curva tiene horda, si no todos. */
function poderesDe(curva: CurvaPartida): readonly IdPoder[] {
  return curva.rondas.some((c) => c.horda !== undefined) ? PODERES_AVALANCHA : IDS_PODER;
}

/** Cuántos poderes se ofrecen al ganar una ronda (o menos, si quedan menos sin elegir). */
export const PODERES_OFRECIDOS = 3;

/** Desplazamiento de la «ronda» con la que se deriva la semilla de las ofertas, lejos de las rondas reales. */
const OFFSET_OFERTA = 0x4f46;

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
  return { ok: true, valor: { semilla, ronda: rondaInicial, rondas: curva.rondas.length, fase: 'jugando', poderes: [] } };
}

/** Error de `configDeRondaActual`: la ronda no está en la curva, o los poderes dan una configuración inválida. */
export type ErrorConfigPartida = ErrorCurva | { readonly tipo: 'PoderesInvalidos'; readonly error: ErrorConfig };

/** Configuración de la ronda en curso: la de la curva con los poderes de la partida aplicados. */
export function configDeRondaActual(p: EstadoPartida, curva: CurvaPartida = CURVA_PARTIDA): Resultado<Config, ErrorConfigPartida> {
  const base = configDeRonda(p.ronda, curva);
  if (!base.ok) return base;
  const conPoderes = aplicarPoderes(base.valor, p.poderes);
  return conPoderes.ok ? conPoderes : { ok: false, error: { tipo: 'PoderesInvalidos', error: conPoderes.error } };
}

/**
 * Los poderes que se ofrecen al ganar la ronda en curso: hasta `PODERES_OFRECIDOS` de los que la partida aún no
 * tiene, barajados con un flujo derivado de la semilla de la partida y la ronda. Es determinista: la misma partida
 * ofrece siempre lo mismo, también al retomarla. Fuera de `rondaGanada` no se ofrece nada.
 */
export function ofertaPoderes(p: EstadoPartida, curva: CurvaPartida = CURVA_PARTIDA): readonly IdPoder[] {
  if (p.fase !== 'rondaGanada') return [];
  const libres = poderesDe(curva).filter((id) => !p.poderes.includes(id));
  const [barajados] = barajar(libres, derivarFlujo(semillaDeRonda(p.semilla, OFFSET_OFERTA + p.ronda), 'mazo'));
  return barajados.slice(0, PODERES_OFRECIDOS);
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

/**
 * Pasa a la ronda siguiente tras ganar una, con el poder elegido si es uno de los ofrecidos (`ofertaPoderes`); otro
 * poder, o ninguno, se ignora. Solo desde `rondaGanada`; en otra fase no cambia nada.
 */
export function siguienteRonda(p: EstadoPartida, poder: IdPoder | null = null): EstadoPartida {
  if (p.fase !== 'rondaGanada') return p;
  const valido = poder !== null && ofertaPoderes(p).includes(poder);
  return { ...p, ronda: p.ronda + 1, fase: 'jugando', poderes: valido ? [...p.poderes, poder] : p.poderes };
}

/** Si se puede revivir: la partida se perdió y aún no se usó el revivir. */
export function puedeRevivir(p: EstadoPartida): boolean {
  return p.fase === 'perdida' && p.revivida !== true;
}

/**
 * Revive la partida perdida: vuelve a jugar la ronda en la que se perdió desde el principio (la misma ronda, con sus
 * poderes y su semilla), una sola vez por partida. Si no se puede, no cambia nada.
 */
export function revivir(p: EstadoPartida): EstadoPartida {
  return puedeRevivir(p) ? { ...p, fase: 'jugando', revivida: true } : p;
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
