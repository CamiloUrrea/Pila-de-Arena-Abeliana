import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Estado, Evento } from '@pila/core';
import { construirCascada, muestrear } from '../src/cascada.ts';
import type { Cascada, PasoOleada } from '../src/cascada.ts';
import { CASCADA } from '../src/parametros.ts';
import { TEMA } from '../src/tema.ts';
import { jugar } from './bot.ts';
import type { Tirada } from './bot.ts';

type Celdas = Estado['celdas'];
const UMBRAL = 4;
const VECINAS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/**
 * Oráculo independiente, escrito aparte de `cascada.ts`: simula las oleadas simultáneas sobre una rejilla y devuelve
 * la rejilla tras cada oleada.
 */
function oleadasOraculo(inicial: Celdas, umbral: number): number[][][] {
  const lado = inicial.length;
  const resultado: number[][][] = [];
  let rejilla = inicial.map((f) => [...f]);
  for (;;) {
    const caen: [number, number][] = [];
    rejilla.forEach((fila, y) => fila.forEach((v, x) => v >= umbral && caen.push([x, y])));
    if (caen.length === 0) return resultado;
    const nueva = rejilla.map((f) => [...f]);
    for (const [x, y] of caen) {
      nueva[y]![x]! -= 4;
      for (const [dx, dy] of VECINAS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < lado && ny >= 0 && ny < lado) nueva[ny]![nx]! += 1;
      }
    }
    resultado.push(nueva);
    rejilla = nueva;
  }
}

/**
 * Contadores esperados en el instante `t` de una oleada, calculados aparte de `muestrear` y solo con la geometría y
 * los parámetros: la rejilla al empezar la oleada, menos 4 por cada derrumbe ya hecho, más 1 en cada vecina interior
 * cuyo grano ya llegó (el derrumbe más el vuelo, por el factor de la oleada).
 */
function cargasEsperadas(p: PasoOleada, t: number): number[][] {
  const lado = p.antes.length;
  const cargas = p.antes.map((f) => [...f]);
  const vuelo = CASCADA.vueloGranoMs * p.factor;
  for (const d of p.derrumbes) {
    if (d.inicio > t) continue;
    cargas[d.celda.y]![d.celda.x]! -= 4;
    for (const [dx, dy] of VECINAS) {
      const x = d.celda.x + dx;
      const y = d.celda.y + dy;
      if (x >= 0 && x < lado && y >= 0 && y < lado && d.inicio + vuelo <= t) cargas[y]![x]! += 1;
    }
  }
  return cargas;
}

/** Instantes interesantes de una oleada: sus bordes, cada derrumbe y cada llegada, justo antes y justo después. */
function instantesDe(p: PasoOleada): number[] {
  const e = 1e-3;
  const vuelo = CASCADA.vueloGranoMs * p.factor;
  const ts = [p.inicio, p.finAnticipacion - e, p.inicio + p.duracion / 2, p.finVuelos, p.inicio + p.duracion - e];
  for (const d of p.derrumbes) ts.push(d.inicio - e, d.inicio, d.inicio + e, d.inicio + vuelo / 2, d.inicio + vuelo - e, d.inicio + vuelo);
  return ts.filter((t) => t >= p.inicio && t < p.inicio + p.duracion);
}

const suma = (c: Celdas): number => c.flat().reduce((a, b) => a + b, 0);
const oleadas = (c: Cascada): PasoOleada[] => c.pasos.filter((p): p is PasoOleada => p.tipo === 'oleada');

function cascadaDe(t: Tirada): Cascada {
  const { lado, umbral } = t.antes.config;
  const r = construirCascada(t.antes.celdas, t.eventos, lado, umbral, t.antes.config.multiplicadorPorOleada);
  if (!r.ok) throw new Error(`cascada inválida: ${r.error.motivo}`);
  return r.valor;
}

/** Partidas del bot: rejillas de lado 3, 4 y 5 (impar, par e impar), semillas y elecciones aleatorias. */
const arbPartida = fc.record({
  lado: fc.constantFrom(3, 4, 5),
  semilla: fc.nat({ max: 0xffffffff }),
  semillaBot: fc.nat({ max: 0xffffffff }),
});

