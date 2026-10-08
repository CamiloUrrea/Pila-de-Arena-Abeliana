// Preferencias locales de la persona en este navegador: si ya vio la ayuda y cuántas cascadas ha visto (para la guía
// de las primeras cascadas). Se guardan en el `Almacen` inyectado (en el navegador, `localStorage`), cada una bajo su
// clave. Ninguna función lanza: si el almacén falla o lo guardado está corrupto, se sigue solo en memoria.
import type { Almacen } from './almacenamiento.ts';

/** Clave de la bandera «ya vio la ayuda». */
export const CLAVE_AYUDA_VISTA = 'pila-arena-abeliana:ayudaVista';
/** Clave del contador de cascadas vistas. */
export const CLAVE_CASCADAS_VISTAS = 'pila-arena-abeliana:cascadasVistas';

/** Las preferencias de la sesión: se leen una vez y se escriben al cambiar, con el valor en memoria como respaldo. */
export type Preferencias = {
  /** Si la persona ya vio la ayuda (en este navegador o, si el almacén falla, en esta sesión). */
  readonly ayudaVista: () => boolean;
  readonly marcarAyudaVista: () => void;
  /** Cascadas vistas hasta ahora (0 si no hay nada guardado o lo guardado no es un entero ≥ 0). */
  readonly cascadasVistas: () => number;
  /** Cuenta una cascada vista más y la guarda. */
  readonly contarCascada: () => void;
};

/** Lee una clave sin lanzar: `null` si no hay nada o si el almacén falla. */
function leer(almacen: Almacen, clave: string): string | null {
  try {
    return almacen.getItem(clave);
  } catch {
    return null;
  }
}

/** Escribe una clave sin lanzar; si el almacén falla, no pasa nada (el valor sigue en memoria). */
function escribir(almacen: Almacen, clave: string, valor: string): void {
  try {
    almacen.setItem(clave, valor);
  } catch {
    // Almacén bloqueado o lleno: se sigue solo en memoria.
  }
}

/** Un contador guardado como texto: entero ≥ 0 escrito solo con dígitos; cualquier otra cosa cuenta como 0. */
export function leerContador(texto: string | null): number {
  if (texto === null || !/^[0-9]+$/.test(texto)) return 0;
  const n = Number(texto);
  return Number.isSafeInteger(n) ? n : 0;
}

/** Crea las preferencias leyendo el almacén una vez. */
export function crearPreferencias(almacen: Almacen): Preferencias {
  let ayudaVista = leer(almacen, CLAVE_AYUDA_VISTA) === '1';
  let cascadas = leerContador(leer(almacen, CLAVE_CASCADAS_VISTAS));
  return {
    ayudaVista: () => ayudaVista,
    marcarAyudaVista: () => {
      ayudaVista = true;
      escribir(almacen, CLAVE_AYUDA_VISTA, '1');
    },
    cascadasVistas: () => cascadas,
    contarCascada: () => {
      cascadas++;
      escribir(almacen, CLAVE_CASCADAS_VISTAS, String(cascadas));
    },
  };
}
