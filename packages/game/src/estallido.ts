// Estallido de un derrumbe: la onda que se abre desde la celda y las chispas que salen disparadas, y el texto de
// cadena que crece en el centro del tablero. Funciones puras del avance del impacto, sin azar ni reloj: el ángulo de
// las chispas sale de la celda y de la oleada, así que la misma cascada estalla siempre igual.
import type { Etiqueta, Impacto } from './cascada.ts';
import { TEMA } from './tema.ts';
import type { Tema } from './tema.ts';

/** Un círculo en unidades de celda (el centro de la celda `(x, y)` es `(x, y)`), con su opacidad. */
export type Circulo = { readonly x: number; readonly y: number; readonly radio: number; readonly opacidad: number };

export type Estallido = {
  /** La onda: un anillo que crece y se apaga; `grosor` en lados de celda. */
  readonly onda: Circulo & { readonly grosor: number; readonly color: number };
  readonly chispas: readonly Circulo[];
  readonly colorChispas: number;
};

/** Desaceleración: rápido al salir, suave al final. */
const salida = (u: number): number => 1 - (1 - u) ** 3;

/** Número de chispas de un derrumbe de la oleada `k`: crece con la oleada hasta el máximo. */
export function numeroChispas(k: number, tema: Tema = TEMA): number {
  const c = tema.animacion.estallido.chispas;
  return Math.min(c.maximo, c.base + c.porOleada * Math.max(0, k - 1));
}

/** Color de las chispas de la oleada `k`: el de su posición en el arreglo, o el último. */
export function colorChispas(k: number, tema: Tema = TEMA): number {
  const colores = tema.animacion.estallido.chispas.colores;
  return colores[Math.min(colores.length, Math.max(1, k)) - 1] ?? tema.animacion.destelloImpacto.color;
}

/** Giro inicial de las chispas, entre 0 y 1 vuelta, que depende solo de la celda y la oleada. */
function giro(x: number, y: number, k: number): number {
  const h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(k, 83492791);
  return ((h >>> 0) % 1000) / 1000;
}

/** El estallido de un impacto en su avance `progreso` (de 0 a 1). */
export function estallidoDe(impacto: Impacto, tema: Tema = TEMA): Estallido {
  const { onda, chispas } = tema.animacion.estallido;
  const u = Math.min(1, Math.max(0, impacto.progreso));
  const e = salida(u);
  const n = numeroChispas(impacto.k, tema);
  const g = giro(impacto.x, impacto.y, impacto.k);
  const lista: Circulo[] = [];
  for (let i = 0; i < n; i++) {
    const angulo = 2 * Math.PI * ((i + g) / n);
    // Chispas alternas llegan un poco más lejos, para que no formen un anillo perfecto.
    const alcance = chispas.distancia * (i % 2 === 0 ? 1 : 0.7) * e;
    lista.push({
      x: impacto.x + Math.cos(angulo) * alcance,
      y: impacto.y + Math.sin(angulo) * alcance,
      radio: chispas.radio * (1 - 0.6 * u),
      opacidad: 1 - u,
    });
  }
  return {
    onda: { x: impacto.x, y: impacto.y, radio: onda.radioMaximo * e, opacidad: onda.opacidad * (1 - u), grosor: onda.grosor * (1 - 0.5 * u), color: onda.color },
    chispas: lista,
    colorChispas: colorChispas(impacto.k, tema),
  };
}

/** El texto de cadena en el centro del tablero: tamaño relativo y opacidad, o `null` si la oleada no lo muestra. */
export type Cadena = { readonly oleada: number; readonly escala: number; readonly opacidad: number };

/**
 * Cadena de la etiqueta en curso: desde `cadena.desdeOleada`, entra grande y se asienta en el primer cuarto de la
 * oleada, y se apaga en el último. Crece un 12 % por oleada, hasta el doble.
 */
export function cadenaDe(etiqueta: Etiqueta | null, tema: Tema = TEMA): Cadena | null {
  if (etiqueta === null || etiqueta.oleada < tema.animacion.estallido.cadena.desdeOleada) return null;
  const u = Math.min(1, Math.max(0, etiqueta.progreso));
  const entrada = Math.min(1, u / 0.25);
  const golpe = 1 + 0.6 * (1 - salida(entrada));
  const crecimiento = Math.min(2, 1 + 0.12 * (etiqueta.oleada - tema.animacion.estallido.cadena.desdeOleada));
  const opacidad = u > 0.75 ? (1 - u) / 0.25 : 1;
  return { oleada: etiqueta.oleada, escala: golpe * crecimiento, opacidad };
}
