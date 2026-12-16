import { describe, expect, it } from 'vitest';
import { bpmHeroe, describirBichosHeroe, instanteDePulso, movimientoDeGesto, movimientoDeTecla } from '../src/heroeVista.ts';
import { periodoMs } from '../src/compas.ts';

describe('modo Héroe: vista', () => {
  it('gestos: el eje mayor manda y uno corto no cuenta', () => {
    expect(movimientoDeGesto(40, 5, 20)).toBe('derecha');
    expect(movimientoDeGesto(-3, -50, 20)).toBe('arriba');
    expect(movimientoDeGesto(0, 30, 20)).toBe('abajo');
    expect(movimientoDeGesto(-25, 10, 20)).toBe('izquierda');
    expect(movimientoDeGesto(10, 10, 20)).toBeNull();
  });

  it('teclas: flechas y WASD', () => {
    expect(movimientoDeTecla('ArrowUp')).toBe('arriba');
    expect(movimientoDeTecla('D')).toBe('derecha');
    expect(movimientoDeTecla('x')).toBeNull();
  });

  it('cada pulso se resuelve un poco después del pulso, y el tempo sube por nivel', () => {
    expect(instanteDePulso(2, 120)).toBeGreaterThan(2 * periodoMs(120));
    expect(instanteDePulso(3, 120)).toBeLessThan(3.5 * periodoMs(120));
    expect(bpmHeroe(3)).toBeGreaterThan(bpmHeroe(1));
  });

  it('los bichos van de su casilla anterior a la nueva', () => {
    const [b] = describirBichosHeroe([{ id: 1, tipo: 'escarabajo', x: 2, y: 3, vida: 2, espera: 4 }], new Map([[1, { x: 2, y: 2 }]]), 0.5, new Map(), 5);
    expect(b).toMatchObject({ x: 2, y: 2.5, vida: 2, vidaMaxima: 2 });
  });
});
