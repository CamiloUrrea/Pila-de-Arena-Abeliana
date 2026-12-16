// Reglas del modo Avalancha. Tras cada tirada: los derrumbes dañan a los enemigos de sus celdas (uno de daño por
// cada derrumbe de su celda), caen los que se quedan sin vida, el resto avanza hacia abajo y aplana la arena de su
// celda nueva, los que salen por abajo quitan una vida y llegan los enemigos de la horda por la fila de arriba. Todo
// es determinista: el único azar, la columna de cada llegada, sale del flujo `horda`.
import { enteroEnRango } from './azar.ts';
import { ENEMIGOS } from './data/enemigos.ts';
import type { Evento } from './eventos.ts';
import type { Celdas, Enemigo, EstadoAvalancha, Horda, IdEnemigo } from './tipos.ts';

type Rejilla = number[][];

/** Resultado de un paso de la avalancha: la rejilla aplanada, el estado nuevo y sus eventos. */
/** Vidas que quita cada derrumbe de la celda de un enemigo en una tirada en fiebre (`Confirmar` con `fiebre`). */
export const DANO_FIEBRE = 2;

export type PasoAvalancha = { readonly celdas: Celdas; readonly avalancha: EstadoAvalancha; readonly eventos: readonly Evento[] };

/** La horda está acabada: ya llegó todo, no espera nadie y no queda ningún enemigo en el tablero. */
export function hordaVencida(horda: Horda, a: EstadoAvalancha): boolean {
  return a.turno >= horda.llegadas.length - 1 && a.pendientes.length === 0 && a.enemigos.length === 0;
}

/** Aplana la celda `(x, y)` de `rejilla` (la deja en 0) y devuelve cuántos granos quitó. */
function aplanar(rejilla: Rejilla, x: number, y: number): number {
  const fila = rejilla[y];
  const antes = fila?.[x] ?? 0;
  if (fila !== undefined) fila[x] = 0;
  return antes;
}

/**
 * Hace llegar a los pendientes más los de `nuevos`, en orden, por la fila de arriba: cada uno a una columna libre al
 * azar; los que no caben siguen pendientes. Muta `rejilla`, `enemigos` y `eventos`.
 */
function llegar(
  a: EstadoAvalancha,
  nuevos: readonly IdEnemigo[],
  rejilla: Rejilla,
  enemigos: Enemigo[],
  eventos: Evento[],
): Pick<EstadoAvalancha, 'pendientes' | 'siguienteId' | 'flujo'> {
  const lado = rejilla.length;
  const cola = [...a.pendientes, ...nuevos];
  let { siguienteId, flujo } = a;
  while (cola.length > 0) {
    const libres: number[] = [];
    for (let x = 0; x < lado; x++) if (!enemigos.some((e) => e.y === 0 && e.x === x)) libres.push(x);
    if (libres.length === 0) break;
    const tipo = cola.shift();
    if (tipo === undefined) break;
    const [i, siguiente] = enteroEnRango(flujo, 0, libres.length - 1);
    flujo = siguiente;
    const x = libres[i] ?? 0;
    const def = ENEMIGOS[tipo];
    const enemigo: Enemigo = { id: siguienteId, tipo, x, y: 0, vida: def.vida, espera: def.avanzaCada - 1 };
    siguienteId++;
    enemigos.push(enemigo);
    const aplanados = aplanar(rejilla, x, 0);
    eventos.push({ tipo: 'EnemigoLlega', id: enemigo.id, enemigo: tipo, x, y: 0, vida: enemigo.vida, aplanados });
  }
  return { pendientes: cola, siguienteId, flujo };
}

/** Estado inicial de la avalancha con su flujo, tras las llegadas de `llegadas[0]`. No muta la entrada. */
export function iniciarAvalancha(horda: Horda, celdas: Celdas, flujo: EstadoAvalancha['flujo']): PasoAvalancha {
  const rejilla = celdas.map((fila) => [...fila]);
  const enemigos: Enemigo[] = [];
  const eventos: Evento[] = [];
  const base: EstadoAvalancha = { vidas: horda.vidas, turno: 0, enemigos: [], pendientes: [], siguienteId: 1, derrotados: 0, escapados: 0, flujo };
  const llegada = llegar(base, horda.llegadas[0] ?? [], rejilla, enemigos, eventos);
  return { celdas: rejilla, avalancha: { ...base, ...llegada, enemigos }, eventos };
}

