import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { DUELO_BASE, RIVALES_DUELO, azarDuelo, iniciarDuelo, jugadaValida, jugadasValidas, jugarDuelo, mejorJugada, recuento } from '../src/index.ts';
import type { CasillaDuelo, EstadoDuelo } from '../src/index.ts';

/** Un estado con el tablero dado por filas de texto: «.» vacía, «aN» del jugador con N granos, «bN» del rival, «nN» neutral. */
function tablero(filas: readonly string[], cambios: Partial<EstadoDuelo> = {}): EstadoDuelo {
  const casillas = filas.map((f) =>
    f.split(' ').map((t): CasillaDuelo => {
      if (t === '.') return { granos: 0, dueno: 0 };
      const dueno = t[0] === 'a' ? 1 : t[0] === 'b' ? 2 : 0;
      return { granos: Number(t.slice(1)), dueno };
    }),
  );
  return { ...iniciarDuelo({ ...DUELO_BASE, lado: filas.length }), casillas, jugadas: [1, 1], ...cambios };
}

describe('jugarDuelo', () => {
  it('pone un grano en una casilla vacía y la hace del jugador, y pasa el turno', () => {
    const r = jugarDuelo(iniciarDuelo(DUELO_BASE), { x: 2, y: 2 });
    expect(r?.estado.casillas[2]?.[2]).toEqual({ granos: 1, dueno: 1 });
    expect(r?.estado.turno).toBe(2);
    expect(r?.oleadas).toHaveLength(0);
  });

  it('no deja jugar en una casilla del rival ni en una neutral con arena', () => {
    const e = tablero(['b1 n2 .', '. a1 .', '. . .']);
    expect(jugadaValida(e, { x: 0, y: 0 })).toBe(false);
    expect(jugadaValida(e, { x: 1, y: 0 })).toBe(false);
    expect(jugadaValida(e, { x: 1, y: 1 })).toBe(true);
    expect(jugarDuelo(e, { x: 0, y: 0 })).toBeNull();
  });

  it('un derrumbe reparte arena a las vecinas y conquista las del rival', () => {
    const e = tablero(['. b1 .', 'b2 a3 .', '. . .']);
    const r = jugarDuelo(e, { x: 1, y: 1 });
    expect(r?.oleadas).toHaveLength(1);
    expect(r?.estado.casillas[1]?.[1]).toEqual({ granos: 0, dueno: 0 });
    expect(r?.estado.casillas[0]?.[1]).toEqual({ granos: 2, dueno: 1 });
    expect(r?.estado.casillas[1]?.[0]).toEqual({ granos: 3, dueno: 1 });
    expect(r?.conquistadas).toBe(2);
    // El rival se quedó sin casillas: gana el jugador.
    expect(r?.estado.fase).toBe('terminada');
    expect(r?.estado.ganador).toBe(1);
  });

  it('las cadenas siguen por oleadas y cargan la bomba', () => {
    const e = tablero(['. . . .', 'a3 a3 a3 .', '. . . b1', '. . . .']);
    const r = jugarDuelo(e, { x: 0, y: 1 });
    expect(r?.oleadas.length).toBeGreaterThanOrEqual(3);
    expect(r?.estado.carga[0]).toBe(Math.min(DUELO_BASE.cargaBomba, (r?.oleadas.length ?? 0) - 1));
    expect(r?.estado.carga[0]).toBeGreaterThan(0);
  });

  it('la bomba pone arena en la casilla y sus vecinas aunque sean del rival, y gasta la carga', () => {
    const e = tablero(['. b1 .', 'b1 b1 b1', '. b1 .'], { carga: [3, 0] });
    const r = jugarDuelo(e, { x: 1, y: 1, bomba: true });
    expect(r?.estado.casillas[1]?.[1]).toEqual({ granos: 2, dueno: 1 });
    expect(r?.estado.casillas[0]?.[1]?.dueno).toBe(1);
    expect(r?.estado.carga[0]).toBe(0);
    expect(r?.estado.ganador).toBe(1);
    expect(jugadaValida({ ...e, carga: [2, 0] }, { x: 1, y: 1, bomba: true })).toBe(false);
  });

  it('al acabar los turnos gana quien tiene más arena; con la misma, quien tiene más casillas', () => {
    const e = tablero(['a2 . .', '. . .', '. . b1'], { jugadas: [DUELO_BASE.turnos, DUELO_BASE.turnos - 1], turno: 2 });
    const r = jugarDuelo(e, { x: 2, y: 2 });
    expect(r?.estado.fase).toBe('terminada');
    expect(r?.estado.ganador).toBe(0);
    const r2 = jugarDuelo(e, { x: 1, y: 1 });
    expect(r2?.estado.ganador).toBe(2);
  });

  it('nunca crea arena: tras una jugada hay como mucho la de antes más la puesta', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000 }), fc.integer({ min: 1, max: 40 }), (semilla, n) => {
        const azar = azarDuelo(semilla);
        let e = iniciarDuelo(DUELO_BASE);
        for (let i = 0; i < n && e.fase === 'jugando'; i++) {
          const validas = jugadasValidas(e);
          const j = validas[azar(validas.length)];
          if (j === undefined) return;
          const total = (s: EstadoDuelo): number => s.casillas.flat().reduce((t, c) => t + c.granos, 0);
          const r = jugarDuelo(e, j);
          if (r === null) return;
          expect(total(r.estado)).toBeLessThanOrEqual(total(e) + 1);
          r.estado.casillas.flat().forEach((c) => {
            expect(c.granos).toBeLessThan(DUELO_BASE.umbral);
            expect(c.granos === 0).toBe(c.dueno === 0);
          });
          e = r.estado;
        }
      }),
      { numRuns: 60 },
    );
  });
});

describe('mejorJugada', () => {
  it('ve la conquista que gana el duelo', () => {
    const e = tablero(['. b1 .', 'b2 a3 .', '. . a1']);
    expect(mejorJugada(e, 1)).toEqual({ x: 1, y: 1 });
  });

  it('es determinista con la misma semilla y siempre da una jugada válida', () => {
    for (const rival of RIVALES_DUELO) {
      const e = iniciarDuelo(rival.config);
      const a = mejorJugada(e, rival.profundidad, azarDuelo(7), rival.ruido);
      const b = mejorJugada(e, rival.profundidad, azarDuelo(7), rival.ruido);
      expect(a).toEqual(b);
      expect(a !== null && jugadaValida(e, a)).toBe(true);
    }
  });
});

describe('RIVALES_DUELO', () => {
  it('cada rival cabe en su tablero y los barriles empiezan sin dueño', () => {
    for (const r of RIVALES_DUELO) {
      const e = iniciarDuelo(r.config);
      for (const b of r.config.barriles) expect(e.casillas[b.y]?.[b.x]).toEqual({ granos: b.granos, dueno: 0 });
      expect(recuento(e.casillas).casillas).toEqual([0, 0]);
    }
  });
});
