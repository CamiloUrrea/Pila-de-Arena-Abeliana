// Repetición de la última cascada (tecla R, T3.8b), pura y solo visual. Se guarda en memoria lo justo para volver a
// verla (el estado de interfaz visible justo antes de confirmar y los eventos de la tirada); al repetir se reconstruye
// la misma línea de tiempo, siempre narrada y a cámara lenta, y al terminar o cancelar se vuelve exactamente al estado
// real que había, sin tocarlo. Nada de esto se guarda en el almacén.
import type { Evento, Resultado } from '@pila/core';
import { construirCascada, modoRepeticion } from './cascada.ts';
import type { ErrorCascada } from './cascada.ts';
import type { EstadoInterfaz } from './controlador.ts';
import { permitida } from './flujo.ts';
import type { FaseFlujo } from './flujo.ts';
import { CASCADA, REPETICION } from './parametros.ts';
import type { ParametrosCascada, ParametrosRepeticion } from './parametros.ts';
import { avanzar, crearReproductor, saltar } from './reproductor.ts';
import type { Reproductor } from './reproductor.ts';
import { TEMA } from './tema.ts';
import type { Tema } from './tema.ts';

/** La última cascada que se puede volver a ver: lo que se veía justo antes de confirmar y los eventos de la tirada. */
export type UltimaCascada = { readonly antes: EstadoInterfaz; readonly eventos: readonly Evento[] };

/**
 * La cascada de una tirada como «última cascada», si tuvo al menos una explosión (una `OleadaIniciada`); si no, `null`:
 * una tirada que solo suma los granos colocados no tiene nada que repetir.
 */
export function ultimaCascada(antes: EstadoInterfaz, eventos: readonly Evento[]): UltimaCascada | null {
  return eventos.some((e) => e.tipo === 'OleadaIniciada') ? { antes, eventos } : null;
}

/**
 * Si se puede pulsar R: hay una última cascada y la fase lo permite (jugando y en los fines; no durante una cascada,
 * otra repetición ni con la ayuda abierta).
 */
export function repeticionDisponible(fase: FaseFlujo, ultima: UltimaCascada | null): boolean {
  return ultima !== null && permitida(fase, 'repetir');
}

/** Una repetición en curso: su reproductor, lo que se ve al empezarla y el estado real al que se vuelve. */
export type Repeticion = { readonly rep: Reproductor; readonly antes: EstadoInterfaz; readonly real: EstadoInterfaz };

/**
 * Empieza a repetir la última cascada: la misma tirada desde lo que se veía justo antes de confirmar, narrada y a
 * `repeticion.factorRitmo`. `real` es el estado de interfaz actual, el que se vuelve a mostrar al terminar. No muta nada.
 */
export function empezarRepeticion(
  ultima: UltimaCascada,
  real: EstadoInterfaz,
  tema: Tema = TEMA,
  parametros: ParametrosCascada = CASCADA,
  repeticion: ParametrosRepeticion = REPETICION,
): Resultado<Repeticion, ErrorCascada> {
  const { estado } = ultima.antes;
  const { lado, umbral, multiplicadorPorOleada } = estado.config;
  const cascada = construirCascada(estado.celdas, ultima.eventos, lado, umbral, multiplicadorPorOleada, tema, parametros, modoRepeticion(repeticion));
  if (!cascada.ok) return cascada;
  return { ok: true, valor: { rep: crearReproductor(cascada.valor), antes: ultima.antes, real } };
}

/** Avanza la repetición `dtMs` milisegundos de reloj a `ritmo` (el de la URL, por 4 con Espacio). */
export function avanzarRepeticion(r: Repeticion, dtMs: number, ritmo: number): Repeticion {
  return { ...r, rep: avanzar(r.rep, dtMs, ritmo) };
}

/** Cancela la repetición (Intro, Escape o clic): salta a su final. */
export function cancelarRepeticion(r: Repeticion): Repeticion {
  return { ...r, rep: saltar(r.rep) };
}

/** Al terminar o cancelar, lo que se vuelve a mostrar: exactamente el estado real de antes de repetir. */
export function terminarRepeticion(r: Repeticion): EstadoInterfaz {
  return r.real;
}
