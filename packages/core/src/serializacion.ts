import { FASES, TIPOS_GRANO } from './tipos.ts';
import { IDS_ENEMIGO } from './data/enemigos.ts';
import type { ErrorDeserializacion, Estado, EstadoFlujo, Resultado } from './tipos.ts';
import { validarEstado } from './validacion.ts';

const FORMATO = 1;

type ErrorForma = { readonly campo: string; readonly motivo: string };
type Lector<T> = (valor: unknown, ruta: string) => Resultado<T, ErrorForma>;

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** JSON con las claves de cada objeto ordenadas de forma recursiva. */
function canonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (esRegistro(valor)) {
    const claves = Object.keys(valor).sort();
    return `{${claves.map((clave) => `${JSON.stringify(clave)}:${canonico(valor[clave])}`).join(',')}}`;
  }
  return JSON.stringify(valor);
}

/**
 * Serializa un estado como JSON canónico (claves ordenadas) con la envoltura `{"estado":{…},"formato":1}`.
 * Incluye el estado del azar, así que la partida puede seguir exactamente donde quedó.
 *
 * @param estado Estado que se serializa; no se modifica.
 * @returns El texto. El mismo estado da siempre el mismo texto, sea cual sea el orden de sus claves.
 */
export function serializar(estado: Estado): string {
  const { config } = estado;
  return canonico({
    formato: FORMATO,
    estado: {
      config: {
        lado: config.lado,
        umbral: config.umbral,
        tiradas: config.tiradas,
        tamanoMano: config.tamanoMano,
        siembra: { min: config.siembra.min, max: config.siembra.max },
        mazo: { normal: config.mazo.normal, pesado: config.mazo.pesado, explosivo: config.mazo.explosivo },
        meta: config.meta,
        multiplicadorPorOleada: config.multiplicadorPorOleada,
        topeOleadas: config.topeOleadas,
        ...(config.horda === undefined ? {} : { horda: { vidas: config.horda.vidas, llegadas: config.horda.llegadas } }),
      },
      celdas: estado.celdas,
      fase: estado.fase,
      mano: estado.mano.map((grano) => ({
        tipo: grano.tipo,
        celda: grano.celda === null ? null : { x: grano.celda.x, y: grano.celda.y },
      })),
      ordenColocacion: estado.ordenColocacion,
      mazo: estado.mazo,
      usados: estado.usados,
      tiradasRestantes: estado.tiradasRestantes,
      puntos: estado.puntos,
      rng: { siembra: estado.rng.siembra, mazo: estado.rng.mazo },
      ...(estado.avalancha === undefined
        ? {}
        : {
            avalancha: {
              vidas: estado.avalancha.vidas,
              turno: estado.avalancha.turno,
              enemigos: estado.avalancha.enemigos.map((e) => ({ id: e.id, tipo: e.tipo, x: e.x, y: e.y, vida: e.vida, espera: e.espera })),
              pendientes: estado.avalancha.pendientes,
              siguienteId: estado.avalancha.siguienteId,
              derrotados: estado.avalancha.derrotados,
              escapados: estado.avalancha.escapados,
              flujo: estado.avalancha.flujo,
            },
          }),
    },
  });
}

// Lectores que comprueban la forma del JSON a mano, sin librerías.

function unir(ruta: string, clave: string): string {
  return ruta === '' ? clave : `${ruta}.${clave}`;
}

function fallo<T>(campo: string, motivo: string): Resultado<T, ErrorForma> {
  return { ok: false, error: { campo, motivo } };
}

const numero: Lector<number> = (valor, ruta) =>
  typeof valor === 'number' ? { ok: true, valor } : fallo(ruta, 'debe ser un número');

function literal<T extends string>(valores: readonly T[]): Lector<T> {
  return (valor, ruta) => {
    const encontrado = valores.find((v) => v === valor);
    return encontrado === undefined ? fallo(ruta, `debe ser uno de: ${valores.join(', ')}`) : { ok: true, valor: encontrado };
  };
}

function nulable<T>(lector: Lector<T>): Lector<T | null> {
  return (valor, ruta) => (valor === null ? { ok: true, valor: null } : lector(valor, ruta));
}

function arreglo<T>(lector: Lector<T>): Lector<T[]> {
  return (valor, ruta) => {
    if (!Array.isArray(valor)) return fallo(ruta, 'debe ser un arreglo');
    const salida: T[] = [];
    for (const [i, elemento] of valor.entries()) {
      const leido = lector(elemento, `${ruta}[${i}]`);
      if (!leido.ok) return leido;
      salida.push(leido.valor);
    }
    return { ok: true, valor: salida };
  };
}

/** Cuatro números; que sean palabras de 32 bits no todas cero lo comprueba `validarEstado`. */
const flujo: Lector<EstadoFlujo> = (valor, ruta) => {
  const leido = arreglo(numero)(valor, ruta);
  if (!leido.ok) return leido;
  const [a, b, c, d] = leido.valor;
  if (leido.valor.length !== 4 || a === undefined || b === undefined || c === undefined || d === undefined) {
    return fallo(ruta, 'debe tener 4 palabras');
  }
  return { ok: true, valor: [a, b, c, d] };
};

type Leidos<L> = { [K in keyof L]: L[K] extends Lector<infer T> ? T : never };

