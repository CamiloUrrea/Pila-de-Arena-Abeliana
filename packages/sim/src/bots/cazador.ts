import { aplicar } from '@pila/core';
import type { Estado, Evento } from '@pila/core';
import type { Bot } from '../bot.ts';
import { colocacionesDelPrimerGrano, confirmar } from './comun.ts';
import type { Colocar } from './comun.ts';

/**
 * Valor de una tirada para el cazador, con los eventos de su resolución y el estado al que lleva: el daño a los
 * enemigos y las caídas pesan más cuanto más abajo están (más cerca de escapar), cada escape resta mucho, y la carga
 * que queda donde estaban los enemigos vivos suma un poco (prepara derrumbes allí).
 */
function valorar(eventos: readonly Evento[], antes: Estado, despues: Estado): number {
  let valor = 0;
  const caidos = new Set<number>();
  for (const e of eventos) {
    if (e.tipo === 'EnemigoDanado') valor += (e.dano + Math.min(0, e.vida)) * (10 + 5 * e.y);
    else if (e.tipo === 'EnemigoDerrotado') {
      valor += 30 + 10 * e.y;
      caidos.add(e.id);
    }
    else if (e.tipo === 'EnemigoEscapa') valor -= 200;
  }
  // Carga que queda en las celdas donde estaban los enemigos que siguen vivos: la de su celda y la de sus vecinas
  // empujan derrumbes hacia ellos en la tirada siguiente.
  for (const e of antes.avalancha?.enemigos ?? []) {
    if (caidos.has(e.id)) continue;
    valor += (despues.celdas[e.y]?.[e.x] ?? 0) * (1 + e.y) * 0.5;
  }
  return valor;
}

/**
 * Resuelve en hipótesis la tirada con los granos ya colocados más `opcion`, como si la mano fuera solo esos granos:
 * así puede usar las reglas reales (`aplicar`) antes de tener la mano completa.
 */
function probar(estado: Estado, opcion: Colocar): number {
  const mano = estado.mano.map((g, i) => (i === opcion.indiceMano ? { tipo: g.tipo, celda: { x: opcion.x, y: opcion.y } } : g));
  const colocados = mano.filter((g) => g.celda !== null);
  const hipotesis: Estado = { ...estado, mano: colocados, ordenColocacion: colocados.map((_, i) => i) };
  const r = aplicar(hipotesis, { tipo: 'Confirmar' });
  return r.ok ? valorar(r.valor.eventos, estado, r.valor.estado) : Number.NEGATIVE_INFINITY;
}

/**
 * Bot cazador, para el modo Avalancha y sin azar: coloca cada grano, de uno en uno, en la celda que más vale si la
 * tirada se resolviera con los granos ya colocados más ese (ver `valorar`); en empate, la primera por filas. Confirma
 * con la mano completa y nunca deshace. Es codicioso: no planea más allá de la tirada.
 */
export const BOT_CAZADOR: Bot = {
  nombre: 'cazador',
  elegir(estado, acciones, azar) {
    let mejor: Colocar | undefined;
    let mejorValor = Number.NEGATIVE_INFINITY;
    for (const opcion of colocacionesDelPrimerGrano(acciones)) {
      const v = probar(estado, opcion);
      if (mejor === undefined || v > mejorValor) {
        mejor = opcion;
        mejorValor = v;
      }
    }
    return [mejor ?? confirmar(acciones), azar];
  },
};
