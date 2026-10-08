import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Estado, Evento } from '@pila/core';
import { construirCascada, escalaPopup, muestrear, valorGranoFuera } from '../src/cascada.ts';
import type { Cascada, PasoOleada } from '../src/cascada.ts';
import { TEMA } from '../src/tema.ts';
import { formatearPuntos } from '../src/textos.ts';
import { jugar } from './bot.ts';
import type { Tirada } from './bot.ts';

type Celdas = Estado['celdas'];
const UMBRAL = 4;

function cascadaDe(t: Tirada): Cascada {
  const { lado, umbral, multiplicadorPorOleada } = t.antes.config;
  const r = construirCascada(t.antes.celdas, t.eventos, lado, umbral, multiplicadorPorOleada);
  if (!r.ok) throw new Error(`cascada inválida: ${r.error.motivo}`);
  return r.valor;
}

const oleadas = (c: Cascada): PasoOleada[] => c.pasos.filter((p): p is PasoOleada => p.tipo === 'oleada');

const puntosResueltos = (eventos: readonly Evento[]): number => {
  const e = eventos.find((x) => x.tipo === 'TiradaResuelta');
  return e?.tipo === 'TiradaResuelta' ? e.puntosGanados : Number.NaN;
};

/**
 * Rejilla de lado 3 con 4 granos en el centro de cada borde: en la oleada 1 sale un grano por cada lado, y el centro
 * recibe 4 y cae en la oleada 2, sin granos fuera. Sirve para comprobar las cuatro direcciones a la vez.
 */
const cruz: Celdas = [
  [0, 4, 0],
  [4, 0, 4],
  [0, 4, 0],
];
const eventosCruz = (): Evento[] => [
  { tipo: 'TiradaConfirmada', numero: 1 },
  { tipo: 'OleadaIniciada', k: 1, celdas: [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }] },
  { tipo: 'Derrumbe', k: 1, x: 1, y: 0 },
  { tipo: 'GranoFuera', k: 1, x: 1, y: 0, direccion: 'arriba', puntos: 100 },
  { tipo: 'Derrumbe', k: 1, x: 0, y: 1 },
  { tipo: 'GranoFuera', k: 1, x: 0, y: 1, direccion: 'izquierda', puntos: 100 },
  { tipo: 'Derrumbe', k: 1, x: 2, y: 1 },
  { tipo: 'GranoFuera', k: 1, x: 2, y: 1, direccion: 'derecha', puntos: 100 },
  { tipo: 'Derrumbe', k: 1, x: 1, y: 2 },
  { tipo: 'GranoFuera', k: 1, x: 1, y: 2, direccion: 'abajo', puntos: 100 },
  { tipo: 'OleadaTerminada', k: 1, derrumbes: 4, granosFuera: 4, puntosGanados: 400 },
  { tipo: 'OleadaIniciada', k: 2, celdas: [{ x: 1, y: 1 }] },
  { tipo: 'Derrumbe', k: 2, x: 1, y: 1 },
  { tipo: 'OleadaTerminada', k: 2, derrumbes: 1, granosFuera: 0, puntosGanados: 0 },
  { tipo: 'TiradaResuelta', oleadas: 2, granosFuera: 4, puntosGanados: 400, puntosTotales: 400 },
];

function cascadaCruz(m = 50): Cascada {
  const r = construirCascada(cruz, eventosCruz(), 3, UMBRAL, m);
  if (!r.ok) throw new Error(r.error.motivo);
  return r.valor;
}

/** Partidas del bot con lados 3, 4 y 5 y multiplicadores de 0 a 100. */
const arbPartida = fc.record({
  lado: fc.constantFrom(3, 4, 5),
  semilla: fc.nat({ max: 0xffffffff }),
  semillaBot: fc.nat({ max: 0xffffffff }),
  multiplicador: fc.integer({ min: 0, max: 100 }),
});

