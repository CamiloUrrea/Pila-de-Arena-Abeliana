import { describe, expect, it } from 'vitest';
import { CURVA_PARTIDA } from '../src/partida.ts';
import { opcionesFin } from '../src/opcionesFin.ts';
import type { EstadoPartida } from '../src/partida.ts';
import { rondaJuegoDePartida } from '../src/rondas.ts';

const PARTIDA: EstadoPartida = { semilla: 3, ronda: 2, rondas: CURVA_PARTIDA.rondas.length, fase: 'jugando', poderes: [] };

function estadoEn(fase: 'ganada' | 'perdida') {
  const r = rondaJuegoDePartida(PARTIDA);
  if (!r.ok) throw new Error('sin ronda');
  return { ...r.valor.ui.estado, fase };
}

describe('opcionesFin', () => {
  it('al ganar una ronda que no es la última: tres poderes, cada uno para la siguiente ronda', () => {
    const ops = opcionesFin(estadoEn('ganada'), PARTIDA);
    expect(ops).toHaveLength(3);
    for (const o of ops) {
      expect(o.continuacion).toBe('siguienteRonda');
      expect(o.poder).not.toBeNull();
    }
  });

  it('al perder sin haber revivido: revivir (con el número de la ronda), nueva partida y desafío diario', () => {
    const ops = opcionesFin(estadoEn('perdida'), PARTIDA);
    expect(ops.map((o) => o.continuacion)).toEqual(['revivir', 'nuevaPartida', 'desafioDiario']);
    expect(ops[0]?.descripcion).toContain('ronda 2');
  });

  it('tras revivir o al ganar la última ronda: nueva partida y desafío diario; en práctica, ninguna', () => {
    expect(opcionesFin(estadoEn('perdida'), { ...PARTIDA, revivida: true }).map((o) => o.continuacion)).toEqual(['nuevaPartida', 'desafioDiario']);
    expect(opcionesFin(estadoEn('ganada'), { ...PARTIDA, ronda: PARTIDA.rondas }).map((o) => o.continuacion)).toEqual(['nuevaPartida', 'desafioDiario']);
    expect(opcionesFin(estadoEn('perdida'), null)).toEqual([]);
  });
});
