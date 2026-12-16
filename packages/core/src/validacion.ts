import { dentro } from './rejilla.ts';
import { ENEMIGOS, esIdEnemigo } from './data/enemigos.ts';
import { hordaVencida } from './avalancha.ts';
import { FASES, NOMBRES_FLUJO, TIPOS_GRANO } from './tipos.ts';
import type { Config, ErrorConfig, ErrorEstado, Estado, Resultado } from './tipos.ts';

function falla<T>(campo: string, motivo: string): Resultado<T, { campo: string; motivo: string }> {
  return { ok: false, error: { campo, motivo } };
}

/**
 * Comprueba una configuración: enteros seguros, `lado ≥ 1`, `umbral` 4 (fijo en H1), `tiradas ≥ 1`,
 * `1 ≤ tamanoMano ≤` total del mazo, `0 ≤ siembra.min ≤ siembra.max < umbral`, cantidades del mazo ≥ 0,
 * `meta ≥ 1`, `multiplicadorPorOleada ≥ 0` y `topeOleadas ≥ 1`.
 *
 * @param config Configuración que se comprueba.
 * @returns La misma configuración, o el primer `ErrorConfig` con la ruta del campo y el motivo. Nunca lanza.
 */
export function validarConfig(config: Config): Resultado<Config, ErrorConfig> {
  const enteros: readonly (readonly [string, number])[] = [
    ['lado', config.lado],
    ['umbral', config.umbral],
    ['tiradas', config.tiradas],
    ['tamanoMano', config.tamanoMano],
    ['siembra.min', config.siembra.min],
    ['siembra.max', config.siembra.max],
    ...TIPOS_GRANO.map((tipo): readonly [string, number] => [`mazo.${tipo}`, config.mazo[tipo]]),
    ['meta', config.meta],
    ['multiplicadorPorOleada', config.multiplicadorPorOleada],
    ['topeOleadas', config.topeOleadas],
  ];
  for (const [campo, valor] of enteros) {
    if (!Number.isSafeInteger(valor)) return falla(campo, 'debe ser un entero seguro');
  }

  if (config.lado < 1) return falla('lado', 'debe ser al menos 1');
  // Fijo en H1: un derrumbe pierde 4 granos y envía uno a cada uno de sus 4 vecinos.
  // Con otro umbral se crearían o destruirían granos y dejaría de cumplirse la conservación.
  if (config.umbral !== 4) return falla('umbral', 'debe ser 4 en H1');
  if (config.tiradas < 1) return falla('tiradas', 'debe ser al menos 1');
  for (const tipo of TIPOS_GRANO) {
    if (config.mazo[tipo] < 0) return falla(`mazo.${tipo}`, 'no puede ser negativo');
  }
  const totalMazo = TIPOS_GRANO.reduce((suma, tipo) => suma + config.mazo[tipo], 0);
  if (config.tamanoMano < 1) return falla('tamanoMano', 'debe ser al menos 1');
  if (config.tamanoMano > totalMazo) return falla('tamanoMano', `no puede superar el total del mazo (${totalMazo})`);
  if (config.siembra.min < 0) return falla('siembra.min', 'no puede ser negativo');
  if (config.siembra.min > config.siembra.max) return falla('siembra.max', 'no puede ser menor que siembra.min');
  if (config.siembra.max >= config.umbral) {
    return falla('siembra.max', `debe ser menor que el umbral (${config.umbral}) para que la rejilla inicial sea estable`);
  }
  if (config.meta < 1) return falla('meta', 'debe ser al menos 1');
  if (config.multiplicadorPorOleada < 0) return falla('multiplicadorPorOleada', 'no puede ser negativo');
  if (config.topeOleadas < 1) return falla('topeOleadas', 'debe ser al menos 1');

  const { horda } = config;
  if (horda !== undefined) {
    if (!Number.isSafeInteger(horda.vidas) || horda.vidas < 1) return falla('horda.vidas', 'debe ser un entero de al menos 1');
    if (horda.llegadas.length < 1) return falla('horda.llegadas', 'debe tener al menos una entrada');
    let total = 0;
    for (const [t, llegada] of horda.llegadas.entries()) {
      for (const [i, id] of llegada.entries()) {
        if (!esIdEnemigo(id)) return falla(`horda.llegadas[${t}][${i}]`, `enemigo desconocido: ${String(id)}`);
      }
      total += llegada.length;
    }
    if (total < 1) return falla('horda.llegadas', 'debe traer al menos un enemigo');
    // Con estas tiradas, cada enemigo tiene tiempo de llegar y de cruzar el tablero aunque espere en la cola.
    const lento = Math.max(...Object.values(ENEMIGOS).map((d) => d.avanzaCada));
    const minimo = horda.llegadas.length + total + (config.lado + 1) * lento;
    if (config.tiradas < minimo) return falla('tiradas', `con horda debe ser al menos ${minimo}`);
  }

  return { ok: true, valor: config };
}