describe('validación de los puntos', () => {
  it('la cascada de la cruz es válida y termina como dice la geometría', () => {
    expect(cascadaCruz().celdasFinales).toEqual([
      [2, 1, 2],
      [1, 0, 1],
      [2, 1, 2],
    ]);
  });

  it('propiedad: con partidas reales y multiplicadores de 0 a 100, la cascada siempre es válida', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot, multiplicador }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const r = construirCascada(t.antes.celdas, t.eventos, lado, UMBRAL, multiplicador);
          expect(r.ok).toBe(true);
          if (r.ok) expect(r.valor.puntosGanados).toBe(puntosResueltos(t.eventos));
        }
      }),
      { numRuns: 50 },
    );
  });

  it('un GranoFuera cuyos puntos no cuadran con la fórmula da CascadaInvalida', () => {
    const malos = eventosCruz().map((e) => (e.tipo === 'GranoFuera' && e.direccion === 'derecha' ? { ...e, puntos: 150 } : e));
    const r = construirCascada(cruz, malos, 3, UMBRAL, 50);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe('CascadaInvalida');
  });

  it('con el multiplicador equivocado, los granos de una oleada k ≥ 2 de una partida real no cuadran', () => {
    for (const semilla of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      for (const t of jugar(5, semilla, semilla, 10)) {
        const fueraTarde = t.eventos.some((e) => e.tipo === 'GranoFuera' && e.k >= 2);
        if (!fueraTarde) continue;
        const r = construirCascada(t.antes.celdas, t.eventos, 5, UMBRAL, t.antes.config.multiplicadorPorOleada + 1);
        expect(r.ok).toBe(false);
        return;
      }
    }
    throw new Error('ninguna partida tuvo granos fuera en una oleada k ≥ 2');
  });

  it('los totales de OleadaTerminada y TiradaResuelta deben cuadrar con los GranoFuera', () => {
    const oleada = eventosCruz().map((e) => (e.tipo === 'OleadaTerminada' && e.k === 1 ? { ...e, puntosGanados: 300 } : e));
    expect(construirCascada(cruz, oleada, 3, UMBRAL, 50).ok).toBe(false);
    const tirada = eventosCruz().map((e) => (e.tipo === 'TiradaResuelta' ? { ...e, puntosGanados: 500 } : e));
    expect(construirCascada(cruz, tirada, 3, UMBRAL, 50).ok).toBe(false);
    const oleadasMal = eventosCruz().map((e) => (e.tipo === 'TiradaResuelta' ? { ...e, oleadas: 3 } : e));
    expect(construirCascada(cruz, oleadasMal, 3, UMBRAL, 50).ok).toBe(false);
  });

  it.each([-1, 1.5, Number.NaN])('un multiplicador %d da CascadaInvalida', (m) => {
    expect(construirCascada(cruz, eventosCruz(), 3, UMBRAL, m).ok).toBe(false);
  });

  it('valorGranoFuera sigue la fórmula 100 + m × (k − 1)', () => {
    expect([1, 2, 3, 4].map((k) => valorGranoFuera(k, 50))).toEqual([100, 150, 200, 250]);
    expect([1, 5].map((k) => valorGranoFuera(k, 0))).toEqual([100, 100]);
  });
});