describe('construirCascada contra el núcleo', () => {
  it('propiedad: el estado final mostrado es el del núcleo y cada oleada termina como el calendario paralelo', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 8)) {
          const cascada = cascadaDe(t);
          expect(cascada.celdasFinales).toEqual(t.despues.celdas);
          expect(cascada.celdasAntes).toBe(t.antes.celdas);
          expect(muestrear(cascada, cascada.duracionTotal).celdas).toEqual(t.despues.celdas);

          const [primero] = cascada.pasos;
          const trasAdicion = primero?.tipo === 'adicion' ? primero.despues : t.antes.celdas;
          const esperadas = oleadasOraculo(trasAdicion, UMBRAL);
          const ps = oleadas(cascada);
          expect(ps.map((p) => p.despues)).toEqual(esperadas);
          const resuelta = t.eventos.find((e) => e.tipo === 'TiradaResuelta');
          expect(ps).toHaveLength(resuelta?.tipo === 'TiradaResuelta' ? resuelta.oleadas : -1);
          // Cada oleada parte de la rejilla con la que terminó la anterior.
          let anterior = trasAdicion;
          for (const p of ps) {
            expect(p.antes).toEqual(anterior);
            // Y el muestreo, justo al final de sus vuelos, ya muestra su rejilla final.
            expect(muestrear(cascada, p.finVuelos).celdas).toEqual(p.despues);
            anterior = p.despues;
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('propiedad: cada celda se derrumba exactamente las veces que dice el núcleo, y en su oleada', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 8)) {
          const cascada = cascadaDe(t);
          const delNucleo = new Map<string, number>();
          for (const e of t.eventos) if (e.tipo === 'Derrumbe') delNucleo.set(`${e.k}:${e.x},${e.y}`, (delNucleo.get(`${e.k}:${e.x},${e.y}`) ?? 0) + 1);
          const animados = new Map<string, number>();
          for (const p of oleadas(cascada)) {
            for (const d of p.derrumbes) animados.set(`${p.k}:${d.celda.x},${d.celda.y}`, (animados.get(`${p.k}:${d.celda.x},${d.celda.y}`) ?? 0) + 1);
            // El orden de la animación es una permutación de las celdas de su OleadaIniciada.
            const iniciada = t.eventos.find((e) => e.tipo === 'OleadaIniciada' && e.k === p.k);
            const anunciadas = iniciada?.tipo === 'OleadaIniciada' ? iniciada.celdas : [];
            const ordenar = (cs: readonly { x: number; y: number }[]) => [...cs].map((c) => `${c.x},${c.y}`).sort();
            expect(ordenar(p.celdas)).toEqual(ordenar(anunciadas));
            expect(p.derrumbes.map((d) => d.celda)).toEqual(p.celdas);
            // Cuatro vuelos por derrumbe, y los que salen son exactamente los GranoFuera de la oleada.
            for (const d of p.derrumbes) expect(d.vuelos).toHaveLength(4);
            const fuera = p.derrumbes.flatMap((d) => d.vuelos.filter((v) => v.fuera).map((v) => `${v.desde.x},${v.desde.y},${v.direccion}`));
            const eventosFuera = t.eventos.flatMap((e) => (e.tipo === 'GranoFuera' && e.k === p.k ? [`${e.x},${e.y},${e.direccion}`] : []));
            expect([...fuera].sort()).toEqual([...eventosFuera].sort());
          }
          expect(animados).toEqual(delNucleo);
        }
      }),
      { numRuns: 60 },
    );
  });

  it('propiedad: ningún contador mostrado es negativo en ningún instante', () => {
    fc.assert(
      fc.property(arbPartida, fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 20 }), ({ lado, semilla, semillaBot }, fracciones) => {
        for (const t of jugar(lado, semilla, semillaBot, 8)) {
          const cascada = cascadaDe(t);
          const instantes = [...oleadas(cascada).flatMap(instantesDe), ...fracciones.map((f) => f * cascada.duracionTotal)];
          for (const ti of instantes) expect(muestrear(cascada, ti).celdas.flat().every((v) => v >= 0)).toBe(true);
        }
      }),
      { numRuns: 60 },
    );
  });

  it('propiedad: a mitad de oleada, cada contador es «al empezar − derrumbes hechos + granos llegados»', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 8)) {
          const cascada = cascadaDe(t);
          for (const p of oleadas(cascada)) {
            for (const ti of instantesDe(p)) expect(muestrear(cascada, ti).celdas).toEqual(cargasEsperadas(p, ti));
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('propiedad: en una oleada, las cargas más los granos en vuelo más los que ya salieron suman lo de al empezar', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 8)) {
          const cascada = cascadaDe(t);
          for (const p of oleadas(cascada)) {
            for (const ti of instantesDe(p)) {
              const cuadro = muestrear(cascada, ti);
              const salidos = p.salidas.filter((s) => s.llegada <= ti).length;
              expect(suma(cuadro.celdas) + cuadro.granosEnVuelo.length + salidos).toBe(suma(p.antes));
            }
          }
        }
      }),
      { numRuns: 40 },
    );
  });
});