/**
 * Comprueba los invariantes de un estado (sección «Invariantes y pruebas»): configuración válida, rejilla
 * `lado × lado` de enteros ≥ 0, contadores enteros ≥ 0, fase coherente con puntos y tiradas, granos colocados
 * dentro de la rejilla, `ordenColocacion` con exactamente los granos colocados, composición del mazo
 * conservada y flujos de azar válidos.
 *
 * @param estado Estado que se comprueba.
 * @returns El mismo estado, o el primer `ErrorEstado` con la ruta del campo y el motivo. Nunca lanza.
 */
export function validarEstado(estado: Estado): Resultado<Estado, ErrorEstado> {
  const config = validarConfig(estado.config);
  if (!config.ok) return falla(`config.${config.error.campo}`, config.error.motivo);
  const { lado } = estado.config;

  if (!FASES.includes(estado.fase)) return falla('fase', `fase desconocida: ${String(estado.fase)}`);

  if (estado.celdas.length !== lado) return falla('celdas', `debe tener ${lado} filas`);
  for (const [y, fila] of estado.celdas.entries()) {
    if (fila.length !== lado) return falla(`celdas[${y}]`, `debe tener ${lado} columnas`);
    for (const [x, valor] of fila.entries()) {
      if (!Number.isSafeInteger(valor) || valor < 0) {
        return falla(`celdas[${y}][${x}]`, 'debe ser un entero seguro mayor o igual que 0');
      }
    }
  }

  const contadores: readonly ('tiradasRestantes' | 'puntos')[] = ['tiradasRestantes', 'puntos'];
  for (const campo of contadores) {
    const valor = estado[campo];
    if (!Number.isSafeInteger(valor) || valor < 0) return falla(campo, 'debe ser un entero seguro mayor o igual que 0');
  }

  for (const [i, grano] of estado.mano.entries()) {
    if (grano.celda !== null && !dentro(lado, grano.celda.x, grano.celda.y)) {
      return falla(`mano[${i}].celda`, 'está fuera de la rejilla');
    }
  }

  const { horda } = estado.config;
  if ((horda === undefined) !== (estado.avalancha === undefined)) {
    return falla('avalancha', 'debe estar si y solo si la configuración tiene horda');
  }
  if (horda !== undefined && estado.avalancha !== undefined) {
    const a = estado.avalancha;
    const enteros: readonly (readonly [string, number])[] = [
      ['vidas', a.vidas],
      ['turno', a.turno],
      ['siguienteId', a.siguienteId],
      ['derrotados', a.derrotados],
      ['escapados', a.escapados],
    ];
    for (const [campo, valor] of enteros) {
      if (!Number.isSafeInteger(valor) || valor < 0) return falla(`avalancha.${campo}`, 'debe ser un entero seguro mayor o igual que 0');
    }
    if (a.vidas > horda.vidas) return falla('avalancha.vidas', `no puede superar las de la horda (${horda.vidas})`);
    const ocupadas = new Set<string>();
    const ids = new Set<number>();
    for (const [i, e] of a.enemigos.entries()) {
      const ruta = `avalancha.enemigos[${i}]`;
      if (!esIdEnemigo(e.tipo)) return falla(`${ruta}.tipo`, `enemigo desconocido: ${String(e.tipo)}`);
      if (!dentro(lado, e.x, e.y)) return falla(ruta, 'está fuera de la rejilla');
      const def = ENEMIGOS[e.tipo];
      if (!Number.isSafeInteger(e.vida) || e.vida < 1 || e.vida > def.vida) return falla(`${ruta}.vida`, `debe ser un entero de 1 a ${def.vida}`);
      if (!Number.isSafeInteger(e.espera) || e.espera < 0 || e.espera >= def.avanzaCada) {
        return falla(`${ruta}.espera`, `debe ser un entero de 0 a ${def.avanzaCada - 1}`);
      }
      if (!Number.isSafeInteger(e.id) || e.id < 1 || e.id >= a.siguienteId || ids.has(e.id)) return falla(`${ruta}.id`, 'debe ser único y menor que siguienteId');
      const clave = `${e.x},${e.y}`;
      if (ocupadas.has(clave)) return falla(ruta, 'comparte celda con otro enemigo');
      ocupadas.add(clave);
      ids.add(e.id);
    }
    for (const [i, id] of a.pendientes.entries()) {
      if (!esIdEnemigo(id)) return falla(`avalancha.pendientes[${i}]`, `enemigo desconocido: ${String(id)}`);
    }
    if (a.flujo.length !== 4 || a.flujo.some((p) => !Number.isInteger(p) || p < 0 || p > 0xffffffff) || a.flujo.every((p) => p === 0)) {
      return falla('avalancha.flujo', 'debe ser un flujo válido');
    }
    const vencida = hordaVencida(horda, a);
    const { fase, tiradasRestantes } = estado;
    if (fase === 'ganada' && !(vencida && a.vidas > 0)) return falla('fase', 'ganada exige la horda vencida con vidas');
    if (fase === 'perdida' && a.vidas > 0 && tiradasRestantes > 0) return falla('fase', 'perdida exige 0 vidas o 0 tiradas');
    if (fase === 'colocando' && (vencida || a.vidas < 1 || tiradasRestantes < 1)) {
      return falla('fase', 'colocando exige horda sin vencer, vidas y tiradas');
    }
  } else {
    const errorFase = validarFaseClasica(estado);
    if (errorFase !== null) return errorFase;
  }

  const vistos = new Set<number>();
  for (const [j, i] of estado.ordenColocacion.entries()) {
    if (!Number.isInteger(i) || i < 0 || i >= estado.mano.length) {
      return falla(`ordenColocacion[${j}]`, `el índice ${i} no está en la mano`);
    }
    if (vistos.has(i)) return falla(`ordenColocacion[${j}]`, `el índice ${i} está repetido`);
    if (estado.mano[i]?.celda === null) return falla(`ordenColocacion[${j}]`, `el grano ${i} no está colocado`);
    vistos.add(i);
  }
  for (const [i, grano] of estado.mano.entries()) {
    if (grano.celda !== null && !vistos.has(i)) return falla('ordenColocacion', `falta el grano colocado ${i}`);
  }

  const todos = [...estado.mazo, ...estado.mano.map((grano) => grano.tipo), ...estado.usados];
  for (const tipo of TIPOS_GRANO) {
    const n = todos.filter((t) => t === tipo).length;
    if (n !== estado.config.mazo[tipo]) {
      return falla('mazo', `mazo + mano + usados tiene ${n} de ${tipo} y la configuración ${estado.config.mazo[tipo]}`);
    }
  }
  const desconocido = todos.find((t) => !TIPOS_GRANO.includes(t));
  if (desconocido !== undefined) return falla('mazo', `tipo de grano desconocido: ${String(desconocido)}`);

  const claves = Object.keys(estado.rng);
  const extra = claves.find((clave) => !NOMBRES_FLUJO.some((nombre) => nombre === clave));
  if (extra !== undefined) return falla(`rng.${extra}`, 'flujo desconocido');
  for (const nombre of NOMBRES_FLUJO) {
    if (!claves.includes(nombre)) return falla(`rng.${nombre}`, 'falta el flujo');
    const flujo: readonly number[] = estado.rng[nombre];
    if (flujo.length !== 4) return falla(`rng.${nombre}`, 'debe tener 4 palabras');
    for (const [i, palabra] of flujo.entries()) {
      if (!Number.isInteger(palabra) || palabra < 0 || palabra > 0xffffffff) {
        return falla(`rng.${nombre}[${i}]`, 'debe ser un entero de 0 a 2^32−1');
      }
    }
    if (flujo.every((palabra) => palabra === 0)) return falla(`rng.${nombre}`, 'no puede ser todo ceros');
  }

  return { ok: true, valor: estado };
}

/** Fase coherente con puntos y tiradas en la ronda clásica, o `null`. */
function validarFaseClasica(estado: Estado): Resultado<Estado, ErrorEstado> | null {
  const { meta } = estado.config;
  const { fase, puntos, tiradasRestantes } = estado;
  if (fase === 'ganada' && puntos < meta) return falla<Estado>('fase', `ganada exige puntos (${puntos}) >= meta (${meta})`);
  if (fase !== 'ganada' && puntos >= meta) return falla<Estado>('fase', `${fase} exige puntos (${puntos}) < meta (${meta})`);
  if (fase === 'perdida' && tiradasRestantes !== 0) {
    return falla<Estado>('fase', `perdida exige 0 tiradas restantes y quedan ${tiradasRestantes}`);
  }
  if (fase === 'colocando' && tiradasRestantes < 1) return falla<Estado>('fase', 'colocando exige al menos 1 tirada restante');
  return null;
}
