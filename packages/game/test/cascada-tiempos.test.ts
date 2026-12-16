import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Estado, Evento } from '@pila/core';
import {
  MODO_NORMAL,
  construirCascada,
  cotaPuntosVivos,
  duracionOleada,
  factorAceleracion,
  intervaloOleada,
  modoGuiado,
  modoRepeticion,
  muestrear,
  ordenDerrumbe,
  amplitudTemblor,
} from '../src/cascada.ts';
import type { Cascada, Coordenada, PasoOleada } from '../src/cascada.ts';
import { CASCADA, LADO_MAXIMO, leerParametros, temblorActivo } from '../src/parametros.ts';
import { avanzar, crearReproductor, cuadroActual, ritmoEfectivo } from '../src/reproductor.ts';
import { RITMOS } from '../src/ritmo.ts';
import { TEMA } from '../src/tema.ts';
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
const rejilla = (lado: number, v = 4): Celdas => Array.from({ length: lado }, () => Array.from({ length: lado }, () => v));
const todas = (lado: number): Coordenada[] => Array.from({ length: lado * lado }, (_, i) => ({ x: i % lado, y: Math.floor(i / lado) }));
const texto = (cs: readonly Coordenada[]): string[] => cs.map((c) => `${c.x},${c.y}`);

/**
 * Eventos de las oleadas de una rejilla, escritos aparte del núcleo con el calendario paralelo de la especificación:
 * por oleada, `OleadaIniciada`, cada `Derrumbe` por filas con sus `GranoFuera` (arriba, derecha, abajo, izquierda) y
 * `OleadaTerminada`. Sirve para rejillas que una partida no da, como la de 9 × 9 llena.
 */
function eventosDeOleadas(inicial: Celdas, multiplicador: number): Evento[] {
  const lado = inicial.length;
  const direcciones = [
    ['arriba', 0, -1],
    ['derecha', 1, 0],
    ['abajo', 0, 1],
    ['izquierda', -1, 0],
  ] as const;
  const eventos: Evento[] = [];
  let celdas = inicial.map((f) => [...f]);
  for (let k = 1; ; k++) {
    const caen = todas(lado).filter((c) => (celdas[c.y]?.[c.x] ?? 0) >= UMBRAL);
    if (caen.length === 0) return eventos;
    eventos.push({ tipo: 'OleadaIniciada', k, celdas: caen });
    const nuevas = celdas.map((f) => [...f]);
    let fuera = 0;
    for (const c of caen) {
      eventos.push({ tipo: 'Derrumbe', k, x: c.x, y: c.y });
      nuevas[c.y]![c.x]! -= 4;
      for (const [direccion, dx, dy] of direcciones) {
        const x = c.x + dx;
        const y = c.y + dy;
        if (x >= 0 && x < lado && y >= 0 && y < lado) nuevas[y]![x]! += 1;
        else {
          fuera++;
          eventos.push({ tipo: 'GranoFuera', k, x: c.x, y: c.y, direccion, puntos: 100 + multiplicador * (k - 1) });
        }
      }
    }
    eventos.push({ tipo: 'OleadaTerminada', k, derrumbes: caen.length, granosFuera: fuera, puntosGanados: fuera * (100 + multiplicador * (k - 1)) });
    celdas = nuevas;
  }
}

const arbPartida = fc.record({
  lado: fc.constantFrom(3, 4, 5),
  semilla: fc.nat({ max: 0xffffffff }),
  semillaBot: fc.nat({ max: 0xffffffff }),
});

