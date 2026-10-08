// Curva de la partida del MVP: cuántas rondas tiene y la configuración de cada una. Es contenido de balance, no una
// regla del núcleo: las reglas de una ronda no cambian, solo sus datos. Los valores salen del simulador y están
// documentados en docs/simulador.md («Curva de la partida»).
import type { Config, Resultado } from '../tipos.ts';
import { CONFIG_INICIAL } from './config-inicial.ts';

/**
 * Lado y meta (en centésimas) de cada ronda, desde la 1. Todo lo demás es `CONFIG_INICIAL`: misma mano, tiradas,
 * siembra, mazo y multiplicador en todas las rondas.
 *
 * - Ronda 1: `CONFIG_INICIAL` (T2.5).
 * - Rondas 2 y 3: las provisionales de la puerta de H2 (T2.5).
 * - Ronda 4: meta objetivo del aleatorio al 30 % en 6×6, con el criterio de las rondas 2 y 3 (T3.7).
 * - Rondas 5 a 8: la tasa del bot más fuerte baja en pasos casi iguales hasta ≈25 % (T3.7, provisional).
 */
const RONDAS: readonly { readonly lado: number; readonly meta: number }[] = [
  { lado: 3, meta: 5000 },
  { lado: 4, meta: 4650 },
  { lado: 5, meta: 4250 },
  { lado: 6, meta: 2350 },
  { lado: 6, meta: 3450 },
  { lado: 6, meta: 3800 },
  { lado: 6, meta: 4150 },
  { lado: 6, meta: 5000 },
];

/**
 * Curva de una partida: la configuración de cada ronda, desde la 1. Su longitud es el número de rondas. Quien la
 * use debe leer el número de rondas de aquí y no suponer 8, para que otra curva (por ejemplo, la de un modo infinito
 * futuro) sea solo un cambio de datos.
 */
export type CurvaPartida = { readonly rondas: readonly Config[] };

/** La curva provisional del MVP: 8 rondas con lados 3, 4, 5, 6, 6, 6, 6 y 6. */
export const CURVA_PARTIDA: CurvaPartida = {
  rondas: RONDAS.map(({ lado, meta }) => ({ ...CONFIG_INICIAL, lado, meta })),
};

/** La ronda pedida no existe en la curva: no es un entero de 1 al número de rondas. */
export type ErrorCurva = { readonly tipo: 'RondaFueraDeCurva'; readonly ronda: number; readonly rondas: number };

/**
 * Configuración de la ronda `ronda` (desde 1) de la curva. Una ronda que no sea un entero de 1 a
 * `curva.rondas.length` devuelve `RondaFueraDeCurva`. Nunca lanza.
 */
export function configDeRonda(ronda: number, curva: CurvaPartida = CURVA_PARTIDA): Resultado<Config, ErrorCurva> {
  const config = Number.isInteger(ronda) && ronda >= 1 ? curva.rondas[ronda - 1] : undefined;
  if (config === undefined) return { ok: false, error: { tipo: 'RondaFueraDeCurva', ronda, rondas: curva.rondas.length } };
  return { ok: true, valor: config };
}
