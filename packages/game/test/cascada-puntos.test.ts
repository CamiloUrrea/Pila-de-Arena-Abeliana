import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Estado, Evento } from '@pila/core';
import { aplicarCurva, construirCascada, escalaPopup, muestrear, valorGranoFuera } from '../src/cascada.ts';
import { CASCADA } from '../src/parametros.ts';
import type { Cascada, PasoOleada } from '../src/cascada.ts';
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

describe('puntos que viajan al medidor', () => {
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
        }
      }),
      { numRuns: 50 },
    );
  });

  it('propiedad (lados 3 a 6): un grupo por derrumbe con granos fuera, con su suma; los grupos suman exactamente el total del núcleo', () => {
    fc.assert(
      fc.property(arbPartida, fc.constantFrom(3, 4, 5, 6), ({ semilla, semillaBot, multiplicador }, lado) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const c = cascadaDe(t);
          for (const p of oleadas(c)) {
            const conFuera = p.derrumbes.filter((d) => d.vuelos.some((v) => v.fuera));
            expect(p.grupos.map((g) => `${g.x},${g.y}`)).toEqual(conFuera.map((d) => `${d.celda.x},${d.celda.y}`));
            for (const g of p.grupos) {
              const suyos = p.salidas.filter((s) => s.x === g.x && s.y === g.y);
              expect(g.granos).toBe(suyos.length);
              expect(g.puntos).toBe(suyos.reduce((a, s) => a + s.puntos, 0));
              expect(g.puntos).toBe(g.granos * valorGranoFuera(p.k, multiplicador));
            }
          }
          const total = oleadas(c).reduce((a, p) => a + p.grupos.reduce((b, g) => b + g.puntos, 0), 0);
          expect(total).toBe(puntosResueltos(t.eventos));
          expect(muestrear(c, c.duracionTotal).puntosTirada).toBe(puntosResueltos(t.eventos));
        }
      }),
      { numRuns: 50 },
    );
  });

  it('propiedad: cada punto nace cuando sus granos terminan de salir, espera, viaja y nunca llega antes de salir', () => {
    const { esperaMs, viajeMs } = CASCADA.puntosViajeros;
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6)) {
          for (const p of oleadas(cascadaDe(t))) {
            for (const g of p.grupos) {
              const d = p.derrumbes.find((x) => x.celda.x === g.x && x.celda.y === g.y);
              const finVuelo = d?.vuelos[0]?.llegada ?? Number.NaN;
              expect(g.salida).toBe(finVuelo);
              expect(g.inicioViaje).toBeCloseTo(g.salida + esperaMs * p.factor, 9);
              expect(g.llegada).toBeCloseTo(g.inicioViaje + viajeMs * p.factor, 9);
              expect(g.llegada).toBeGreaterThan(g.salida);
            }
          }
        }
      }),
      { numRuns: 40 },
    );
  });

  it('propiedad: la puntuación sube exactamente cuando llega cada punto, nunca antes, y nunca baja', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot, multiplicador }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const c = cascadaDe(t);
          const grupos = oleadas(c).flatMap((p) => p.grupos);
          const llegadas = [...new Set(grupos.map((g) => g.llegada))].sort((a, b) => a - b);
          let anterior = 0;
          for (const ti of llegadas) {
            const esperado = grupos.filter((g) => g.llegada <= ti).reduce((a, g) => a + g.puntos, 0);
            expect(muestrear(c, ti - 1e-3).puntosTirada).toBe(anterior);
            expect(muestrear(c, ti).puntosTirada).toBe(esperado);
            expect(esperado).toBeGreaterThan(anterior);
            anterior = esperado;
          }
          // Cuando sale un grano todavía no suma: solo al llegar su punto.
          for (const g of grupos) expect(muestrear(c, g.salida).puntosTirada).toBeLessThan(grupos.filter((h) => h.llegada <= g.salida).reduce((a, h) => a + h.puntos, 0) + g.puntos);
          expect(anterior).toBe(c.puntosGanados);
        }
      }),
      { numRuns: 40 },
    );
  });

  it('en la cruz: cuatro puntos de «+1», uno por derrumbe del borde, que suman 100, 200, 300 y 400 al llegar', () => {
    const c = cascadaCruz();
    const [p] = oleadas(c);
    if (p === undefined) throw new Error('sin oleada');
    expect(p.grupos.map((g) => [g.x, g.y, g.puntos, g.granos])).toEqual([
      [1, 0, 100, 1],
      [0, 1, 100, 1],
      [2, 1, 100, 1],
      [1, 2, 100, 1],
    ]);
    expect(muestrear(c, p.finAnticipacion).puntosTirada).toBe(0);
    expect(p.grupos.map((g) => muestrear(c, g.llegada).puntosTirada)).toEqual([100, 200, 300, 400]);
    // Al salir el grano todavía no ha sumado.
    expect(muestrear(c, p.grupos[0]?.salida ?? 0).puntosTirada).toBe(0);
  });

  it('una esquina agrupa sus dos granos en un solo punto «+2»', () => {
    const esquina: Celdas = [
      [4, 0],
      [0, 0],
    ];
    const eventos: Evento[] = [
      { tipo: 'OleadaIniciada', k: 1, celdas: [{ x: 0, y: 0 }] },
      { tipo: 'Derrumbe', k: 1, x: 0, y: 0 },
      { tipo: 'GranoFuera', k: 1, x: 0, y: 0, direccion: 'arriba', puntos: 100 },
      { tipo: 'GranoFuera', k: 1, x: 0, y: 0, direccion: 'izquierda', puntos: 100 },
      { tipo: 'OleadaTerminada', k: 1, derrumbes: 1, granosFuera: 2, puntosGanados: 200 },
    ];
    const r = construirCascada(esquina, eventos, 2, UMBRAL, 50);
    if (!r.ok) throw new Error(r.error.motivo);
    const [g] = oleadas(r.valor)[0]?.grupos ?? [];
    expect(g).toMatchObject({ x: 0, y: 0, puntos: 200, granos: 2 });
    const cuadro = muestrear(r.valor, g?.salida ?? 0);
    expect(cuadro.popups).toEqual([{ x: 0, y: 0, texto: '+2', progreso: 0, avance: 0, escala: 1 }]);
  });

  it('propiedad: un punto por grupo vivo (nacido y sin llegar), con el texto de su suma', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot, multiplicador }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6, { multiplicadorPorOleada: multiplicador })) {
          const c = cascadaDe(t);
          const grupos = oleadas(c).flatMap((p) => p.grupos);
          for (const g of grupos) {
            for (const ti of [g.salida, (g.salida + g.llegada) / 2]) {
              const vivos = grupos.filter((o) => o.salida <= ti && ti < o.llegada);
              const cuadro = muestrear(c, ti);
              expect(cuadro.popups).toHaveLength(vivos.length);
              expect(cuadro.popups.map((x) => x.texto).sort()).toEqual(vivos.map((o) => `+${formatearPuntos(o.puntos)}`).sort());
            }
          }
          if (grupos.length === 0) for (const f of [0.1, 0.5, 0.9]) expect(muestrear(c, f * c.duracionTotal).popups).toEqual([]);
          expect(muestrear(c, c.duracionTotal).popups).toEqual([]);
        }
      }),
      { numRuns: 40 },
    );
  });

  it('el punto espera quieto en su celda y luego avanza de 0 a 1 con la curva de los puntos viajeros', () => {
    const c = cascadaCruz();
    const g = oleadas(c)[0]?.grupos.at(-1);
    if (g === undefined) throw new Error('sin grupos');
    const en = (ti: number) => muestrear(c, ti).popups.find((p) => p.x === g.x && p.y === g.y);
    expect(en((g.salida + g.inicioViaje) / 2)).toMatchObject({ progreso: 0, avance: 0 });
    let anterior = -1;
    for (const u of [0, 0.1, 0.3, 0.5, 0.7, 0.9, 0.999]) {
      const p = en(g.inicioViaje + u * (g.llegada - g.inicioViaje));
      expect(p?.progreso).toBeCloseTo(u, 9);
      expect(p?.avance).toBeCloseTo(aplicarCurva(CASCADA.puntosViajeros.curva, u), 9);
      expect(p?.avance ?? -1).toBeGreaterThanOrEqual(anterior);
      anterior = p?.avance ?? -1;
    }
    expect(en(g.llegada)).toBeUndefined();
  });

  it('con multiplicador 50, los textos de las oleadas 1, 2 y 3 son «+1», «+1,5» y «+2» por grano', () => {
    expect([1, 2, 3].map((k) => `+${formatearPuntos(valorGranoFuera(k, 50))}`)).toEqual(['+1', '+1,5', '+2']);
  });

  it('la escala es 1 + 0,15 × (k − 1), con tope 2', () => {
    expect([1, 2, 3, 4, 7, 8, 20].map((k) => escalaPopup(k))).toEqual([1, 1.15, 1.3, 1.45, 1.9, 2, 2].map((v) => expect.closeTo(v, 10)));
    const c = cascadaCruz();
    const [g] = oleadas(c)[0]?.grupos ?? [];
    for (const p of muestrear(c, g?.salida ?? 0).popups) expect(p.escala).toBe(1);
  });
});