describe('ordenDerrumbe: de dentro hacia afuera', () => {
  it('lado impar (3): el centro primero, luego los bordes del medio y al final las esquinas, por filas en empate', () => {
    expect(texto(ordenDerrumbe(todas(3), rejilla(3)))).toEqual(['1,1', '1,0', '0,1', '2,1', '1,2', '0,0', '2,0', '0,2', '2,2']);
  });

  it('lado par (4): el centro cae entre las cuatro celdas centrales, que van primero', () => {
    expect(texto(ordenDerrumbe(todas(4), rejilla(4)).slice(0, 4))).toEqual(['1,1', '2,1', '1,2', '2,2']);
    // Después, las ocho a distancia √(0,5² + 1,5²) y al final las cuatro esquinas.
    const orden = texto(ordenDerrumbe(todas(4), rejilla(4)));
    expect(orden.slice(4, 12)).toEqual(['1,0', '2,0', '0,1', '3,1', '0,2', '3,2', '1,3', '2,3']);
    expect(orden.slice(12)).toEqual(['0,0', '3,0', '0,3', '3,3']);
  });

  it('lado impar (5): las distancias crecen y las esquinas son las últimas', () => {
    const orden = ordenDerrumbe(todas(5), rejilla(5));
    expect(texto(orden).slice(0, 5)).toEqual(['2,2', '2,1', '1,2', '3,2', '2,3']);
    expect(texto(orden).slice(-4)).toEqual(['0,0', '4,0', '0,4', '4,4']);
  });

  it('en empate de distancia gana la que tiene más granos; si siguen empatadas, por fila y columna', () => {
    const celdas: Celdas = [
      [0, 4, 0],
      [5, 0, 7],
      [0, 5, 0],
    ];
    const bordes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }];
    expect(texto(ordenDerrumbe(bordes, celdas))).toEqual(['2,1', '0,1', '1,2', '1,0']);
    // La distancia manda sobre los granos: el centro con 4 va antes que un borde con 9.
    const conCentro: Celdas = [
      [0, 9, 0],
      [0, 4, 0],
      [0, 0, 0],
    ];
    expect(texto(ordenDerrumbe([{ x: 1, y: 0 }, { x: 1, y: 1 }], conCentro))).toEqual(['1,1', '1,0']);
  });

  it('propiedad: es una permutación, ordenada por (distancia, −granos, y, x), y no muta la entrada', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: LADO_MAXIMO }).chain((lado) =>
          fc.record({
            lado: fc.constant(lado),
            celdas: fc.array(fc.array(fc.integer({ min: 0, max: 9 }), { minLength: lado, maxLength: lado }), { minLength: lado, maxLength: lado }),
            elegidas: fc.shuffledSubarray(todas(lado)),
          }),
        ),
        ({ lado, celdas, elegidas }) => {
          const copia = structuredClone(elegidas);
          const orden = ordenDerrumbe(elegidas, celdas);
          expect(elegidas).toEqual(copia);
          expect([...texto(orden)].sort()).toEqual([...texto(elegidas)].sort());
          const clave = (c: Coordenada) => [(2 * c.x - lado + 1) ** 2 + (2 * c.y - lado + 1) ** 2, -(celdas[c.y]?.[c.x] ?? 0), c.y, c.x];
          for (let i = 1; i < orden.length; i++) {
            const a = clave(orden[i - 1]!);
            const b = clave(orden[i]!);
            const j = a.findIndex((v, n) => v !== b[n]);
            expect(j === -1 || (a[j] ?? 0) < (b[j] ?? 0)).toBe(true);
          }
        },
      ),
    );
  });

  it('las oleadas de las cascadas reales siguen este orden', () => {
    for (const t of jugar(5, 31, 7, 10)) {
      for (const p of oleadas(cascadaDe(t))) expect(p.celdas).toEqual(ordenDerrumbe(p.celdas, p.antes));
    }
  });
});

