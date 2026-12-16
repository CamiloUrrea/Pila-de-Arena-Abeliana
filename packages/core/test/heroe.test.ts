import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { MOVIMIENTOS, NIVELES_HEROE, iniciarHeroe, leerGrupos, periodoEnemigo, pulsoHeroe } from '../src/index.ts';
import type { ConfigHeroe, EstadoHeroe, Movimiento } from '../src/index.ts';

const VACIO: ConfigHeroe = { lado: 5, umbral: 4, vidas: 3, pulsosPorLlegada: 100, llegadas: [] };
const conCeldas = (e: EstadoHeroe, celdas: number[][]): EstadoHeroe => ({ ...e, celdas });

describe('modo Héroe', () => {
  it('empieza abajo en el centro, con el tablero vacío y el primer grupo arriba', () => {
    const e = iniciarHeroe({ ...VACIO, llegadas: leerGrupos('ee') }, 3);
    expect(e.heroe).toEqual({ x: 2, y: 4 });
    expect(e.enemigos).toHaveLength(2);
    expect(e.enemigos.every((b) => b.y === 0)).toBe(true);
  });

  it('al moverse deja un grano (dos en fiebre) en la casilla que abandona; contra el borde no se mueve', () => {
    const e = iniciarHeroe(VACIO, 1);
    const r = pulsoHeroe(e, 'arriba').estado;
    expect(r.heroe).toEqual({ x: 2, y: 3 });
    expect(r.celdas[4]?.[2]).toBe(1);
    expect(pulsoHeroe(e, 'izquierda', 2).estado.celdas[4]?.[2]).toBe(2);
    expect(pulsoHeroe(e, 'abajo').estado.heroe).toEqual(e.heroe);
  });

  it('un derrumbe daña a los bichos de su casilla y de las vecinas', () => {
    let e = iniciarHeroe(VACIO, 1);
    e = { ...e, heroe: { x: 2, y: 3 }, enemigos: [{ id: 1, tipo: 'caparazon', x: 1, y: 2, vida: 5, espera: 99 }] };
    const celdas = [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ];
    (celdas[2] as number[])[2] = 3;
    // El héroe está sobre la casilla cargada (2,2): al bajar deja el cuarto grano y la derrumba; el caparazón es vecino.
    e = conCeldas({ ...e, heroe: { x: 2, y: 2 } }, celdas);
    const { estado, eventos } = pulsoHeroe(e, 'abajo');
    expect(eventos.some((ev) => ev.tipo === 'Derrumbes')).toBe(true);
    expect(estado.enemigos[0]?.vida).toBe(4);
  });

  it('embestir a un bicho le quita una vida sin moverse', () => {
    let e = iniciarHeroe(VACIO, 1);
    e = { ...e, enemigos: [{ id: 1, tipo: 'escarabajo', x: 2, y: 3, vida: 2, espera: 99 }] };
    const r = pulsoHeroe(e, 'arriba');
    expect(r.estado.heroe).toEqual(e.heroe);
    expect(r.estado.enemigos[0]?.vida).toBe(1);
  });

  it('los bichos bajan a su ritmo, aplanan la casilla, golpean al héroe y cuestan una vida al escapar', () => {
    let e = iniciarHeroe(VACIO, 1);
    const celdas = [0, 1, 2, 3, 4].map(() => [3, 3, 3, 3, 3].map(() => 2));
    e = conCeldas({ ...e, enemigos: [{ id: 1, tipo: 'escarabajo', x: 0, y: 0, vida: 2, espera: 1 }] }, celdas);
    const r = pulsoHeroe(e, null).estado;
    expect(r.enemigos[0]).toMatchObject({ x: 0, y: 1, espera: periodoEnemigo('escarabajo') });
    expect(r.celdas[1]?.[0]).toBe(0);
    const sobre = { ...iniciarHeroe(VACIO, 1), enemigos: [{ id: 1, tipo: 'escarabajo' as const, x: 2, y: 3, vida: 2, espera: 1 }] };
    expect(pulsoHeroe(sobre, null).estado.vidas).toBe(2);
    const abajo = { ...iniciarHeroe(VACIO, 1), enemigos: [{ id: 1, tipo: 'escarabajo' as const, x: 0, y: 4, vida: 2, espera: 1 }] };
    const fuera = pulsoHeroe(abajo, null).estado;
    expect(fuera.vidas).toBe(2);
    expect(fuera.escapados).toBe(1);
  });

  it('quedarse quieto pierde los niveles; sin bichos ni llegadas pendientes, se gana', () => {
    for (const config of NIVELES_HEROE) {
      let e = iniciarHeroe(config, 5);
      for (let i = 0; i < 1000 && e.fase === 'jugando'; i++) e = pulsoHeroe(e, null).estado;
      expect(e.fase).toBe('perdida');
    }
    const vacio = iniciarHeroe(VACIO, 1);
    expect(pulsoHeroe(vacio, null).estado.fase).toBe('ganada');
  });

  it('propiedad: determinista, sin bichos en la misma casilla, cargas estables y el héroe dentro del tablero', () => {
    const arbMov = fc.constantFrom<Movimiento | null>(null, ...MOVIMIENTOS);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1000 }), fc.array(arbMov, { maxLength: 120 }), (semilla, movs) => {
        const config = NIVELES_HEROE[1] ?? VACIO;
        let a = iniciarHeroe(config, semilla);
        let b = iniciarHeroe(config, semilla);
        for (const m of movs) {
          a = pulsoHeroe(a, m).estado;
          b = pulsoHeroe(b, m).estado;
          const claves = a.enemigos.map((x) => `${x.x},${x.y}`);
          if (new Set(claves).size !== claves.length) return false;
          if (a.celdas.some((f) => f.some((v) => v < 0 || v >= config.umbral))) return false;
          if (a.heroe.x < 0 || a.heroe.y < 0 || a.heroe.x >= config.lado || a.heroe.y >= config.lado) return false;
        }
        return JSON.stringify(a) === JSON.stringify(b);
      }),
      { numRuns: 60 },
    );
  });
});