/**
 * Paso de la avalancha tras resolver una tirada, con la rejilla ya estable y los derrumbes de cada celda:
 * 1. Daño: cada enemigo pierde tanta vida como veces se derrumbó su celda (por `danoPorDerrumbe`, 2 en fiebre); los
 *    que llegan a 0 caen.
 * 2. Avance: de abajo arriba (y de izquierda a derecha), cada enemigo al que le toca baja sus filas sin atravesar a
 *    otro; si sale por abajo, el jugador pierde una vida (nunca por debajo de 0); si no, aplana su celda nueva.
 * 3. Llegadas: los pendientes y los de `llegadas[turno + 1]`.
 * No muta la entrada.
 */
export function pasoAvalancha(horda: Horda, a: EstadoAvalancha, celdas: Celdas, derrumbesPorCelda: Celdas, danoPorDerrumbe = 1): PasoAvalancha {
  const rejilla = celdas.map((fila) => [...fila]);
  const lado = rejilla.length;
  const eventos: Evento[] = [];

  // 1. Daño.
  let derrotados = a.derrotados;
  const vivos: Enemigo[] = [];
  for (const e of a.enemigos) {
    const dano = (derrumbesPorCelda[e.y]?.[e.x] ?? 0) * danoPorDerrumbe;
    if (dano === 0) {
      vivos.push(e);
      continue;
    }
    const vida = e.vida - dano;
    eventos.push({ tipo: 'EnemigoDanado', id: e.id, x: e.x, y: e.y, dano, vida });
    if (vida <= 0) {
      eventos.push({ tipo: 'EnemigoDerrotado', id: e.id, x: e.x, y: e.y });
      derrotados++;
    } else vivos.push({ ...e, vida });
  }

  // 2. Avance, de abajo arriba.
  const orden = [...vivos].sort((p, q) => q.y - p.y || p.x - q.x);
  const enemigos: Enemigo[] = [];
  let vidas = a.vidas;
  let escapados = a.escapados;
  // Los de abajo ya se movieron: solo ellos pueden cerrar el paso.
  const ocupada = (x: number, y: number): boolean => enemigos.some((e) => e.x === x && e.y === y);
  for (const e of orden) {
    const def = ENEMIGOS[e.tipo];
    if (e.espera > 0) {
      enemigos.push({ ...e, espera: e.espera - 1 });
      continue;
    }
    let y = e.y;
    let escapa = false;
    for (let paso = 0; paso < def.filas; paso++) {
      if (y + 1 >= lado) {
        escapa = true;
        break;
      }
      if (ocupada(e.x, y + 1)) break;
      y++;
    }
    if (escapa) {
      vidas = Math.max(0, vidas - 1);
      escapados++;
      eventos.push({ tipo: 'EnemigoEscapa', id: e.id, x: e.x, y: e.y, vidas });
      continue;
    }
    const movido: Enemigo = { ...e, y, espera: def.avanzaCada - 1 };
    enemigos.push(movido);
    if (y !== e.y) {
      const aplanados = aplanar(rejilla, e.x, y);
      eventos.push({ tipo: 'EnemigoAvanza', id: e.id, desde: { x: e.x, y: e.y }, hacia: { x: e.x, y }, aplanados });
    }
  }

  // 3. Llegadas.
  const turno = a.turno + 1;
  const despues: EstadoAvalancha = { ...a, vidas, turno, derrotados, escapados, enemigos: [] };
  const llegada = vidas > 0 ? llegar(despues, horda.llegadas[turno] ?? [], rejilla, enemigos, eventos) : { pendientes: a.pendientes, siguienteId: a.siguienteId, flujo: a.flujo };
  // Orden canónico: por filas y columnas.
  enemigos.sort((p, q) => p.y - q.y || p.x - q.x);
  return { celdas: rejilla, avalancha: { ...despues, ...llegada, enemigos }, eventos };
}
