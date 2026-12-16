import type { Coordenada, IdEnemigo, TipoGrano } from './tipos.ts';

/** Direcciones de reparto, en el orden de la especificación. */
export type Direccion = 'arriba' | 'derecha' | 'abajo' | 'izquierda';

/** Mano robada, en orden de robo. */
export type ManoRobada = { readonly tipo: 'ManoRobada'; readonly tipos: readonly TipoGrano[] };

/** Colocación provisional de un grano de la mano; la rejilla no cambia hasta Confirmar. */
export type GranoColocado = {
  readonly tipo: 'GranoColocado';
  readonly indiceMano: number;
  readonly x: number;
  readonly y: number;
};

/** Se deshizo la última colocación de la tirada. */
export type ColocacionDeshecha = { readonly tipo: 'ColocacionDeshecha'; readonly indiceMano: number };

/** Empieza la resolución de la tirada número `numero` (desde 1). */
export type TiradaConfirmada = { readonly tipo: 'TiradaConfirmada'; readonly numero: number };

/** Fin de la resolución de una tirada. Puntos en centésimas. */
export type TiradaResuelta = {
  readonly tipo: 'TiradaResuelta';
  readonly oleadas: number;
  readonly granosFuera: number;
  readonly puntosGanados: number;
  readonly puntosTotales: number;
};

/** Granos que recibió la celda `(x, y)` en el paso 1, sumando todas las colocaciones. */
export type AdicionAplicada = {
  readonly tipo: 'AdicionAplicada';
  readonly x: number;
  readonly y: number;
  readonly cantidad: number;
};

/** Empieza la oleada `k` (desde 1 en cada tirada) con las celdas inestables al inicio. */
export type OleadaIniciada = {
  readonly tipo: 'OleadaIniciada';
  readonly k: number;
  /** Celdas inestables al empezar la oleada, por filas. */
  readonly celdas: readonly Coordenada[];
};

/** La celda `(x, y)` se derrumba en la oleada `k`: pierde 4 granos y envía uno en cada dirección. */
export type Derrumbe = { readonly tipo: 'Derrumbe'; readonly k: number; readonly x: number; readonly y: number };

/** Grano que sale de la rejilla desde la celda `(x, y)`, que se derrumba. `puntos` en centésimas. */
export type GranoFuera = {
  readonly tipo: 'GranoFuera';
  readonly k: number;
  readonly x: number;
  readonly y: number;
  readonly direccion: Direccion;
  readonly puntos: number;
};

/** Fin de la oleada `k` con sus totales; los puntos se suman al medidor en este momento. */
export type OleadaTerminada = {
  readonly tipo: 'OleadaTerminada';
  readonly k: number;
  readonly derrumbes: number;
  readonly granosFuera: number;
  /** Centésimas ganadas en esta oleada. */
  readonly puntosGanados: number;
};

/** Fin de la ronda con victoria. `puntos` en centésimas; los sobrantes sobre la meta se conservan. */
export type RondaGanada = { readonly tipo: 'RondaGanada'; readonly puntos: number };

/** Fin de la ronda con derrota. `puntos` en centésimas. */
export type RondaPerdida = { readonly tipo: 'RondaPerdida'; readonly puntos: number };

/** Modo Avalancha: un enemigo entra en la celda `(x, y)` de la fila de arriba y la aplana (pierde `aplanados` granos). */
export type EnemigoLlega = {
  readonly tipo: 'EnemigoLlega';
  readonly id: number;
  readonly enemigo: IdEnemigo;
  readonly x: number;
  readonly y: number;
  readonly vida: number;
  readonly aplanados: number;
};

/** Modo Avalancha: los derrumbes de su celda quitan `dano` de vida al enemigo; le queda `vida` (0 o menos: cae). */
export type EnemigoDanado = {
  readonly tipo: 'EnemigoDanado';
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly dano: number;
  readonly vida: number;
};

/** Modo Avalancha: el enemigo cae en `(x, y)` y sale del tablero. */
export type EnemigoDerrotado = { readonly tipo: 'EnemigoDerrotado'; readonly id: number; readonly x: number; readonly y: number };

/** Modo Avalancha: el enemigo baja de `desde` a `hacia` y aplana su celda nueva (pierde `aplanados` granos). */
export type EnemigoAvanza = {
  readonly tipo: 'EnemigoAvanza';
  readonly id: number;
  readonly desde: Coordenada;
  readonly hacia: Coordenada;
  readonly aplanados: number;
};

/** Modo Avalancha: el enemigo sale por abajo desde `(x, y)` y el jugador pierde una vida; le quedan `vidas`. */
export type EnemigoEscapa = {
  readonly tipo: 'EnemigoEscapa';
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vidas: number;
};

/** Los 12 eventos de la especificación y los 5 del modo Avalancha. */
export type Evento =
  | ManoRobada
  | GranoColocado
  | ColocacionDeshecha
  | TiradaConfirmada
  | AdicionAplicada
  | OleadaIniciada
  | Derrumbe
  | GranoFuera
  | OleadaTerminada
  | TiradaResuelta
  | RondaGanada
  | RondaPerdida
  | EnemigoLlega
  | EnemigoDanado
  | EnemigoDerrotado
  | EnemigoAvanza
  | EnemigoEscapa;
