// Guardado de la partida en curso (en el navegador, `localStorage`), para poder retomarla al volver a abrir el juego:
// en un móvil, el sistema cierra las pestañas en segundo plano. Se guarda tras cada tirada confirmada y se borra al
// ganar o perder la partida. Solo las partidas: el modo práctica no se guarda. Ninguna función lanza.
import { esFechaDiaria } from './diario.ts';
import { deserializar, esIdPoder, serializar } from '@pila/core';
import { CURVA_PARTIDA } from './partida.ts';
import type { Config, CurvaPartida, ErrorConfig, Estado, Resultado } from '@pila/core';
import type { Almacen } from './almacenamiento.ts';
import { iniciarControlador } from './controlador.ts';
import { configDeRondaActual, semillaDeRonda } from './partida.ts';
import type { EstadoPartida } from './partida.ts';
import type { Seguimiento } from './registro.ts';
import type { RondaJuego } from './rondas.ts';

/** Clave del guardado, con el prefijo del proyecto. */
export const CLAVE_PARTIDA = 'pila-arena-abeliana:partida';
/** Versión del formato del guardado. */
export const FORMATO_GUARDADO = 1;

/**
 * Lo que se guarda del seguimiento de la ronda para el registro: sus recuentos y el tiempo ya jugado (`jugadoMs`), en
 * vez del instante de inicio, que al retomar ya no significa nada.
 */
export type SeguimientoGuardado = Omit<Seguimiento, 'inicioMs' | 'excluidoMs'> & { readonly jugadoMs: number };

/**
 * Una partida guardada: la partida (en `jugando`, con la ronda en curso, o en `rondaGanada`, a la espera de la
 * siguiente), el estado del núcleo de esa ronda tras la última tirada confirmada y el seguimiento de su registro.
 */
export type PartidaGuardada = {
  readonly partida: EstadoPartida;
  readonly estado: Estado;
  readonly seguimiento: SeguimientoGuardado;
};

export type ErrorGuardado =
  /** El almacén no se pudo usar (no existe, está bloqueado o lleno). */
  | { readonly tipo: 'GuardadoNoDisponible'; readonly detalle: string }
  /** Lo guardado no es una partida válida de este formato y de la curva actual: se ignora. */
  | { readonly tipo: 'GuardadoInvalido'; readonly motivo: string };

const detalle = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const esEntero = (v: unknown, min = 0): v is number => Number.isSafeInteger(v) && (v as number) >= min;
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const invalido = (motivo: string): { ok: false; error: ErrorGuardado } => ({ ok: false, error: { tipo: 'GuardadoInvalido', motivo } });

/** Si dos configuraciones son iguales campo a campo. */
export function mismaConfig(a: Config, b: Config): boolean {
  return (
    a.lado === b.lado &&
    a.umbral === b.umbral &&
    a.tiradas === b.tiradas &&
    a.tamanoMano === b.tamanoMano &&
    a.siembra.min === b.siembra.min &&
    a.siembra.max === b.siembra.max &&
    a.mazo.normal === b.mazo.normal &&
    a.mazo.pesado === b.mazo.pesado &&
    a.mazo.explosivo === b.mazo.explosivo &&
    a.meta === b.meta &&
    a.multiplicadorPorOleada === b.multiplicadorPorOleada &&
    a.topeOleadas === b.topeOleadas
  );
}

/** El seguimiento que se guarda: los recuentos y el tiempo jugado hasta `ahoraMs`, sin el de las repeticiones. */
export function seguimientoAGuardar(s: Seguimiento, ahoraMs: number): SeguimientoGuardado {
  const { inicioMs, excluidoMs, ...resto } = s;
  const jugado = ahoraMs - inicioMs - excluidoMs;
  return { ...resto, jugadoMs: Number.isFinite(jugado) && jugado > 0 ? Math.round(jugado) : 0 };
}

/** Guarda la partida. Un almacén que falla da un error; quien llama sigue sin guardar. */
export function guardarPartida(almacen: Almacen, g: PartidaGuardada): Resultado<void, ErrorGuardado> {
  const texto = JSON.stringify({
    formato: FORMATO_GUARDADO,
    partida: g.partida,
    estado: serializar(g.estado),
    seguimiento: g.seguimiento,
  });
  try {
    almacen.setItem(CLAVE_PARTIDA, texto);
  } catch (e) {
    return { ok: false, error: { tipo: 'GuardadoNoDisponible', detalle: detalle(e) } };
  }
  return { ok: true, valor: undefined };
}

/** Borra el guardado. Un almacén que falla da un error. */
export function borrarPartida(almacen: Almacen): Resultado<void, ErrorGuardado> {
  try {
    almacen.removeItem(CLAVE_PARTIDA);
  } catch (e) {
    return { ok: false, error: { tipo: 'GuardadoNoDisponible', detalle: detalle(e) } };
  }
  return { ok: true, valor: undefined };
}