describe('puntos grano a grano', () => {
  it('propiedad: cada grano que sale vale la fórmula de su oleada, son los GranoFuera del núcleo y suman su total', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot, multiplicador }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const c = cascadaDe(t);
          for (const p of oleadas(c)) {
            for (const s of p.salidas) expect(s.puntos).toBe(valorGranoFuera(p.k, multiplicador));
            const nucleo = t.eventos.flatMap((e) => (e.tipo === 'GranoFuera' && e.k === p.k ? [`${e.x},${e.y},${e.direccion},${e.puntos}`] : []));
            expect(p.salidas.map((s) => `${s.x},${s.y},${s.direccion},${s.puntos}`).sort()).toEqual(nucleo.sort());
          }
          const total = oleadas(c).reduce((a, p) => a + p.salidas.reduce((b, s) => b + s.puntos, 0), 0);
          expect(total).toBe(puntosResueltos(t.eventos));
          expect(muestrear(c, c.duracionTotal).puntosTirada).toBe(puntosResueltos(t.eventos));
        }
      }),
      { numRuns: 50 },
    );
  });

  it('propiedad: los puntos de la tirada suben exactamente al llegar cada grano que sale, nunca bajan', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot, multiplicador }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const c = cascadaDe(t);
          const salidas = oleadas(c).flatMap((p) => p.salidas);
          const llegadas = [...new Set(salidas.map((s) => s.llegada))].sort((a, b) => a - b);
          let anterior = 0;
          for (const ti of llegadas) {
            const esperado = salidas.filter((s) => s.llegada <= ti).reduce((a, s) => a + s.puntos, 0);
            expect(muestrear(c, ti - 1e-3).puntosTirada).toBe(anterior);
            expect(muestrear(c, ti).puntosTirada).toBe(esperado);
            expect(esperado).toBeGreaterThan(anterior);
            anterior = esperado;
          }
          expect(anterior).toBe(c.puntosGanados);
        }
      }),
      { numRuns: 40 },
    );
  });

  it('en la cruz, los puntos suben de 1 en 1 con cada grano: 100, 200, 300 y 400 centésimas', () => {
    const c = cascadaCruz();
    const [p] = oleadas(c);
    if (p === undefined) throw new Error('sin oleada');
    expect(muestrear(c, p.finAnticipacion).puntosTirada).toBe(0);
    expect(p.salidas.map((s) => muestrear(c, s.llegada).puntosTirada)).toEqual([100, 200, 300, 400]);
    expect(muestrear(c, c.duracionTotal).puntosTirada).toBe(400);
  });
});

describe('puntos flotantes', () => {
  it('propiedad: uno por grano que salió y sigue vivo, con el texto de sus puntos', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot, multiplicador }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const c = cascadaDe(t);
          const salidas = oleadas(c).flatMap((p) => p.salidas);
          for (const s of salidas) {
            for (const ti of [s.llegada, s.llegada + s.vida / 2]) {
              if (ti >= c.duracionTotal) continue;
              const vivas = salidas.filter((o) => o.llegada <= ti && ti < o.llegada + o.vida);
              const cuadro = muestrear(c, ti);
              expect(cuadro.popups).toHaveLength(vivas.length);
              expect(cuadro.popups.map((x) => x.texto).sort()).toEqual(vivas.map((o) => `+${formatearPuntos(o.puntos)}`).sort());
            }
          }
          if (salidas.length === 0) {
            for (const f of [0.1, 0.5, 0.9]) expect(muestrear(c, f * c.duracionTotal).popups).toEqual([]);
          }
        }
      }),
      { numRuns: 40 },
    );
  });

  it('con multiplicador 50, los textos de las oleadas 1, 2 y 3 son «+1», «+1,5» y «+2»', () => {
    expect([1, 2, 3].map((k) => `+${formatearPuntos(valorGranoFuera(k, 50))}`)).toEqual(['+1', '+1,5', '+2']);
  });

  it('la escala es 1 + 0,15 × (k − 1), con tope 2', () => {
    expect([1, 2, 3, 4, 7, 8, 20].map((k) => escalaPopup(k))).toEqual([1, 1.15, 1.3, 1.45, 1.9, 2, 2].map((v) => expect.closeTo(v, 10)));
    const c = cascadaCruz();
    const [s] = oleadas(c)[0]?.salidas ?? [];
    if (s === undefined) throw new Error('sin salidas');
    for (const p of muestrear(c, s.llegada).popups) expect(p.escala).toBe(1);
  });

  it('el progreso va de 0 a 1 a lo largo de su vida y la opacidad solo baja en el último 40 %', () => {
    const c = cascadaCruz();
    const s = oleadas(c)[0]?.salidas.at(-1);
    if (s === undefined) throw new Error('sin salidas');
    let anterior = 1;
    for (const u of [0, 0.1, 0.3, 0.5, 0.6, 0.65, 0.8, 0.95, 0.999]) {
      // El último grano en salir es el de menor progreso entre los puntos vivos.
      const p = muestrear(c, s.llegada + u * s.vida).popups.reduce((a, b) => (b.progreso < a.progreso ? b : a));
      expect(p?.progreso).toBeCloseTo(u, 9);
      if (u <= 0.6) expect(p?.opacidad).toBe(1);
      else {
        expect(p?.opacidad).toBeLessThan(1);
        expect(p?.opacidad).toBeGreaterThan(0);
        expect(p?.opacidad).toBeLessThanOrEqual(anterior);
      }
      anterior = p?.opacidad ?? 0;
    }
  });

  it('cada punto aparece junto al borde por el que sale su grano, y sube con el tiempo', () => {
    const c = cascadaCruz();
    const p = oleadas(c)[0];
    if (p === undefined) throw new Error('sin oleada');
    const { separacion, ascenso } = TEMA.animacion.popups;
    const d = 0.5 + separacion;
    // Orden de la animación (de dentro hacia afuera; aquí, empate y orden de lectura): arriba desde (1, 0),
    // izquierda desde (0, 1), derecha desde (2, 1) y abajo desde (1, 2).
    const esperadas = [
      { x: 1, y: -d },
      { x: -d, y: 1 },
      { x: 2 + d, y: 1 },
      { x: 1, y: 2 + d },
    ];
    expect(p.salidas.map((s) => s.direccion)).toEqual(['arriba', 'izquierda', 'derecha', 'abajo']);
    for (const [i, e] of esperadas.entries()) {
      const s = p.salidas[i]!;
      const nacido = muestrear(c, s.llegada).popups.at(-1);
      expect(nacido?.x).toBeCloseTo(e.x, 9);
      expect(nacido?.y).toBeCloseTo(e.y, 9);
      const aMitad = muestrear(c, s.llegada + s.vida / 2).popups.find((x) => Math.abs(x.x - e.x) < 1e-9 && x.progreso > 0.49 && x.progreso < 0.51);
      expect(aMitad?.y).toBeCloseTo(e.y - ascenso / 2, 9);
    }
  });
});