describe('parámetros de la cascada', () => {
  it('son coherentes: anticipación y vuelo positivos, mínimo por debajo del intervalo, impacto dentro de la oleada', () => {
    expect(CASCADA.anticipacionMs).toBeGreaterThan(0);
    expect(CASCADA.vueloGranoMs).toBeGreaterThan(0);
    expect(CASCADA.intervaloCeldasMinimoMs).toBeGreaterThan(0);
    expect(CASCADA.intervaloCeldasMinimoMs).toBeLessThanOrEqual(CASCADA.intervaloCeldasMs);
    expect(CASCADA.pulsoImpactoMs).toBeLessThanOrEqual(CASCADA.vueloGranoMs + CASCADA.pausaEntreOleadasMs);
    expect(CASCADA.pausaEntreOleadasMs).toBeGreaterThan(0);
    expect(CASCADA.factorAcelerar).toBe(4);
  });

  it('la oleada más grande posible (todas las celdas del lado máximo) cabe en el presupuesto sin bajar del mínimo', () => {
    const n = LADO_MAXIMO * LADO_MAXIMO;
    expect(duracionOleada(n)).toBeLessThanOrEqual(CASCADA.presupuestoOleadaMs);
    expect(intervaloOleada(n)).toBeGreaterThanOrEqual(CASCADA.intervaloCeldasMinimoMs);
  });

  it('los puntos viajeros: espera y viaje positivos; con los valores actuales, a la vez solo coinciden dos oleadas', () => {
    const { esperaMs, viajeMs } = CASCADA.puntosViajeros;
    expect(esperaMs).toBeGreaterThanOrEqual(0);
    expect(viajeMs).toBeGreaterThan(0);
    // 2 oleadas por las 32 celdas del perímetro de 9 × 9.
    expect(cotaPuntosVivos(LADO_MAXIMO)).toBe(2 * (4 * LADO_MAXIMO - 4));
    expect(cotaPuntosVivos(3)).toBe(16);
    expect(cotaPuntosVivos(1)).toBe(2);
  });
});

describe('presupuesto de cada oleada', () => {
  it('con pocas celdas el intervalo es el base; con muchas se comprime hasta caber, sin bajar del mínimo', () => {
    expect(intervaloOleada(1)).toBe(0);
    expect(intervaloOleada(2)).toBe(CASCADA.intervaloCeldasMs);
    for (let n = 1; n <= LADO_MAXIMO * LADO_MAXIMO; n++) {
      const i = intervaloOleada(n);
      expect(duracionOleada(n)).toBeLessThanOrEqual(CASCADA.presupuestoOleadaMs + 1e-9);
      if (n > 1) expect(i).toBeGreaterThanOrEqual(CASCADA.intervaloCeldasMinimoMs);
      if (n > 1) expect(i).toBeLessThanOrEqual(CASCADA.intervaloCeldasMs);
      // Solo se comprime cuando con el intervalo base no cabría.
      const sinComprimir = CASCADA.anticipacionMs + (n - 1) * CASCADA.intervaloCeldasMs + CASCADA.vueloGranoMs + CASCADA.pausaEntreOleadasMs;
      if (sinComprimir <= CASCADA.presupuestoOleadaMs && n > 1) expect(i).toBe(CASCADA.intervaloCeldasMs);
      if (sinComprimir > CASCADA.presupuestoOleadaMs) expect(i).toBeLessThan(CASCADA.intervaloCeldasMs);
    }
  });

  it('una rejilla de 9 × 9 llena se derrumba entera en su primera oleada, que cabe en su presupuesto', () => {
    const lado = LADO_MAXIMO;
    const r = construirCascada(rejilla(lado, 4), eventosDeOleadas(rejilla(lado, 4), 50), lado, UMBRAL, 50);
    if (!r.ok) throw new Error(r.error.motivo);
    const ps = oleadas(r.valor);
    expect(ps[0]?.derrumbes).toHaveLength(81);
    expect(ps.length).toBeGreaterThan(1);
    for (const p of ps) {
      expect(p.duracion).toBeLessThanOrEqual(p.presupuesto + 1e-9);
      if (p.derrumbes.length > 1) expect(p.intervalo).toBeGreaterThanOrEqual(CASCADA.intervaloCeldasMinimoMs * p.factor - 1e-9);
    }
  });
});