function leerSeguimiento(v: unknown, semilla: number, lado: number): SeguimientoGuardado | null {
  if (!esObjeto(v)) return null;
  const campos = ['tiradas', 'oleadasMax', 'avalanchaMax', 'deshacer', 'repeticiones', 'ayudaAbierta', 'jugadoMs'] as const;
  if (!campos.every((c) => esEntero(v[c]))) return null;
  if (v['semilla'] !== semilla || v['lado'] !== lado) return null;
  return {
    semilla,
    lado,
    tiradas: v['tiradas'] as number,
    oleadasMax: v['oleadasMax'] as number,
    avalanchaMax: v['avalanchaMax'] as number,
    deshacer: v['deshacer'] as number,
    repeticiones: v['repeticiones'] as number,
    ayudaAbierta: v['ayudaAbierta'] as number,
    jugadoMs: v['jugadoMs'] as number,
  };
}

/**
 * Lee la partida guardada: `null` si no hay ninguna. Comprueba el formato, que la partida exista en la curva, que el
 * estado del núcleo sea válido (`deserializar`) y tenga la configuración de su ronda en la curva y una fase coherente
 * con la de la partida, y que el seguimiento sea el de esa ronda. Cualquier otra cosa es `GuardadoInvalido`.
 */
export function leerPartida(almacen: Almacen, curva: CurvaPartida = CURVA_PARTIDA): Resultado<PartidaGuardada | null, ErrorGuardado> {
  let texto: string | null;
  try {
    texto = almacen.getItem(CLAVE_PARTIDA);
  } catch (e) {
    return { ok: false, error: { tipo: 'GuardadoNoDisponible', detalle: detalle(e) } };
  }
  if (texto === null) return { ok: true, valor: null };
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch (e) {
    return invalido(`no es JSON: ${detalle(e)}`);
  }
  if (!esObjeto(datos) || datos['formato'] !== FORMATO_GUARDADO) return invalido('formato desconocido');

  const p = datos['partida'];
  if (!esObjeto(p) || !esEntero(p['semilla']) || p['semilla'] > 0xffffffff || !esEntero(p['ronda'], 1)) {
    return invalido('partida mal formada');
  }
  if (p['rondas'] !== curva.rondas.length) return invalido('la curva de la partida cambió');
  if (p['fase'] !== 'jugando' && p['fase'] !== 'rondaGanada') return invalido('fase de partida no guardable');
  // Los guardados de antes de los poderes no los tienen: se leen sin ninguno.
  const poderes = p['poderes'] ?? [];
  if (!Array.isArray(poderes) || !poderes.every(esIdPoder) || new Set(poderes).size !== poderes.length) return invalido('poderes mal formados');
  if (poderes.length >= p['ronda']) return invalido('más poderes que rondas ganadas');
  const partida: EstadoPartida = {
    semilla: p['semilla'],
    ronda: p['ronda'],
    rondas: curva.rondas.length,
    fase: p['fase'],
    poderes,
    ...(p['revivida'] === true ? { revivida: true as const } : {}),
    ...(esFechaDiaria(p['diario']) ? { diario: p['diario'] } : {}),
  };
  if (partida.ronda > partida.rondas || (partida.fase === 'rondaGanada' && partida.ronda === partida.rondas)) {
    return invalido('ronda fuera de la curva');
  }

  if (typeof datos['estado'] !== 'string') return invalido('falta el estado');
  const estado = deserializar(datos['estado']);
  if (!estado.ok) return invalido(`estado inválido: ${estado.error.tipo}`);
  const config = configDeRondaActual(partida, curva);
  if (!config.ok || !mismaConfig(estado.valor.config, config.valor)) return invalido('la configuración de la ronda cambió');
  const faseEsperada = partida.fase === 'jugando' ? 'colocando' : 'ganada';
  if (estado.valor.fase !== faseEsperada) return invalido('fase del estado incoherente con la partida');

  const seguimiento = leerSeguimiento(datos['seguimiento'], semillaDeRonda(partida.semilla, partida.ronda), config.valor.lado);
  if (seguimiento === null) return invalido('seguimiento mal formado');
  return { ok: true, valor: { partida, estado: estado.valor, seguimiento } };
}

/**
 * La ronda con la que se retoma una partida guardada y su seguimiento. En `jugando`, la ronda guardada tal cual (con
 * su estado de interfaz inicial: el primer grano sin colocar seleccionado) y el seguimiento guardado, con el inicio
 * desplazado para que la duración siga contando el tiempo ya jugado. En `rondaGanada`, la ronda ganada con su fin a la
 * vista, para elegir el poder (la oferta es determinista, así que es la misma), y el seguimiento guardado. Nunca lanza.
 */
export function retomarPartida(
  g: PartidaGuardada,
  ahoraMs: number,
): Resultado<{ readonly ronda: RondaJuego; readonly seguimiento: Seguimiento }, ErrorConfig> {
  const { jugadoMs, ...recuentos } = g.seguimiento;
  return {
    ok: true,
    valor: {
      ronda: { ui: iniciarControlador(g.estado), partida: g.partida, semilla: semillaDeRonda(g.partida.semilla, g.partida.ronda) },
      seguimiento: { ...recuentos, inicioMs: ahoraMs - jugadoMs, excluidoMs: 0 },
    },
  };
}
