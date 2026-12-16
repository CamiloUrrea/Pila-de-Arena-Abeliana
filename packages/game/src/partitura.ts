// Partitura de una tirada: los sonidos y vibraciones de la cascada y de la marcha de los bichos, con su instante en el
// reloj de la cascada. Es pura: el render la recorre con el reloj de la animación (que se acelera o se salta) y
// `sonido.ts` la hace sonar. Así una cadena suena siempre igual y se puede probar sin navegador.
import type { Cascada, Coordenada } from './cascada.ts';

/** Tipos de señal. `derrumbe` lleva la oleada `k`: su nota sube con la cadena. */
export type TipoSenal = 'derrumbe' | 'golpe' | 'caida' | 'marcha' | 'llegada' | 'escape';

export type Senal = { readonly t: number; readonly tipo: TipoSenal; readonly k: number };

/** Bicho al empezar la tirada: dónde está y cuánta vida tiene. */
export type BichoInicial = Coordenada & { readonly vida: number };

/** Separación mínima entre dos derrumbes que suenan: en las oleadas enormes no suena cada celda, sino una ráfaga. */
export const SEPARACION_DERRUMBES_MS = 35;

/**
 * La partitura de una cascada: un `derrumbe` por cada derrumbe (con la separación mínima), un `golpe` si cae sobre un
 * bicho de `bichos` y una `caida` cuando ese golpe lo deja sin vida; en la marcha, `marcha` si alguien avanza, `llegada`
 * si alguien entra y `escape` si alguien sale por abajo. Ordenada por instante.
 */
export function partitura(cascada: Cascada, bichos: readonly BichoInicial[] = []): Senal[] {
  const senales: Senal[] = [];
  const vida = new Map(bichos.map((b) => [`${b.x},${b.y}`, b.vida]));
  let ultimoDerrumbe = Number.NEGATIVE_INFINITY;
  for (const paso of cascada.pasos) {
    if (paso.tipo !== 'oleada') continue;
    for (const d of [...paso.derrumbes].sort((a, b) => a.inicio - b.inicio)) {
      if (d.inicio - ultimoDerrumbe >= SEPARACION_DERRUMBES_MS) {
        senales.push({ t: d.inicio, tipo: 'derrumbe', k: paso.k });
        ultimoDerrumbe = d.inicio;
      }
      const clave = `${d.celda.x},${d.celda.y}`;
      const resto = vida.get(clave);
      if (resto === undefined || resto <= 0) continue;
      vida.set(clave, resto - 1);
      senales.push({ t: d.inicio, tipo: resto - 1 <= 0 ? 'caida' : 'golpe', k: paso.k });
    }
  }
  const m = cascada.marcha;
  if (m !== null) {
    if (m.avances.length > 0) senales.push({ t: m.inicio + m.duracion * 0.6, tipo: 'marcha', k: 0 });
    if (m.llegadas.length > 0) senales.push({ t: m.inicio + m.duracion * 0.6, tipo: 'llegada', k: 0 });
    if (m.escapes.length > 0) senales.push({ t: m.inicio, tipo: 'escape', k: 0 });
  }
  return senales.sort((a, b) => a.t - b.t);
}

/** Las señales con instante en `(desde, hasta]`: las que tocan entre dos cuadros. */
export function senalesEntre(senales: readonly Senal[], desde: number, hasta: number): Senal[] {
  return senales.filter((s) => s.t > desde && s.t <= hasta);
}

/**
 * Vibración de cada señal, en milisegundos (o patrón vibrar-pausa-vibrar), o `null` si no vibra: los derrumbes de
 * cadena larga, los golpes, las caídas y los escapes; los derrumbes sueltos no, para no cansar.
 */
export function vibracionDe(s: Senal): number | readonly number[] | null {
  switch (s.tipo) {
    case 'derrumbe':
      return s.k >= 3 ? 12 : null;
    case 'golpe':
      return 25;
    case 'caida':
      return [40, 30, 60];
    case 'escape':
      return [120, 60, 120];
    case 'marcha':
    case 'llegada':
      return null;
  }
}