describe('línea de tiempo', () => {
  it('propiedad: tiempos crecientes, ningún grano llega antes de salir y ninguna oleada pasa de su presupuesto', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 8)) {
          const c = cascadaDe(t);
          let fin = 0;
          for (const p of c.pasos) {
            // Los pasos van uno detrás de otro, sin huecos ni solapes.
            expect(p.inicio).toBeCloseTo(fin, 9);
            expect(p.duracion).toBeGreaterThan(0);
            fin = p.inicio + p.duracion;
            if (p.tipo !== 'oleada') continue;
            expect(p.duracion).toBeLessThanOrEqual(p.presupuesto + 1e-9);
            expect(p.finAnticipacion).toBeGreaterThan(p.inicio);
            let anterior = p.inicio;
            for (const [j, d] of p.derrumbes.entries()) {
              // El primero cae al acabar la anticipación; los demás, uno tras otro, estrictamente después.
              if (j === 0) expect(d.inicio).toBe(p.finAnticipacion);
              else expect(d.inicio).toBeGreaterThan(anterior);
              anterior = d.inicio;
              for (const v of d.vuelos) {
                expect(v.salida).toBe(d.inicio);
                expect(v.llegada).toBeGreaterThan(v.salida);
                expect(v.llegada).toBeLessThanOrEqual(p.finVuelos);
              }
            }
            expect(p.finVuelos).toBeLessThan(p.inicio + p.duracion);
            for (const s of p.salidas) expect(s.llegada).toBeGreaterThan(p.finAnticipacion);
          }
          // La duración total cubre los pasos, los puntos flotantes y los temblores.
          expect(c.duracionTotal).toBeGreaterThanOrEqual(fin);
          // La cascada termina cuando llega el último punto (o tras su último paso o temblor, si es más tarde).
          const llegadas = oleadas(c).flatMap((p) => p.grupos.map((g) => g.llegada));
          const finTemblores = c.temblores.map((tb) => tb.inicio + tb.duracion);
          expect(c.duracionTotal).toBeCloseTo(Math.max(fin, ...llegadas, ...finTemblores), 9);

        }
      }),
      { numRuns: 60 },
    );
  });

  it('propiedad: cada oleada dura su duración base por max(0,4; 0,9^(k − 1)); la adición no se acelera', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6)) {
          for (const p of cascadaDe(t).pasos) {
            if (p.tipo === 'adicion') {
              expect(p.duracion).toBe(TEMA.animacion.duraciones.adicion);
              continue;
            }
            const factor = Math.max(0.4, 0.9 ** (p.k - 1));
            expect(p.factor).toBeCloseTo(factor, 12);
            expect(p.duracion).toBeCloseTo(duracionOleada(p.derrumbes.length) * factor, 9);
            expect(p.finAnticipacion - p.inicio).toBeCloseTo(CASCADA.anticipacionMs * factor, 9);
            expect(p.intervalo).toBeCloseTo(intervaloOleada(p.derrumbes.length) * factor, 9);
            for (const d of p.derrumbes) for (const v of d.vuelos) expect(v.llegada - v.salida).toBeCloseTo(CASCADA.vueloGranoMs * factor, 9);
            if (p.k === 1) expect(p.factor).toBe(1);
          }
        }
      }),
      { numRuns: 40 },
    );
  });

  it('el factor de aceleración es max(0,4; 0,9^(k − 1)) para k de 1 a 12, con suelo en el 40 %', () => {
    const esperados = [1, 0.9, 0.81, 0.729, 0.6561, 0.59049, 0.531441, 0.4782969, 0.43046721, 0.4, 0.4, 0.4];
    for (const [i, f] of esperados.entries()) expect(factorAceleracion(i + 1)).toBeCloseTo(f, 10);
    expect(factorAceleracion(100)).toBe(0.4);
    expect(TEMA.animacion.aceleracion).toEqual({ razon: 0.9, minimo: 0.4 });
  });
});

describe('acelerar con Espacio', () => {
  it('ritmoEfectivo multiplica el ritmo por 4 solo mientras se acelera', () => {
    for (const r of RITMOS) {
      expect(ritmoEfectivo(r, false)).toBe(r);
      expect(ritmoEfectivo(r, true)).toBe(4 * r);
    }
    expect(ritmoEfectivo(1, true, 3)).toBe(3);
  });

  it('propiedad: el ×4 escala el reloj sin cambiar el resultado: el mismo cuadro llega en un cuarto del tiempo', () => {
    const c = cascadaDe(jugar(5, 2026, 9, 10).find((t) => t.eventos.some((e) => e.tipo === 'OleadaIniciada'))!);
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 120 }), { maxLength: 30 }), fc.constantFrom(...RITMOS), (pasos, ritmo) => {
        let normal = crearReproductor(c);
        let rapido = crearReproductor(c);
        for (const dt of pasos) {
          normal = avanzar(normal, 4 * dt, ritmo);
          rapido = avanzar(rapido, dt, ritmoEfectivo(ritmo, true));
          expect(rapido.tMs).toBeCloseTo(normal.tMs, 6);
          expect(cuadroActual(rapido)).toEqual(muestrear(c, rapido.tMs));
        }
      }),
    );
    // Hasta el final, acelerando, se llega a la misma rejilla y los mismos puntos.
    let rep = crearReproductor(c);
    while (!rep.terminado) rep = avanzar(rep, 16, ritmoEfectivo(1, true));
    expect(cuadroActual(rep).celdas).toEqual(c.celdasFinales);
    expect(cuadroActual(rep).puntosTirada).toBe(c.puntosGanados);
  });
});