/** Objeto con exactamente las claves de `lectores`: rechaza campos faltantes y desconocidos. */
function registro<L extends Record<string, Lector<unknown>>>(lectores: L): Lector<Leidos<L>> {
  return (valor, ruta) => {
    if (!esRegistro(valor)) return fallo(ruta, 'debe ser un objeto');
    const entradas: [string, unknown][] = [];
    for (const [clave, lector] of Object.entries(lectores)) {
      if (!Object.hasOwn(valor, clave)) return fallo(unir(ruta, clave), 'falta el campo');
      const leido = lector(valor[clave], unir(ruta, clave));
      if (!leido.ok) return leido;
      entradas.push([clave, leido.valor]);
    }
    for (const clave of Object.keys(valor)) {
      if (!Object.hasOwn(lectores, clave)) return fallo(unir(ruta, clave), 'campo desconocido');
    }
    // Estrechamiento desde unknown: cada clave de `lectores` se leyó con su lector.
    return { ok: true, valor: Object.fromEntries(entradas) as Leidos<L> };
  };
}

/**
 * Objeto con las claves de `base` y, si están, las de `opcionales`: las opcionales que faltan no son un error y no
 * aparecen en el resultado.
 */
function conOpcionales<B extends object, O extends Record<string, Lector<unknown>>>(
  base: Lector<B>,
  opcionales: O,
): Lector<B & Partial<Leidos<O>>> {
  return (valor, ruta) => {
    if (!esRegistro(valor)) return fallo(ruta, 'debe ser un objeto');
    const resto: Record<string, unknown> = { ...valor };
    const extra: [string, unknown][] = [];
    for (const [clave, lector] of Object.entries(opcionales)) {
      if (!Object.hasOwn(valor, clave)) continue;
      const leido = lector(valor[clave], unir(ruta, clave));
      if (!leido.ok) return leido;
      extra.push([clave, leido.valor]);
      delete resto[clave];
    }
    const leidoBase = base(resto, ruta);
    if (!leidoBase.ok) return leidoBase;
    // Estrechamiento desde unknown: cada clave opcional presente se leyó con su lector.
    return { ok: true, valor: { ...leidoBase.valor, ...(Object.fromEntries(extra) as Partial<Leidos<O>>) } };
  };
}

const leerHorda = registro({ vidas: numero, llegadas: arreglo(arreglo(literal(IDS_ENEMIGO))) });

const leerAvalancha = registro({
  vidas: numero,
  turno: numero,
  enemigos: arreglo(registro({ id: numero, tipo: literal(IDS_ENEMIGO), x: numero, y: numero, vida: numero, espera: numero })),
  pendientes: arreglo(literal(IDS_ENEMIGO)),
  siguienteId: numero,
  derrotados: numero,
  escapados: numero,
  flujo,
});

const leerEstadoBase = registro({
  config: conOpcionales(registro({
    lado: numero,
    umbral: numero,
    tiradas: numero,
    tamanoMano: numero,
    siembra: registro({ min: numero, max: numero }),
    mazo: registro({ normal: numero, pesado: numero, explosivo: numero }),
    meta: numero,
    multiplicadorPorOleada: numero,
    topeOleadas: numero,
  }), { horda: leerHorda }),
  celdas: arreglo(arreglo(numero)),
  fase: literal(FASES),
  mano: arreglo(registro({ tipo: literal(TIPOS_GRANO), celda: nulable(registro({ x: numero, y: numero })) })),
  ordenColocacion: arreglo(numero),
  mazo: arreglo(literal(TIPOS_GRANO)),
  usados: arreglo(literal(TIPOS_GRANO)),
  tiradasRestantes: numero,
  puntos: numero,
  rng: registro({ siembra: flujo, mazo: flujo }),
});

const leerEstado = conOpcionales(leerEstadoBase, { avalancha: leerAvalancha });

/**
 * Inversa exacta de `serializar`: comprueba la forma del JSON a mano y valida el estado con `validarEstado`.
 *
 * @param texto Texto producido por `serializar`.
 * @returns El estado, o `JsonInvalido`, `FormatoDesconocido` (envoltura distinta de la del formato 1) o
 *   `EstadoInvalido` con campo y motivo (campo faltante, desconocido o mal tipado, o invariante roto).
 *   Nunca lanza.
 */
export function deserializar(texto: string): Resultado<Estado, ErrorDeserializacion> {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch (error) {
    return { ok: false, error: { tipo: 'JsonInvalido', detalle: error instanceof Error ? error.message : String(error) } };
  }

  if (!esRegistro(json) || json['formato'] !== FORMATO) {
    return { ok: false, error: { tipo: 'FormatoDesconocido', detalle: `se esperaba un objeto con "formato": ${FORMATO}` } };
  }
  const claves = Object.keys(json).sort().join(',');
  if (claves !== 'estado,formato') {
    return {
      ok: false,
      error: { tipo: 'FormatoDesconocido', detalle: `el formato ${FORMATO} tiene exactamente las claves estado y formato` },
    };
  }

  const leido = leerEstado(json['estado'], '');
  if (!leido.ok) return { ok: false, error: { tipo: 'EstadoInvalido', ...leido.error } };
  const valido = validarEstado(leido.valor);
  if (!valido.ok) return { ok: false, error: { tipo: 'EstadoInvalido', ...valido.error } };
  return valido;
}
