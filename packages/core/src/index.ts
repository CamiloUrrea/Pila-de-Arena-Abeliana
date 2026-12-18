/**
 * Interfaz pública de `@pila/core`: el núcleo puro y determinista del juego de la pila de arena abeliana.
 *
 * Esta lista es estable y la protege `test/interfaz.test.ts`. Cualquier cambio (añadir, quitar o renombrar)
 * es un cambio de interfaz y exige actualizar esa prueba y `docs/api-nucleo.md`.
 * Todo lo demás de `src/` es interno.
 *
 * @packageDocumentation
 */

// Ronda y acciones.
export { crearRonda } from './ronda.ts';
export { accionesLegales, aplicar, reproducir } from './acciones.ts';
export type { Accion, ErrorAccion, ErrorReproduccion, MotivoIlegal } from './acciones.ts';

// Adiciones de los granos, para previsualizar una mano colocada.
export { aplicarAdiciones } from './adiciones.ts';

// Serialización y validación.
export { deserializar, serializar } from './serializacion.ts';
export { validarConfig, validarEstado } from './validacion.ts';

// Azar, para bots y herramientas.
export { barajar, derivarFlujo, enteroEnRango, siguienteU32 } from './azar.ts';

// Datos.
export { CONFIG_INICIAL } from './data/config-inicial.ts';
export { DEFINICIONES_GRANOS } from './data/granos.ts';

// Curva de la partida: la configuración de cada ronda.
export { CURVA_PARTIDA, configDeRonda } from './data/curva.ts';
export type { CurvaPartida, ErrorCurva } from './data/curva.ts';

// Poderes de la partida: efectos sobre la configuración de cada ronda, como datos.
export { IDS_PODER, PODERES, PODERES_AVALANCHA, aplicarPoderes, esIdPoder } from './data/poderes.ts';
export type { CampoPoder, DefinicionPoder, EfectoPoder, IdPoder } from './data/poderes.ts';

// Enemigos del modo Avalancha, como datos.
export { ENEMIGOS, IDS_ENEMIGO, esIdEnemigo } from './data/enemigos.ts';
export { CURVA_AVALANCHA, leerHorda } from './data/curva-avalancha.ts';
export { DANO_FIEBRE } from './avalancha.ts';
export { MOVIMIENTOS, NIVELES_HEROE, PULSOS_POR_AVANCE, iniciarHeroe, leerGrupos, periodoEnemigo, pulsoHeroe } from './heroe.ts';
export type { ConfigHeroe, EnemigoHeroe, EstadoHeroe, EventoHeroe, Movimiento } from './heroe.ts';
export { DUELO_BASE, RIVALES_DUELO, azarDuelo, bombaLista, iniciarDuelo, jugadaValida, jugadasValidas, jugarDuelo, mejorJugada, recuento, valorarDuelo } from './duelo.ts';
export type { CasillaDuelo, ConfigDuelo, Dueno, EstadoDuelo, Jugada, Jugador, Oleada, ResultadoJugada, RivalDuelo } from './duelo.ts';

// Tipos.
export type { ErrorResolucion } from './oleadas.ts';
export type {
  Colocacion,
  Config,
  DefinicionEnemigo,
  DefinicionGrano,
  Enemigo,
  ErrorConfig,
  ErrorDeserializacion,
  ErrorEstado,
  Estado,
  EstadoAvalancha,
  EstadoFlujo,
  EstadoRng,
  Fase,
  GranoMano,
  Horda,
  IdEnemigo,
  NombreFlujo,
  Resultado,
  TipoGrano,
} from './tipos.ts';
export type {
  AdicionAplicada,
  ColocacionDeshecha,
  Derrumbe,
  Direccion,
  EnemigoAvanza,
  EnemigoDanado,
  EnemigoDerrotado,
  EnemigoEscapa,
  EnemigoLlega,
  Evento,
  GranoColocado,
  GranoFuera,
  ManoRobada,
  OleadaIniciada,
  OleadaTerminada,
  RondaGanada,
  RondaPerdida,
  TiradaConfirmada,
  TiradaResuelta,
} from './eventos.ts';