describe('temblor', () => {
  /** Cascada real con al menos una oleada grande y otra pequeña. */
  function cascadaConTemblor(): Cascada {
    for (let semilla = 1; semilla < 200; semilla++) {
      for (const t of jugar(5, semilla, semilla, 10)) {
        const c = cascadaDe(t);
        const tamanos = oleadas(c).map((p) => p.derrumbes.length);
        if (tamanos.some((n) => n >= CASCADA.temblor.umbralDerrumbes) && tamanos.some((n) => n < CASCADA.temblor.umbralDerrumbes)) return c;
      }
    }
    throw new Error('ninguna partida tuvo oleadas grandes y pequeñas');
  }

  it('cada oleada grande tiembla desde su primer derrumbe hasta después de su último grano, más fuerte cuanto mayor', () => {
    const c = cascadaConTemblor();
    const grandes = oleadas(c).filter((p) => p.derrumbes.length >= CASCADA.temblor.umbralDerrumbes);
    expect(c.temblores.map((tb) => tb.inicio)).toEqual(grandes.map((p) => p.finAnticipacion));
    expect(c.temblores.map((tb) => tb.inicio + tb.duracion)).toEqual(grandes.map((p) => p.finVuelos + CASCADA.temblor.duracionMs * p.factor));
    expect(c.temblores.map((tb) => tb.amplitud)).toEqual(grandes.map((p) => amplitudTemblor(p.derrumbes.length, p.k)));
    const tope = CASCADA.temblor.amplitudMaxima;
    expect(tope).toBeLessThan(0.5);
    for (const tb of c.temblores) {
      expect(tb.amplitud).toBeLessThanOrEqual(tope);
      for (const f of [0, 0.1, 0.33, 0.5, 0.77, 0.99]) {
        const { temblor } = muestrear(c, tb.inicio + f * tb.duracion);
        expect(Math.abs(temblor.x)).toBeLessThanOrEqual(tope + 1e-12);
        expect(Math.abs(temblor.y)).toBeLessThanOrEqual(tope + 1e-12);
      }
      expect(Math.hypot(muestrear(c, tb.inicio + 0.1 * tb.duracion).temblor.x, muestrear(c, tb.inicio + 0.1 * tb.duracion).temblor.y)).toBeGreaterThan(0);
    }
    // Fuera de los temblores, nada.
    const enTemblor = (t: number) => c.temblores.some((tb) => tb.inicio <= t && t < tb.inicio + tb.duracion);
    for (let i = 0; i <= 200; i++) {
      const t = (i / 200) * c.duracionTotal;
      if (!enTemblor(t)) expect(muestrear(c, t).temblor).toEqual({ x: 0, y: 0 });
    }
    expect(muestrear(c, c.duracionTotal).temblor).toEqual({ x: 0, y: 0 });
  });

  it('la amplitud crece con los derrumbes y la oleada, con tope', () => {
    const { umbralDerrumbes, amplitud, amplitudMaxima } = CASCADA.temblor;
    expect(amplitudTemblor(umbralDerrumbes, 1)).toBeCloseTo(amplitud, 12);
    expect(amplitudTemblor(umbralDerrumbes + 3, 1)).toBeGreaterThan(amplitudTemblor(umbralDerrumbes, 1));
    expect(amplitudTemblor(umbralDerrumbes + 3, 3)).toBeGreaterThan(amplitudTemblor(umbralDerrumbes + 3, 1));
    expect(amplitudTemblor(1000, 50)).toBe(amplitudMaxima);
  });

  it('se desactiva con ?temblor=0 y con prefers-reduced-motion', () => {
    expect(temblorActivo(true, false)).toBe(true);
    expect(temblorActivo(false, false)).toBe(false);
    expect(temblorActivo(true, true)).toBe(false);
    expect(temblorActivo(false, true)).toBe(false);
    const leer = (q: string) => {
      const r = leerParametros(q, () => 7);
      return r.ok ? r.valor.temblor : null;
    };
    expect(leer('')).toBe(true);
    expect(leer('?temblor=1')).toBe(true);
    expect(leer('?temblor=0')).toBe(false);
    expect(temblorActivo(leer('?temblor=0') ?? true, false)).toBe(false);
  });

  it.each(['', 'no', '2', '00', 'false', ' 0'])('?temblor=%s es un error', (valor) => {
    const r = leerParametros(`?temblor=${encodeURIComponent(valor)}`, () => 7);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.map((e) => e.campo)).toEqual(['temblor']);
  });
});