describe('construirCascada con eventos escritos a mano', () => {
  // Rejilla de lado 3 con 4 granos en el centro: una oleada, sin granos fuera.
  const centro: Celdas = [
    [0, 0, 0],
    [0, 4, 0],
    [0, 0, 0],
  ];
  const eventosCentro: Evento[] = [
    { tipo: 'TiradaConfirmada', numero: 1 },
    { tipo: 'OleadaIniciada', k: 1, celdas: [{ x: 1, y: 1 }] },
    { tipo: 'Derrumbe', k: 1, x: 1, y: 1 },
    { tipo: 'OleadaTerminada', k: 1, derrumbes: 1, granosFuera: 0, puntosGanados: 0 },
  ];
  // Rejilla de lado 2 con 4 granos en la esquina: dos granos salen (arriba e izquierda).
  const esquina: Celdas = [
    [4, 0],
    [0, 0],
  ];
  const eventosEsquina: Evento[] = [
    { tipo: 'OleadaIniciada', k: 1, celdas: [{ x: 0, y: 0 }] },
    { tipo: 'Derrumbe', k: 1, x: 0, y: 0 },
    { tipo: 'GranoFuera', k: 1, x: 0, y: 0, direccion: 'arriba', puntos: 100 },
    { tipo: 'GranoFuera', k: 1, x: 0, y: 0, direccion: 'izquierda', puntos: 100 },
    { tipo: 'OleadaTerminada', k: 1, derrumbes: 1, granosFuera: 2, puntosGanados: 200 },
  ];

  it('un derrumbe en el centro reparte un grano a cada vecina', () => {
    const r = construirCascada(centro, eventosCentro, 3, UMBRAL, 50);
    expect(r.ok && r.valor.celdasFinales).toEqual([
      [0, 1, 0],
      [1, 0, 1],
      [0, 1, 0],
    ]);
    expect(r.ok && r.valor.pasos.map((p) => p.tipo)).toEqual(['oleada']);
  });

  it('un derrumbe en una esquina saca dos granos, arriba (y − 1) e izquierda (x − 1)', () => {
    const r = construirCascada(esquina, eventosEsquina, 2, UMBRAL, 50);
    if (!r.ok) throw new Error(r.error.motivo);
    expect(r.valor.celdasFinales).toEqual([
      [0, 1],
      [1, 0],
    ]);
    const oleada = r.valor.pasos[0];
    expect(oleada?.tipo === 'oleada' && oleada.derrumbes[0]?.vuelos.map(({ desde, hacia, fuera, direccion }) => ({ desde, hacia, fuera, direccion }))).toEqual([
      { desde: { x: 0, y: 0 }, hacia: { x: 0, y: -1 }, fuera: true, direccion: 'arriba' },
      { desde: { x: 0, y: 0 }, hacia: { x: 1, y: 0 }, fuera: false, direccion: 'derecha' },
      { desde: { x: 0, y: 0 }, hacia: { x: 0, y: 1 }, fuera: false, direccion: 'abajo' },
      { desde: { x: 0, y: 0 }, hacia: { x: -1, y: 0 }, fuera: true, direccion: 'izquierda' },
    ]);
  });

  it('una adición sin oleadas da un único paso de adición', () => {
    const r = construirCascada(centro.map((f) => f.map(() => 0)), [{ tipo: 'AdicionAplicada', x: 2, y: 0, cantidad: 3 }], 3, UMBRAL, 50);
    if (!r.ok) throw new Error(r.error.motivo);
    expect(r.valor.pasos.map((p) => p.tipo)).toEqual(['adicion']);
    expect(r.valor.celdasFinales[0]).toEqual([0, 0, 3]);
  });

  it('sin eventos de cascada no hay pasos y la duración es 0', () => {
    const vacia = centro.map((f) => f.map(() => 1));
    const r = construirCascada(vacia, [{ tipo: 'TiradaConfirmada', numero: 1 }], 3, UMBRAL, 50);
    expect(r.ok && r.valor.duracionTotal).toBe(0);
    expect(r.ok && muestrear(r.valor, 50).terminado).toBe(true);
  });

  const casos: [string, Celdas, Evento[], number][] = [
    [
      'un Derrumbe de una celda que no está en su OleadaIniciada',
      centro,
      eventosCentro.map((e) => (e.tipo === 'Derrumbe' ? { ...e, x: 0 } : e)),
      3,
    ],
    [
      'una dirección desconocida',
      esquina,
      eventosEsquina.map((e) => (e.tipo === 'GranoFuera' && e.direccion === 'arriba' ? ({ ...e, direccion: 'diagonal' } as unknown as Evento) : e)),
      2,
    ],
    ['un GranoFuera que falta', esquina, eventosEsquina.filter((e) => !(e.tipo === 'GranoFuera' && e.direccion === 'izquierda')), 2],
    ['un GranoFuera hacia una vecina interior', esquina, eventosEsquina.map((e) => (e.tipo === 'GranoFuera' && e.direccion === 'arriba' ? { ...e, direccion: 'abajo' as const } : e)), 2],
    ['una OleadaIniciada que no anuncia una celda inestable', centro, eventosCentro.map((e) => (e.tipo === 'OleadaIniciada' ? { ...e, celdas: [] } : e)), 3],
    ['una OleadaIniciada con una celda estable', centro, eventosCentro.map((e) => (e.tipo === 'OleadaIniciada' ? { ...e, celdas: [{ x: 1, y: 1 }, { x: 0, y: 0 }] } : e)), 3],
    ['una oleada con k equivocado', centro, eventosCentro.map((e) => ('k' in e ? { ...e, k: 2 } : e)), 3],
    ['una oleada sin terminar', centro, eventosCentro.filter((e) => e.tipo !== 'OleadaTerminada'), 3],
    ['un Derrumbe sin OleadaIniciada', centro, eventosCentro.filter((e) => e.tipo !== 'OleadaIniciada'), 3],
    ['un Derrumbe repetido', centro, [...eventosCentro.slice(0, 3), { tipo: 'Derrumbe', k: 1, x: 1, y: 1 }, ...eventosCentro.slice(3)], 3],
    ['totales de OleadaTerminada que no cuadran', esquina, eventosEsquina.map((e) => (e.tipo === 'OleadaTerminada' ? { ...e, granosFuera: 1 } : e)), 2],
    ['una AdicionAplicada después de las oleadas', centro, [...eventosCentro, { tipo: 'AdicionAplicada', x: 0, y: 0, cantidad: 1 }], 3],
    ['una AdicionAplicada fuera de la rejilla', centro, [{ tipo: 'AdicionAplicada', x: 3, y: 0, cantidad: 1 }, ...eventosCentro], 3],
    ['una cascada que termina con celdas inestables', centro, [{ tipo: 'TiradaConfirmada', numero: 1 }], 3],
    ['un lado que no coincide con la rejilla', centro, eventosCentro, 4],
  ];

  it.each(casos)('%s da CascadaInvalida sin lanzar', (_, celdas, eventos, lado) => {
    const r = construirCascada(celdas, eventos, lado, UMBRAL, 50);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe('CascadaInvalida');
      expect(r.error.motivo.length).toBeGreaterThan(0);
    }
  });

  it('propiedad: con eventos reales desordenados o recortados nunca lanza ni muta', () => {
    const [t] = jugar(4, 99, 5, 1);
    if (t === undefined) throw new Error('sin tiradas');
    fc.assert(
      fc.property(fc.shuffledSubarray([...t.eventos]), (eventos) => {
        const copia = structuredClone(eventos);
        const celdas = structuredClone(t.antes.celdas);
        const r = construirCascada(celdas, eventos, 4, UMBRAL, 50);
        expect(r.ok || r.error.tipo === 'CascadaInvalida').toBe(true);
        expect(eventos).toEqual(copia);
        expect(celdas).toEqual(t.antes.celdas);
      }),
    );
  });
});