describe('etiqueta de cadena', () => {
  it('en la cruz: «×1» durante la oleada 1, «×1,5» durante la 2, y null al final', () => {
    const c = cascadaCruz();
    const etiquetas = oleadas(c).map((p) => [0, 0.5, 0.99].map((f) => muestrear(c, p.inicio + f * p.duracion).etiqueta));
    expect(etiquetas).toEqual([
      Array(3).fill({ oleada: 1, multiplicador: '×1' }),
      Array(3).fill({ oleada: 2, multiplicador: '×1,5' }),
    ]);
    expect(muestrear(c, c.duracionTotal).etiqueta).toBeNull();
  });

  it('con multiplicador 50, la oleada 3 de una partida real lleva «×2»', () => {
    for (const semilla of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      for (const t of jugar(5, semilla, semilla, 10)) {
        const p = oleadas(cascadaDe(t)).find((o) => o.k === 3);
        if (p === undefined) continue;
        expect(muestrear(cascadaDe(t), p.inicio + 1).etiqueta).toEqual({ oleada: 3, multiplicador: '×2' });
        return;
      }
    }
    throw new Error('ninguna partida llegó a la oleada 3');
  });

  it('propiedad: la etiqueta es la de la oleada en curso y null en la adición', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot, multiplicador }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const c = cascadaDe(t);
          for (const p of c.pasos) {
            for (const f of [0, 0.25, 0.5, 0.75, 0.999]) {
              const m = muestrear(c, p.inicio + f * p.duracion);
              if (p.tipo === 'adicion') expect(m.etiqueta).toBeNull();
              else expect(m.etiqueta).toEqual({ oleada: p.k, multiplicador: `×${formatearPuntos(100 + multiplicador * (p.k - 1))}` });
            }
          }
        }
      }),
      { numRuns: 40 },
    );
  });
});
