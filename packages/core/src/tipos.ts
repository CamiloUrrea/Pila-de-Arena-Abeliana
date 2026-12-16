/** Tipos de grano del MVP. */
export type TipoGrano = 'normal' | 'pesado' | 'explosivo';

/** Fase de una ronda. */
export type Fase = 'colocando' | 'ganada' | 'perdida';

/** Interno: los tipos de grano en su orden canónico. */
export const TIPOS_GRANO: readonly TipoGrano[] = ['normal', 'pesado', 'explosivo'];
/** Interno: las fases posibles. */
export const FASES: readonly Fase[] = ['colocando', 'ganada', 'perdida'];

/**
 * Configuración de una ronda (sección «Datos»). Puntos y multiplicadores en centésimas.
 * `validarConfig` dice qué valores son válidos.
 */
export type Config = {
  /**
   * Modo Avalancha: si está, la ronda se gana al acabar con la horda y se pierde al quedarse sin vidas; `meta` no
   * decide nada (los puntos son solo marcador). Sin ella, la ronda clásica de meta y tiradas.
   */
  readonly horda?: Horda;
  readonly lado: number;
  readonly umbral: number;
  readonly tiradas: number;
  readonly tamanoMano: number;
  readonly siembra: { readonly min: number; readonly max: number };
  readonly mazo: Readonly<Record<TipoGrano, number>>;
  readonly meta: number;
  readonly multiplicadorPorOleada: number;
  readonly topeOleadas: number;
};

/** Tipos de enemigo del modo Avalancha. */
export type IdEnemigo = 'escarabajo' | 'caparazon' | 'avispa';

/** Definición de un tipo de enemigo como datos: vida inicial, cada cuántas tiradas avanza y cuántas filas baja. */
export type DefinicionEnemigo = {
  readonly id: IdEnemigo;
  readonly vida: number;
  readonly avanzaCada: number;
  readonly filas: number;
};

/**
 * La horda de una ronda Avalancha: las vidas del jugador y los enemigos que llegan. `llegadas[0]` llegan al crear la
 * ronda y `llegadas[t]` tras resolver la tirada `t`; los que no caben en la fila de arriba esperan a la siguiente.
 */
export type Horda = { readonly vidas: number; readonly llegadas: readonly (readonly IdEnemigo[])[] };

/**
 * Un enemigo en el tablero, en la celda `(x, y)`. `espera` son las tiradas que le faltan para avanzar (0: avanza al
 * terminar la próxima). `id` lo identifica en los eventos.
 */
export type Enemigo = {
  readonly id: number;
  readonly tipo: IdEnemigo;
  readonly x: number;
  readonly y: number;
  readonly vida: number;
  readonly espera: number;
};

/** Lo que el modo Avalancha añade al estado de la ronda. */
export type EstadoAvalancha = {
  readonly vidas: number;
  /** Tiradas resueltas: la próxima llegada de la horda es `llegadas[turno + 1]`. */
  readonly turno: number;
  readonly enemigos: readonly Enemigo[];
  /** Enemigos que ya llegaron según la horda pero esperan sitio en la fila de arriba, en orden. */
  readonly pendientes: readonly IdEnemigo[];
  readonly siguienteId: number;
  readonly derrotados: number;
  readonly escapados: number;
  /** Flujo de azar `horda`: la columna de cada llegada. */
  readonly flujo: EstadoFlujo;
};

/** Estado de un flujo xoshiro128**: cuatro enteros sin signo de 32 bits, nunca todos cero. */
export type EstadoFlujo = readonly [number, number, number, number];

/** Flujos de azar con nombre. `bonus` se añade en H5. */
export type NombreFlujo = 'siembra' | 'mazo';

/** Interno: los flujos de azar del estado. */
export const NOMBRES_FLUJO: readonly NombreFlujo[] = ['siembra', 'mazo'];

/** Estado de todos los flujos de azar de una ronda. */
export type EstadoRng = { readonly [N in NombreFlujo]: EstadoFlujo };

/** Interno: coordenadas de una celda, con x la columna e y la fila desde arriba a la izquierda. */
export type Coordenada = { readonly x: number; readonly y: number };

/** Grano de un tipo colocado en una celda. */
export type Colocacion = { readonly tipo: TipoGrano; readonly x: number; readonly y: number };

/** Granos que suma un tipo al colocarse: en la celda `(x + dx, y + dy)`, si cae dentro de la rejilla. */
export type AdicionGrano = { readonly dx: number; readonly dy: number; readonly cantidad: number };

/** Definición de un tipo de grano como datos, sin lógica. */
export type DefinicionGrano = { readonly tipo: TipoGrano; readonly adiciones: readonly AdicionGrano[] };

/** Grano de la mano; `celda` es su colocación provisional en esta tirada, o `null`. */
export type GranoMano = {
  readonly tipo: TipoGrano;
  readonly celda: Coordenada | null;
};

/** Matriz `lado × lado` indexada `celdas[y][x]`, por filas. */
export type Celdas = readonly (readonly number[])[];

/**
 * Estado completo de una ronda (sección «Datos»): JSON plano y serializable, incluido el azar.
 * Es un dato inmutable: ninguna función lo modifica y cada acción devuelve uno nuevo.
 */
export type Estado = {
  readonly config: Config;
  readonly celdas: Celdas;
  readonly fase: Fase;
  readonly mano: readonly GranoMano[];
  /** Índices de la mano en el orden en que se colocaron en esta tirada; `Deshacer` quita el último. */
  readonly ordenColocacion: readonly number[];
  /** Tipos restantes en orden de robo; la cabeza es el índice 0. */
  readonly mazo: readonly TipoGrano[];
  readonly usados: readonly TipoGrano[];
  readonly tiradasRestantes: number;
  /** Puntos acumulados en la ronda, en centésimas. */
  readonly puntos: number;
  /** Estado de cada flujo de azar con nombre. */
  readonly rng: EstadoRng;
  /** Solo en el modo Avalancha (con `config.horda`). */
  readonly avalancha?: EstadoAvalancha;
};

/** Resultado tipado de una operación que puede fallar sin lanzar: `{ ok: true, valor }` o `{ ok: false, error }`. */
export type Resultado<T, E> = { readonly ok: true; readonly valor: T } | { readonly ok: false; readonly error: E };

/** Error de `validarConfig` y `crearRonda`: `campo` es la ruta del dato (por ejemplo `siembra.min`) y `motivo` la regla. */
export type ErrorConfig = { readonly campo: string; readonly motivo: string };

/** Error de `validarEstado`: `campo` es la ruta del dato (por ejemplo `celdas[1][2]` o `rng.mazo`) y `motivo` la regla. */
export type ErrorEstado = { readonly campo: string; readonly motivo: string };

/** Error de `deserializar`: texto que no es JSON, envoltura que no es la del formato 1, o estado inválido. */
export type ErrorDeserializacion =
  | { readonly tipo: 'JsonInvalido'; readonly detalle: string }
  | { readonly tipo: 'FormatoDesconocido'; readonly detalle: string }
  | { readonly tipo: 'EstadoInvalido'; readonly campo: string; readonly motivo: string };
