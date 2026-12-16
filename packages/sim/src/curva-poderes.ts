// Calibración de la curva de la partida con poderes: para cada ronda, la meta con la que el bot más fuerte gana una
// fracción objetivo de las rondas, suponiendo que el jugador lleva tantos poderes distintos como rondas ganó, elegidos
// al azar. Usa la propiedad del potencial (ver docs/simulador.md): con meta inalcanzable, la ronda de una semilla se
// gana con meta M si y solo si su potencial es al menos M.
import { parseArgs } from 'node:util';
import { CONFIG_INICIAL, IDS_PODER, aplicarPoderes } from '@pila/core';
import type { Config, IdPoder } from '@pila/core';
import { BOTS } from './bots/index.ts';
import { META_INALCANZABLE, simularPotencial } from './barrido.ts';

/** Todas las combinaciones de `k` elementos distintos de `items`, en orden canónico. */
export function combinaciones<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  const resultado: T[][] = [];
  items.forEach((item, i) => {
    for (const resto of combinaciones(items.slice(i + 1), k - 1)) resultado.push([item, ...resto]);
  });
  return resultado;
}

/** Potenciales de un bot en una ronda: los puntos finales de cada semilla de cada combinación, todos juntos. */
export type MezclaPotenciales = readonly number[];

/** Tasa de victoria con la meta `meta` en una mezcla de potenciales ordenada de menor a mayor (búsqueda binaria). */
export function tasaConMeta(ordenada: MezclaPotenciales, meta: number): number {
  if (ordenada.length === 0) return 0;
  let bajo = 0;
  let alto = ordenada.length;
  while (bajo < alto) {
    const medio = (bajo + alto) >>> 1;
    if ((ordenada[medio] ?? 0) < meta) bajo = medio + 1;
    else alto = medio;
  }
  return (ordenada.length - bajo) / ordenada.length;
}

/**
 * Cómo se resume la tasa de victoria de varios bots para compararla con el objetivo: la del más fuerte, o la media
 * (que no deja que una sola estrategia marque la dificultad).
 */
export type Criterio = 'fuerte' | 'media';

/** La tasa que se compara con el objetivo, según el criterio. */
export function tasaResumen(mezclas: readonly MezclaPotenciales[], meta: number, criterio: Criterio): number {
  const tasas = mezclas.map((m) => tasaConMeta(m, meta));
  if (tasas.length === 0) return 0;
  return criterio === 'fuerte' ? Math.max(...tasas) : tasas.reduce((a, b) => a + b, 0) / tasas.length;
}

/**
 * De las metas múltiplo de `paso` (desde `paso`), la que deja la tasa resumida de los bots (`criterio`) más cerca de
 * `objetivo`; a igual distancia, la menor. Las mezclas van ordenadas de menor a mayor.
 */
export function metaParaObjetivo(mezclas: readonly MezclaPotenciales[], objetivo: number, paso = 50, criterio: Criterio = 'fuerte'): number {
  let maximo = 0;
  for (const m of mezclas) maximo = Math.max(maximo, m.at(-1) ?? 0);
  let mejor = paso;
  let distancia = Infinity;
  for (let meta = paso; meta <= maximo + paso; meta += paso) {
    const d = Math.abs(tasaResumen(mezclas, meta, criterio) - objetivo);
    if (d < distancia) {
      mejor = meta;
      distancia = d;
    }
  }
  return mejor;
}

/** La configuración de una ronda de lado `lado` con los poderes `ids` y meta inalcanzable. */
function configConPoderes(lado: number, ids: readonly IdPoder[]): Config {
  const r = aplicarPoderes({ ...CONFIG_INICIAL, lado, meta: META_INALCANZABLE }, ids);
  if (!r.ok) throw new Error(`${r.error.campo}: ${r.error.motivo}`);
  return r.valor;
}

function principal(argv: readonly string[]): void {
  const args = argv[0] === '--' ? argv.slice(1) : [...argv];
  const { values } = parseArgs({
    args,
    options: {
      lados: { type: 'string', default: '3,4,5,6,6' },
      objetivos: { type: 'string', default: '0.6,0.7,0.6,0.5,0.4' },
      rondas: { type: 'string', default: '4000' },
      semilla: { type: 'string', default: '1' },
      criterio: { type: 'string', default: 'media' },
      bots: { type: 'string', default: 'avaro,borde,cargador' },
    },
    strict: true,
  });
  const lados = values.lados.split(',').map(Number);
  const objetivos = values.objetivos.split(',').map(Number);
  const rondas = Number(values.rondas);
  const semilla = Number(values.semilla);
  if (lados.length !== objetivos.length) throw new Error('--lados y --objetivos deben tener la misma longitud');
  const criterio: Criterio = values.criterio === 'fuerte' ? 'fuerte' : 'media';
  // Los bots del criterio deciden la meta; la tabla muestra además todos los demás.
  const delCriterio = values.bots.split(',');
  const nombres = [...delCriterio, ...Object.keys(BOTS).filter((n) => !delCriterio.includes(n))];
  console.log(`Criterio: ${criterio} de ${delCriterio.join(', ')}; la ronda 1 conserva la meta de CONFIG_INICIAL.\n`);
  console.log(`| Ronda | Lado | Poderes | Combinaciones | Meta (centésimas) | ${nombres.join(' | ')} |`);
  console.log(`| --- | --- | --- | --- | --- | ${nombres.map(() => '---').join(' | ')} |`);
  for (const [i, lado] of lados.entries()) {
    const k = Math.min(i, IDS_PODER.length);
    const combos = combinaciones(IDS_PODER, k);
    const mezclas = nombres.map((nombre) => {
      const bot = BOTS[nombre];
      if (bot === undefined) throw new Error(nombre);
      const mezcla = combos.flatMap((ids) => [...simularPotencial(configConPoderes(lado, ids), bot, semilla, rondas).porSemilla.values()]);
      return mezcla.sort((a, b) => a - b);
    });
    const meta = i === 0 && lado === CONFIG_INICIAL.lado ? CONFIG_INICIAL.meta : metaParaObjetivo(mezclas.slice(0, delCriterio.length), objetivos[i] ?? 0.5, 50, criterio);
    const tasas = mezclas.map((m) => `${(100 * tasaConMeta(m, meta)).toFixed(2)} %`);
    console.log(`| ${i + 1} | ${lado} | ${k} | ${combos.length} | ${meta} | ${tasas.join(' | ')} |`);
  }
}

if (import.meta.main) principal(process.argv.slice(2));