describe('etiqueta de cadena', () => {
  it('en la cruz: «×1» durante la oleada 1, «×1,5» durante la 2, y null al final', () => {
    const c = cascadaCruz();
    const etiquetas = oleadas(c).map((p) => [0, 0.5, 0.99].map((f) => muestrear(c, p.inicio + f * p.duracion).etiqueta));
    expect(etiquetas).toEqual([
      [0, 0.5, 0.99].map((f) => ({ oleada: 1, multiplicador: '×1', progreso: expect.closeTo(f, 6) })),
      [0, 0.5, 0.99].map((f) => ({ oleada: 2, multiplicador: '×1,5', progreso: expect.closeTo(f, 6) })),
    ]);
    expect(muestrear(c, c.duracionTotal).etiqueta).toBeNull();
  });

  it('con multiplicador 50, la oleada 3 de una partida real lleva «×2»', () => {
    for (const semilla of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      for (const t of jugar(5, semilla, semilla, 10)) {
        const p = oleadas(cascadaDe(t)).find((o) => o.k === 3);
        if (p === undefined) continue;
        expect(muestrear(cascadaDe(t), p.inicio + 1).etiqueta).toMatchObject({ oleada: 3, multiplicador: '×2' });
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
              else {
                expect(m.etiqueta).toMatchObject({ oleada: p.k, multiplicador: `×${formatearPuntos(100 + multiplicador * (p.k - 1))}` });
                expect(m.etiqueta?.progreso).toBeCloseTo(f, 6);
              }
            }
          }
        }
      }),
      { numRuns: 40 },
    );
  });
});
