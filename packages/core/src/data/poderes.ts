// Poderes de la partida: mejoras que el jugador elige entre rondas y que duran el resto de la partida. Son datos, no
// ramas de código: cada poder declara efectos sobre la configuración de la ronda, y `aplicarPoderes` los aplica antes
// de `crearRonda`. Las reglas de una ronda no cambian; solo sus datos. Los nombres y textos son de la interfaz.
import type { Config, ErrorConfig, Resultado, TipoGrano } from '../tipos.ts';
import { validarConfig } from '../validacion.ts';

/** Identificadores de los poderes. */
export type IdPoder = 'tiradaExtra' | 'manoGrande' | 'olaDorada' | 'polvora' | 'plomo' | 'corazon';

/** Campos numéricos de primer nivel de la configuración que un poder puede subir. */
export type CampoPoder = 'tiradas' | 'tamanoMano' | 'multiplicadorPorOleada';

/** Un efecto sobre la configuración de la ronda; las cantidades son enteros positivos. */
export type EfectoPoder =
  /** Suma `cantidad` a un campo de primer nivel (el multiplicador, en centésimas). */
  | { readonly tipo: 'sumar'; readonly campo: CampoPoder; readonly cantidad: number }
  /** Sube el mínimo de la siembra en `cantidad`, sin pasar de su máximo: la rejilla empieza más cargada. */
  | { readonly tipo: 'sumarSiembraMin'; readonly cantidad: number }
  /** Añade `cantidad` granos del tipo `grano` al mazo. */
  | { readonly tipo: 'sumarMazo'; readonly grano: TipoGrano; readonly cantidad: number }
  /** Modo Avalancha: suma `cantidad` vidas a la horda; sin horda no hace nada. */
  | { readonly tipo: 'sumarVidas'; readonly cantidad: number };

/** Un poder como datos: su identificador y sus efectos, que se aplican en orden. */
export type DefinicionPoder = { readonly id: IdPoder; readonly efectos: readonly EfectoPoder[] };

/**
 * El catálogo de poderes, en su orden canónico. Su balance está en docs/simulador.md («Poderes»): cada uno, solo, sube
 * la tasa de victoria de los bots en una ronda; `tiradaExtra` y `manoGrande` son los más fuertes. `sumarSiembraMin` no
 * lo usa ningún poder del catálogo: «arena previa» (+1 al mínimo de la siembra) se midió y era demasiado fuerte.
 */
export const PODERES: readonly DefinicionPoder[] = [
  { id: 'tiradaExtra', efectos: [{ tipo: 'sumar', campo: 'tiradas', cantidad: 1 }] },
  { id: 'manoGrande', efectos: [{ tipo: 'sumar', campo: 'tamanoMano', cantidad: 1 }] },
  { id: 'olaDorada', efectos: [{ tipo: 'sumar', campo: 'multiplicadorPorOleada', cantidad: 25 }] },
  { id: 'polvora', efectos: [{ tipo: 'sumarMazo', grano: 'explosivo', cantidad: 3 }] },
  { id: 'plomo', efectos: [{ tipo: 'sumarMazo', grano: 'pesado', cantidad: 10 }] },
  { id: 'corazon', efectos: [{ tipo: 'sumarVidas', cantidad: 1 }] },
];

/**
 * Los poderes que tienen sentido en el modo Avalancha, donde no hay meta ni falta de tiradas: más vida, mano más
 * grande y más granos fuertes en el mazo.
 */
export const PODERES_AVALANCHA: readonly IdPoder[] = ['corazon', 'manoGrande', 'polvora', 'plomo'];

/** Los identificadores del catálogo, en su orden canónico. */
export const IDS_PODER: readonly IdPoder[] = PODERES.map((p) => p.id);

/** Si `v` es el identificador de un poder del catálogo. */
export function esIdPoder(v: unknown): v is IdPoder {
  return typeof v === 'string' && (IDS_PODER as readonly string[]).includes(v);
}

function aplicarEfecto(config: Config, efecto: EfectoPoder): Config {
  switch (efecto.tipo) {
    case 'sumar':
      return { ...config, [efecto.campo]: config[efecto.campo] + efecto.cantidad };
    case 'sumarSiembraMin':
      return { ...config, siembra: { ...config.siembra, min: Math.min(config.siembra.max, config.siembra.min + efecto.cantidad) } };
    case 'sumarMazo':
      return { ...config, mazo: { ...config.mazo, [efecto.grano]: config.mazo[efecto.grano] + efecto.cantidad } };
    case 'sumarVidas':
      return config.horda === undefined ? config : { ...config, horda: { ...config.horda, vidas: config.horda.vidas + efecto.cantidad } };
  }
}

/**
 * La configuración de una ronda con los poderes `ids` aplicados, en ese orden (un poder repetido se aplica dos veces).
 * El resultado se valida con `validarConfig`: una configuración de partida válida con poderes del catálogo siempre lo
 * es, pero un error se devuelve tipado, sin lanzar.
 */
export function aplicarPoderes(config: Config, ids: readonly IdPoder[], catalogo: readonly DefinicionPoder[] = PODERES): Resultado<Config, ErrorConfig> {
  let actual = config;
  for (const [i, id] of ids.entries()) {
    const poder = catalogo.find((p) => p.id === id);
    if (poder === undefined) return { ok: false, error: { campo: `poderes[${i}]`, motivo: `poder desconocido: ${String(id)}` } };
    for (const efecto of poder.efectos) actual = aplicarEfecto(actual, efecto);
  }
  return validarConfig(actual);
}
