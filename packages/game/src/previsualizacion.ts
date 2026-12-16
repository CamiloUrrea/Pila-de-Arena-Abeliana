// Vista previa pura de la mano colocada: lo que sumarían sus granos si se confirmara ahora. Usa la misma función
// del núcleo que `Confirmar` (`aplicarAdiciones`), así que no duplica ninguna regla de los granos.
import { aplicar, aplicarAdiciones } from '@pila/core';
import type { Colocacion, Estado } from '@pila/core';

export type Prevision = {
  /** Rejilla tras sumar los granos colocados, antes de cualquier derrumbe. */
  readonly proyectada: Estado['celdas'];
  /** Granos que recibiría cada celda (`proyectada − celdas`, nunca negativo), indexados `[y][x]`. */
  readonly previstas: Estado['celdas'];
};

/** Calcula la vista previa de las colocaciones provisionales de la mano. No modifica `estado`. */
export function calcularPrevistas(estado: Estado): Prevision {
  const colocaciones: Colocacion[] = estado.mano.flatMap(({ tipo, celda }) =>
    celda === null ? [] : [{ tipo, x: celda.x, y: celda.y }],
  );
  const { celdas: proyectada } = aplicarAdiciones(estado.celdas, colocaciones);
  const previstas = proyectada.map((fila, y) => fila.map((valor, x) => Math.max(0, valor - (estado.celdas[y]?.[x] ?? 0))));
  return { proyectada, previstas };
}

export type PrevisionConCandidata = Prevision & {
  /** Granos que añade solo la candidata, indexados `[y][x]`: la diferencia con la previsión sin ella. */
  readonly candidata: Estado['celdas'];
};

/**
 * Vista previa con una colocación hipotética: el grano `indiceSeleccionado` en `celda`, sumado a las colocaciones
 * provisionales ya hechas. No llama a `aplicar` ni modifica `estado`. Sin grano seleccionado (o si ya está
 * colocado), o con la celda fuera de la rejilla, devuelve lo mismo que `calcularPrevistas` y la candidata a cero.
 */
export function calcularPrevistasConCandidata(
  estado: Estado,
  indiceSeleccionado: number | null,
  celda: { readonly x: number; readonly y: number } | null,
): PrevisionConCandidata {
  const base = calcularPrevistas(estado);
  const grano = indiceSeleccionado === null ? undefined : estado.mano[indiceSeleccionado];
  const lado = estado.celdas.length;
  const dentro = (v: number): boolean => Number.isInteger(v) && v >= 0 && v < lado;
  if (grano === undefined || grano.celda !== null || celda === null || !dentro(celda.x) || !dentro(celda.y)) {
    return { ...base, candidata: base.previstas.map((fila) => fila.map(() => 0)) };
  }
  const { celdas: proyectada } = aplicarAdiciones(base.proyectada, [{ tipo: grano.tipo, x: celda.x, y: celda.y }]);
  const previstas = proyectada.map((fila, y) => fila.map((valor, x) => Math.max(0, valor - (estado.celdas[y]?.[x] ?? 0))));
  const candidata = proyectada.map((fila, y) => fila.map((valor, x) => valor - (base.proyectada[y]?.[x] ?? 0)));
  return { proyectada, previstas, candidata };
}

/** Daño previsto a un bicho: cuánta vida perdería y si caería. */
export type DanoPrevisto = { readonly dano: number; readonly cae: boolean };

/**
 * Modo Avalancha: el daño que recibiría cada bicho (por su `id`) si la tirada se resolviera ahora con los granos ya
 * colocados más, si la hay, la candidata (`indiceSeleccionado` en `celda`). Resuelve la tirada con las reglas reales
 * (`aplicar` con `Confirmar` sobre una mano hecha solo de esos granos), así que no duplica ninguna regla. Sin granos
 * colocados ni candidata, o fuera del modo Avalancha, vacía. No modifica `estado`.
 */
export function preverDano(
  estado: Estado,
  indiceSeleccionado: number | null,
  celda: { readonly x: number; readonly y: number } | null,
): ReadonlyMap<number, DanoPrevisto> {
  const vacio = new Map<number, DanoPrevisto>();
  if (estado.avalancha === undefined || estado.fase !== 'colocando') return vacio;
  const lado = estado.celdas.length;
  const dentro = (v: number): boolean => Number.isInteger(v) && v >= 0 && v < lado;
  const mano = estado.mano.map((g, i) =>
    i === indiceSeleccionado && g.celda === null && celda !== null && dentro(celda.x) && dentro(celda.y) ? { tipo: g.tipo, celda: { x: celda.x, y: celda.y } } : g,
  );
  const colocados = mano.filter((g) => g.celda !== null);
  if (colocados.length === 0) return vacio;
  const r = aplicar({ ...estado, mano: colocados, ordenColocacion: colocados.map((_, i) => i) }, { tipo: 'Confirmar' });
  if (!r.ok) return vacio;
  const previsto = new Map<number, DanoPrevisto>();
  for (const e of r.valor.eventos) {
    if (e.tipo === 'EnemigoDanado') previsto.set(e.id, { dano: e.dano, cae: e.vida <= 0 });
  }
  return previsto;
}