describe('cota de puntos viajeros vivos a la vez', () => {
  /** El mayor número de grupos vivos a la vez (nacidos y sin llegar); el máximo se da siempre en un nacimiento. */
  const maximoVivos = (c: Cascada): number => {
    const grupos = oleadas(c).flatMap((p) => p.grupos);
    return grupos.reduce((m, g) => Math.max(m, grupos.filter((o) => o.salida <= g.salida && g.salida < o.llegada).length), 0);
  };
  const modos = [MODO_NORMAL, modoGuiado(), modoRepeticion()];

  it('propiedad: partidas reales de lados 3 a 6, en los tres modos, nunca pasan de la cota de su lado ni de la reserva', () => {
    fc.assert(
      fc.property(fc.constantFrom(3, 4, 5, 6), fc.nat({ max: 0xffffffff }), fc.nat({ max: 0xffffffff }), (lado, semilla, semillaBot) => {
        for (const t of jugar(lado, semilla, semillaBot, 8)) {
          for (const modo of modos) {
            const r = construirCascada(t.antes.celdas, t.eventos, lado, UMBRAL, 50, TEMA, CASCADA, modo);
            if (!r.ok) throw new Error(r.error.motivo);
            const vivos = maximoVivos(r.valor);
            expect(vivos).toBeLessThanOrEqual(cotaPuntosVivos(lado));
            expect(vivos).toBeLessThanOrEqual(cotaPuntosVivos(LADO_MAXIMO));
            // Y el muestreo nunca da más puntos de los que caben en la reserva.
            for (const g of oleadas(r.valor).flatMap((p) => p.grupos)) {
              expect(muestrear(r.valor, g.salida).popups.length).toBeLessThanOrEqual(cotaPuntosVivos(lado));
            }
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('propiedad: rachas largas en rejillas densas aleatorias de lado 3 a 9 tampoco pasan de la cota', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: LADO_MAXIMO }).chain((lado) =>
          fc.record({
            lado: fc.constant(lado),
            celdas: fc.array(fc.array(fc.integer({ min: 2, max: 7 }), { minLength: lado, maxLength: lado }), { minLength: lado, maxLength: lado }),
          }),
        ),
        fc.constantFrom(...modos),
        ({ lado, celdas }, modo) => {
          const r = construirCascada(celdas, eventosDeOleadas(celdas, 50), lado, UMBRAL, 50, TEMA, CASCADA, modo);
          if (!r.ok) throw new Error(r.error.motivo);
          expect(maximoVivos(r.valor)).toBeLessThanOrEqual(cotaPuntosVivos(lado));
        },
      ),
      { numRuns: 80 },
    );
  });

  it('la 9 × 9 llena (la cascada más larga que probamos) cabe en la reserva', () => {
    const lado = LADO_MAXIMO;
    const r = construirCascada(rejilla(lado, 4), eventosDeOleadas(rejilla(lado, 4), 50), lado, UMBRAL, 50);
    if (!r.ok) throw new Error(r.error.motivo);
    expect(maximoVivos(r.valor)).toBeLessThanOrEqual(cotaPuntosVivos(lado));
    expect(oleadas(r.valor).length).toBeGreaterThan(5);
  });
});
