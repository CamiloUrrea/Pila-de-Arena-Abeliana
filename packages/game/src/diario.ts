// Desafío diario: la misma partida para todos durante un día. La fecha (local, «AAAA-MM-DD») la da el entorno; de ella
// sale la semilla con una función pura, así que dos dispositivos con la misma fecha juegan la misma partida. El mejor
// resultado del día se guarda en el almacén local bajo una clave propia; ninguna función lanza.
import type { Almacen } from './almacenamiento.ts';

/** Clave del mejor resultado del desafío diario. Solo se guarda el del último día jugado. */
export const CLAVE_DIARIO = 'pila-arena-abeliana:diario';

/** Mejor resultado del desafío de un día: las rondas superadas (todas, si se ganó la partida). */
export type MejorDiario = { readonly fecha: string; readonly rondasSuperadas: number };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Si el texto es una fecha «AAAA-MM-DD». */
export function esFechaDiaria(texto: unknown): texto is string {
  return typeof texto === 'string' && FECHA.test(texto);
}

/** «AAAA-MM-DD» de un año, un mes (de 1 a 12) y un día. */
export function fechaDiaria(anio: number, mes: number, dia: number): string {
  const dos = (n: number): string => String(n).padStart(2, '0');
  return `${String(anio).padStart(4, '0')}-${dos(mes)}-${dos(dia)}`;
}

/** Semilla de 32 bits del desafío de la fecha: FNV-1a del texto «diario:AAAA-MM-DD». */
export function semillaDiaria(fecha: string): number {
  let h = 0x811c9dc5;
  for (const c of `diario:${fecha}`) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 0x01000193);
  return h >>> 0;
}

/** El mejor resultado guardado del desafío de `fecha`, o `null` si no hay (o es de otro día, o no se puede leer). */
export function leerMejorDiario(almacen: Almacen, fecha: string): MejorDiario | null {
  try {
    const v: unknown = JSON.parse(almacen.getItem(CLAVE_DIARIO) ?? 'null');
    if (typeof v !== 'object' || v === null) return null;
    const o = v as Record<string, unknown>;
    const r = o['rondasSuperadas'];
    if (o['fecha'] !== fecha || !Number.isSafeInteger(r) || (r as number) < 0) return null;
    return { fecha, rondasSuperadas: r as number };
  } catch {
    return null;
  }
}

/**
 * Anota un resultado del desafío de `fecha` y devuelve el mejor del día tras anotarlo. Si el almacén falla, devuelve
 * el mejor en memoria sin guardarlo.
 */
export function anotarDiario(almacen: Almacen, fecha: string, rondasSuperadas: number): MejorDiario {
  const previo = leerMejorDiario(almacen, fecha);
  const mejor: MejorDiario = { fecha, rondasSuperadas: Math.max(previo?.rondasSuperadas ?? 0, rondasSuperadas) };
  try {
    almacen.setItem(CLAVE_DIARIO, JSON.stringify(mejor));
  } catch {
    // Sin almacén, el récord dura lo que la sesión.
  }
  return mejor;
}