describe('muestrear', () => {
  // Se construyen dentro de cada prueba (y una sola vez), para que un fallo de la reconstrucción sea una prueba en
  // rojo y no un error al cargar el archivo.
  let memo: Cascada[] | undefined;
  const cascadas = (): Cascada[] =>
    (memo ??= [jugar(3, 2026, 1), jugar(4, 77, 2), jugar(5, 123456, 3)]
      .flat()
      .map(cascadaDe)
      .filter((c) => c.pasos.some((p) => p.tipo === 'oleada')));

  it('hay cascadas con oleadas para probar', () => {
    expect(cascadas().length).toBeGreaterThan(3);
  });

  it('en 0 es la rejilla anterior y en la duración total exactamente la final', () => {
    for (const c of cascadas()) {
      const inicio = muestrear(c, 0);
      expect(inicio.celdas).toEqual(c.celdasAntes);
      expect(inicio.terminado).toBe(false);
      const fin = muestrear(c, c.duracionTotal);
      expect(fin).toEqual({
        tMs: c.duracionTotal,
        celdas: c.celdasFinales,
        granosEnVuelo: [],
        alertas: [],
        impactos: [],
        golpes: expect.any(Array),
        marcha: null,
        inestables: [],
        adiciones: [],
        popups: [],
        etiqueta: null,
        puntosTirada: c.puntosGanados,
        temblor: { x: 0, y: 0 },
        narracion: null,
        terminado: true,
      });
    }
  });

  it.each([1, 1000, 1e9, Number.POSITIVE_INFINITY])('un instante %d ms más allá del final se acota a la duración total', (extra) => {
    for (const c of cascadas()) {
      const fuera = muestrear(c, c.duracionTotal + extra);
      expect(fuera.tMs).toBe(c.duracionTotal);
      expect(fuera).toEqual(muestrear(c, c.duracionTotal));
    }
  });

  it.each([-1, -1e9, Number.NEGATIVE_INFINITY, Number.NaN])('un instante %d se acota a 0', (t) => {
    for (const c of cascadas()) {
      const cuadro = muestrear(c, t);
      expect(cuadro.tMs).toBe(0);
      expect(cuadro).toEqual(muestrear(c, 0));
    }
  });

  it('en la anticipación la rejilla no cambia y pulsan exactamente las celdas de la oleada, sin impactos ni vuelos', () => {
    for (const c of cascadas()) {
      for (const p of oleadas(c)) {
        for (const f of [0, 0.3, 0.5, 0.9]) {
          const cuadro = muestrear(c, p.inicio + f * (p.finAnticipacion - p.inicio));
          expect(cuadro.celdas).toEqual(p.antes);
          expect(cuadro.alertas.map(({ x, y }) => ({ x, y }))).toEqual(p.celdas);
          for (const a of cuadro.alertas) {
            expect(a.intensidad).toBeGreaterThanOrEqual(0);
            expect(a.intensidad).toBeLessThanOrEqual(1);
          }
          expect(cuadro.impactos).toEqual([]);
          expect(cuadro.granosEnVuelo).toEqual([]);
        }
        expect(muestrear(c, p.finAnticipacion).alertas).toEqual([]);
      }
    }
  });

  it('cada derrumbe lleva su pulso de impacto mientras dura, con un avance de 0 a 1', () => {
    for (const c of cascadas()) {
      for (const p of oleadas(c)) {
        for (const d of p.derrumbes) {
          const al = muestrear(c, d.inicio).impactos.find((i) => i.x === d.celda.x && i.y === d.celda.y);
          expect(al?.progreso).toBe(0);
          const mitad = muestrear(c, d.inicio + d.impacto / 2).impactos.find((i) => i.x === d.celda.x && i.y === d.celda.y);
          expect(mitad?.progreso).toBeCloseTo(0.5, 9);
          // Una celda se derrumba una sola vez por oleada: al acabar su pulso ya no está.
          expect(muestrear(c, d.inicio + d.impacto).impactos.some((i) => i.x === d.celda.x && i.y === d.celda.y)).toBe(false);
        }
      }
    }
  });

  it('los granos viajan del origen al centro de la vecina, y los de fuera se desvanecen al final, más allá del borde', () => {
    for (const c of cascadas()) {
      const lado = c.celdasAntes.length;
      for (const p of oleadas(c)) {
        for (const d of p.derrumbes) {
          const duracion = d.vuelos[0]!.llegada - d.inicio;
          const alSalir = muestrear(c, d.inicio + 1e-4 * duracion).granosEnVuelo;
          const alLlegar = muestrear(c, d.inicio + 0.9999 * duracion).granosEnVuelo;
          for (const v of d.vuelos) {
            expect(alSalir.some((g) => Math.abs(g.x - v.desde.x) < 0.01 && Math.abs(g.y - v.desde.y) < 0.01 && g.fuera === v.fuera)).toBe(true);
            if (!v.fuera) {
              expect(alLlegar.some((g) => !g.fuera && Math.abs(g.x - v.hacia.x) < 0.01 && Math.abs(g.y - v.hacia.y) < 0.01)).toBe(true);
            }
          }
          // Los de fuera llegan casi transparentes a su destino, más allá del borde (puede haber en vuelo granos de
          // otros derrumbes, así que se busca cada uno por su destino).
          for (const v of d.vuelos.filter((x) => x.fuera)) {
            const dx = v.hacia.x - v.desde.x;
            const dy = v.hacia.y - v.desde.y;
            const destino = { x: v.desde.x + dx * TEMA.animacion.distanciaFuera, y: v.desde.y + dy * TEMA.animacion.distanciaFuera };
            const g = alLlegar.find((x) => x.fuera && Math.abs(x.x - destino.x) < 0.01 && Math.abs(x.y - destino.y) < 0.01);
            expect(g?.opacidad).toBeLessThan(0.01);
            expect(destino.x < -0.5 || destino.x > lado - 0.5 || destino.y < -0.5 || destino.y > lado - 0.5).toBe(true);
          }
        }
      }
    }
  });

  it('las celdas que alcanzan el umbral en el cuadro pulsan, con intensidad entre 0 y 1; las demás no', () => {
    for (const c of cascadas()) {
      for (const p of oleadas(c)) {
        for (const ti of instantesDe(p)) {
          const cuadro = muestrear(c, ti);
          const esperadas = cuadro.celdas.flatMap((fila, y) => fila.flatMap((v, x) => (v >= UMBRAL ? [{ x, y }] : [])));
          expect(cuadro.inestables.map(({ x, y }) => ({ x, y }))).toEqual(esperadas);
          for (const i of cuadro.inestables) {
            expect(i.intensidad).toBeGreaterThanOrEqual(0);
            expect(i.intensidad).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });

  it('una vecina que llega al umbral por un grano empieza a pulsar justo cuando llega', () => {
    // Centro con 4 y vecina derecha con 3: tras el derrumbe del centro, la derecha llega a 4 al recibir su grano.
    const celdas: Celdas = [
      [0, 0, 0],
      [0, 4, 3],
      [0, 0, 0],
    ];
    const eventos: Evento[] = [
      { tipo: 'OleadaIniciada', k: 1, celdas: [{ x: 1, y: 1 }] },
      { tipo: 'Derrumbe', k: 1, x: 1, y: 1 },
      { tipo: 'OleadaTerminada', k: 1, derrumbes: 1, granosFuera: 0, puntosGanados: 0 },
      { tipo: 'OleadaIniciada', k: 2, celdas: [{ x: 2, y: 1 }] },
      { tipo: 'Derrumbe', k: 2, x: 2, y: 1 },
      { tipo: 'GranoFuera', k: 2, x: 2, y: 1, direccion: 'derecha', puntos: 150 },
      { tipo: 'OleadaTerminada', k: 2, derrumbes: 1, granosFuera: 1, puntosGanados: 150 },
    ];
    const r = construirCascada(celdas, eventos, 3, UMBRAL, 50);
    if (!r.ok) throw new Error(r.error.motivo);
    const p = oleadas(r.valor)[0]!;
    const llegada = p.derrumbes[0]!.vuelos[0]!.llegada;
    const derecha = (ti: number) => muestrear(r.valor, ti).inestables.some((i) => i.x === 2 && i.y === 1);
    expect(muestrear(r.valor, llegada - 1e-3).celdas[1]?.[2]).toBe(3);
    expect(derecha(llegada - 1e-3)).toBe(false);
    expect(muestrear(r.valor, llegada).celdas[1]?.[2]).toBe(4);
    expect(derecha(llegada)).toBe(true);
  });

  it('es determinista y no muta la cascada', () => {
    for (const c of cascadas()) {
      const copia = structuredClone(c);
      for (const t of [0, 13, 250, 777, c.duracionTotal / 2, c.duracionTotal]) expect(muestrear(c, t)).toEqual(muestrear(c, t));
      expect(c).toEqual(copia);
    }
  });
});
