// Progreso de la persona entre partidas: las monedas y la racha de días seguidos jugando. Puro salvo `leerProgreso` y
// `guardarProgreso`, que usan el almacén inyectado sin lanzar. Las fechas son «AAAA-MM-DD» locales (las da el
// entorno); los días se cuentan con aritmética entera de calendario, sin `Date`.
import type { Almacen } from './almacenamiento.ts';
import { esFechaDiaria } from './diario.ts';

/** Clave del progreso guardado. */
export const CLAVE_PROGRESO = 'pila-arena-abeliana:progreso';

export type Progreso = {
  readonly monedas: number;
  /** Último día en que se cobró el premio de la racha, o `null` si nunca. */
  readonly ultimoDia: string | null;
  /** Días seguidos de la racha hasta `ultimoDia` (0 sin racha). */
  readonly racha: number;
};

export const PROGRESO_INICIAL: Progreso = { monedas: 0, ultimoDia: null, racha: 0 };

/**
 * Premio de cada día de la racha, en un ciclo de 7: crece cada día y el séptimo vale más que los seis anteriores
 * juntos, para que saltarse un día duela. Tras el séptimo, el ciclo vuelve a empezar (sin perder la racha).
 */
export const PREMIOS_RACHA: readonly number[] = [10, 15, 20, 25, 30, 40, 150];

/** Monedas que dan una ronda y una partida: por cada bicho derrotado, por ronda ganada y por ganar la partida. */
export const MONEDAS = { porBicho: 1, porRonda: 5, porPartida: 25 } as const;

/** Premio del día `dia` de la racha (desde 1). */
export function premioRacha(dia: number): number {
  return PREMIOS_RACHA[(Math.max(1, dia) - 1) % PREMIOS_RACHA.length] ?? 0;
}

/** Número de día civil (días desde 1970-01-01) de una fecha «AAAA-MM-DD»: algoritmo de Howard Hinnant, entero. */
export function diaCivil(fecha: string): number {
  const [a = 0, m = 1, d = 1] = fecha.split('-').map(Number);
  const y = m <= 2 ? a - 1 : a;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Resultado de abrir el juego un día: el progreso nuevo y, si es el primer cobro del día, el premio cobrado. */
export type Cobro = { readonly progreso: Progreso; readonly premio: number | null };

/**
 * Cobra el premio de la racha del día `hoy` si aún no se cobró: si el último cobro fue ayer, la racha sigue (+1); si
 * fue antes (o en una fecha futura, por un reloj cambiado), vuelve a empezar en 1. Ya cobrado hoy, no cambia nada.
 */
export function cobrarDia(p: Progreso, hoy: string): Cobro {
  if (p.ultimoDia === hoy) return { progreso: p, premio: null };
  const seguida = p.ultimoDia !== null && diaCivil(hoy) - diaCivil(p.ultimoDia) === 1;
  const racha = seguida ? p.racha + 1 : 1;
  const premio = premioRacha(racha);
  return { progreso: { monedas: p.monedas + premio, ultimoDia: hoy, racha }, premio };
}

/** Monedas de una ronda terminada: los bichos derrotados, más la ronda si se ganó y la partida si era la última. */
export function monedasDeRonda(derrotados: number, ganada: boolean, partidaGanada: boolean): number {
  return derrotados * MONEDAS.porBicho + (ganada ? MONEDAS.porRonda : 0) + (partidaGanada ? MONEDAS.porPartida : 0);
}

const esNatural = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** El progreso guardado, o el inicial si no hay nada, no se puede leer o está corrupto. */
export function leerProgreso(almacen: Almacen): Progreso {
  try {
    const v: unknown = JSON.parse(almacen.getItem(CLAVE_PROGRESO) ?? 'null');
    if (typeof v !== 'object' || v === null) return PROGRESO_INICIAL;
    const o = v as Record<string, unknown>;
    const ultimoDia = o['ultimoDia'];
    if (!esNatural(o['monedas']) || !esNatural(o['racha']) || !(ultimoDia === null || esFechaDiaria(ultimoDia))) return PROGRESO_INICIAL;
    return { monedas: o['monedas'], racha: o['racha'], ultimoDia };
  } catch {
    return PROGRESO_INICIAL;
  }
}

/** Guarda el progreso; si el almacén falla, no pasa nada (sigue en memoria). */
export function guardarProgreso(almacen: Almacen, p: Progreso): void {
  try {
    almacen.setItem(CLAVE_PROGRESO, JSON.stringify(p));
  } catch {
    // Sin almacén, el progreso dura lo que la sesión.
  }
}
