// Creación pura de una ronda para la interfaz: el estado del núcleo y su estado de interfaz inicial, suelta (modo
// práctica) o como la ronda en curso de una partida.
import { CONFIG_INICIAL, crearRonda } from '@pila/core';
import type { Config, ErrorConfig, Resultado } from '@pila/core';
import { iniciarControlador } from './controlador.ts';
import type { EstadoInterfaz } from './controlador.ts';
import { SEMILLA_MAXIMA } from './parametros.ts';
import type { Modo } from './parametros.ts';
import { configDeRondaActual, crearPartida, semillaDeRonda } from './partida.ts';
import type { EstadoPartida } from './partida.ts';

const semillaValida = (semilla: number): boolean => Number.isInteger(semilla) && semilla >= 0 && semilla <= SEMILLA_MAXIMA;

/** Crea la ronda con `config` y `semilla`, o el error (de semilla con `campo: 'semilla'`, o de configuración). */
function crearConConfig(config: Config, semilla: number): Resultado<EstadoInterfaz, ErrorConfig> {
  if (!semillaValida(semilla)) {
    return { ok: false, error: { campo: 'semilla', motivo: `debe ser un entero de 0 a ${SEMILLA_MAXIMA}` } };
  }
  const ronda = crearRonda(config, semilla);
  if (!ronda.ok) return ronda;
  return { ok: true, valor: iniciarControlador(ronda.valor.estado) };
}

/**
 * Ronda suelta del modo práctica: `crearRonda({ ...CONFIG_INICIAL, lado }, semilla)` y su estado de interfaz inicial
 * (`iniciarControlador`). Una configuración inválida devuelve su error; una semilla que no sea un entero de 0 a
 * 4294967295 también devuelve un error (con `campo: 'semilla'`) en lugar del `RangeError` del núcleo. Nunca lanza.
 */
export function nuevaRonda({ lado, semilla }: { readonly lado: number; readonly semilla: number }): Resultado<EstadoInterfaz, ErrorConfig> {
  return crearConConfig({ ...CONFIG_INICIAL, lado }, semilla);
}

/**
 * La ronda en curso de una partida: la configuración de su ronda en la curva y la semilla derivada de la de la
 * partida (`semillaDeRonda`). Una ronda fuera de la curva da un error con `campo: 'ronda'`. Nunca lanza.
 */
export function rondaDePartida(partida: EstadoPartida): Resultado<EstadoInterfaz, ErrorConfig> {
  const config = configDeRondaActual(partida);
  if (!config.ok) {
    if (config.error.tipo === 'PoderesInvalidos') return { ok: false, error: { campo: `poderes.${config.error.error.campo}`, motivo: config.error.error.motivo } };
    return { ok: false, error: { campo: 'ronda', motivo: `debe ser un entero de 1 a ${config.error.rondas}` } };
  }
  return crearConConfig(config.valor, semillaDeRonda(partida.semilla, partida.ronda));
}

/** Una ronda lista para mostrar: su estado de interfaz, su partida (`null` en práctica) y la semilla de la ronda. */
export type RondaJuego = { readonly ui: EstadoInterfaz; readonly partida: EstadoPartida | null; readonly semilla: number };

/** La ronda en curso de `partida`, con su semilla derivada. */
export function rondaJuegoDePartida(partida: EstadoPartida): Resultado<RondaJuego, ErrorConfig> {
  const ronda = rondaDePartida(partida);
  if (!ronda.ok) return ronda;
  return { ok: true, valor: { ui: ronda.valor, partida, semilla: semillaDeRonda(partida.semilla, partida.ronda) } };
}

/**
 * Primera ronda de un juego nuevo con la semilla `semilla` (la de la URL o una nueva): en una partida, su ronda
 * inicial (`modo.ronda`) con la semilla de ronda derivada; en práctica, una ronda suelta con esa semilla. Nunca lanza.
 */
export function empezarJuego(modo: Modo, semilla: number): Resultado<RondaJuego, ErrorConfig> {
  if (modo.tipo === 'practica') {
    const ronda = nuevaRonda({ lado: modo.lado, semilla });
    return ronda.ok ? { ok: true, valor: { ui: ronda.valor, partida: null, semilla } } : ronda;
  }
  // La semilla de la partida se valida aquí: la de cada ronda, derivada, siempre sería válida y ocultaría el error.
  if (!semillaValida(semilla)) return { ok: false, error: { campo: 'semilla', motivo: `debe ser un entero de 0 a ${SEMILLA_MAXIMA}` } };
  const partida = crearPartida(semilla, modo.ronda);
  if (!partida.ok) return { ok: false, error: { campo: 'ronda', motivo: `debe ser un entero de 1 a ${partida.error.rondas}` } };
  return rondaJuegoDePartida(partida.valor);
}
