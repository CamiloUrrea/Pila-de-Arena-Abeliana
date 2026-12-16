import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CONFIG_INICIAL } from '@pila/core';
import {
  botonAyudaEn,
  botonConfirmarEn,
  botonContinuarEn,
  botonDeshacerEn,
  botonReanudarEn,
  botonRepetirEn,
  botonRepetirFinEn,
  botonRitmoEn,
  celdaCercanaEn,
  celdaEn,
  disponer,
  disponerAyuda,
  disponerFichasTiradas,
  disponerFinDeRonda,
  disponerIndicadores,
  disponerMano,
  disponerMazo,
  disponerNarracion,
  disponerPantalla,
  disponerReanudar,
  fichaEn,
  lineasEstimadas,
  medidas,
  orientacionDe,
  tamanoLinea,
  tamanoTexto,
} from '../src/disposicion.ts';
import type { Rect, Ventana } from '../src/disposicion.ts';
import { TEMA } from '../src/tema.ts';
import { describirAyuda } from '../src/textos.ts';

/** Tolerancia de coma flotante, en píxeles. */
const EPS = 1e-6;
const { toqueMinimo, textoMinimo } = TEMA.disposicion;

/** Ventanas de prueba: móviles en vertical y en horizontal, tabletas y escritorio, y los mínimos garantizados. */
const VENTANAS: readonly (readonly [number, number])[] = [
  [375, 812],
  [812, 375],
  [320, 480],
  [480, 320],
  [360, 640],
  [640, 360],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1920, 1080],
  [2560, 1080],
  [600, 1000],
  [500, 500],
];

const finito = (r: Rect): boolean => [r.x, r.y, r.ancho, r.alto].every(Number.isFinite);
const dentroDe = (r: Rect, c: Rect): boolean =>
  r.x >= c.x - EPS && r.y >= c.y - EPS && r.x + r.ancho <= c.x + c.ancho + EPS && r.y + r.alto <= c.y + c.alto + EPS;
const solapan = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.ancho - EPS && b.x < a.x + a.ancho - EPS && a.y < b.y + b.alto - EPS && b.y < a.y + a.alto - EPS;
const centro = (r: Rect) => ({ x: r.x + r.ancho / 2, y: r.y + r.alto / 2 });
const cajaFicha = (f: { x: number; y: number; radio: number }): Rect => ({
  x: f.x - f.radio,
  y: f.y - f.radio,
  ancho: 2 * f.radio,
  alto: 2 * f.radio,
});
/** Si la ventana tiene al menos el tamaño mínimo garantizado en su orientación. */
const grande = ([ancho, alto]: readonly [number, number]): boolean =>
  ancho > alto ? ancho >= 480 && alto >= 320 : ancho >= 320 && alto >= 480;

/** Comprueba que la pantalla entera cabe en la ventana y que sus piezas no se solapan. */
function comprobarPantalla(ancho: number, alto: number, lado: number, fichas: number): void {
  const ventana: Rect = { x: 0, y: 0, ancho, alto };
  const p = disponerPantalla({ ancho, alto }, lado, fichas);
  const i = p.indicadores;
  const m = p.mano;
  const piezas: Rect[] = [
    i.semilla,
    i.etiqueta,
    i.ritmo,
    i.ayuda,
    i.barra,
    i.textoMedidor,
    i.tiradas,
    p.tablero.tablero,
    m.descripcion,
    m.deshacer,
    m.repetir,
    m.confirmar,
    m.mazo,
    ...m.fichas.map(cajaFicha),
  ];
  for (const r of piezas) {
    expect(finito(r)).toBe(true);
    expect(r.ancho).toBeGreaterThan(0);
    expect(r.alto).toBeGreaterThan(0);
    expect(dentroDe(r, ventana)).toBe(true);
  }
  for (const [k, a] of piezas.entries()) for (const b of piezas.slice(k + 1)) expect(solapan(a, b)).toBe(false);
  // El mazo es el de la mano.
  expect(p.mazo).toEqual(m.mazo);
}

describe('medidas y orientación', () => {
  it('horizontal si es más ancha que alta; si no, vertical', () => {
    expect(orientacionDe({ ancho: 375, alto: 812 })).toBe('vertical');
    expect(orientacionDe({ ancho: 812, alto: 375 })).toBe('horizontal');
    expect(orientacionDe({ ancho: 500, alto: 500 })).toBe('vertical');
    expect(orientacionDe({ ancho: Number.NaN, alto: 10 })).toBe('vertical');
  });

  it(`propiedad: desde 320×480 (o 480×320) el toque mide al menos ${toqueMinimo} px y el texto ${textoMinimo} px`, () => {
    const vertical = fc.integer({ min: 320, max: 3000 }).chain((a) => fc.tuple(fc.constant(a), fc.integer({ min: Math.max(480, a), max: 4000 })));
    const horizontal = fc.integer({ min: 320, max: 3000 }).chain((h) => fc.tuple(fc.integer({ min: Math.max(480, h + 1), max: 4000 }), fc.constant(h)));
    fc.assert(
      fc.property(fc.oneof(vertical, horizontal), ([ancho, alto]) => {
        const m = medidas({ ancho, alto });
        expect(m.toque).toBeGreaterThanOrEqual(toqueMinimo - EPS);
        expect(m.texto).toBeGreaterThanOrEqual(textoMinimo - EPS);
        expect(m.margen).toBeGreaterThan(0);
        expect(m.hueco).toBeGreaterThan(0);
      }),
    );
  });

  it('en una ventana más pequeña que el mínimo, todo se reduce en proporción', () => {
    const m = medidas({ ancho: 160, alto: 240 });
    expect(m.toque).toBeCloseTo(toqueMinimo / 2, 9);
    expect(m.texto).toBeLessThan(textoMinimo);
    expect(m.texto).toBeGreaterThanOrEqual(textoMinimo / 2);
  });

  it('crecen con la ventana', () => {
    expect(medidas({ ancho: 1920, alto: 1080 }).toque).toBeGreaterThan(medidas({ ancho: 812, alto: 375 }).toque);
  });

  it('una ventana degenerada da medidas 0, nunca NaN', () => {
    for (const v of [{ ancho: 0, alto: 0 }, { ancho: -5, alto: Number.NaN }, { ancho: Number.POSITIVE_INFINITY, alto: 10 }]) {
      const m = medidas(v);
      for (const valor of [m.ancho, m.alto, m.toque, m.texto, m.linea, m.margen, m.hueco]) expect(Number.isFinite(valor)).toBe(true);
    }
  });
});

describe('estimación del texto', () => {
  it('lineasEstimadas parte por palabras y parte las que no caben', () => {
    // Con 10 px por carácter (tamaño 10 y ancho de carácter 0,6 → 6 px): 60 px son 10 caracteres por línea.
    expect(lineasEstimadas('', 10, 60)).toBe(1);
    expect(lineasEstimadas('hola mundo', 10, 60)).toBe(1);
    expect(lineasEstimadas('hola mundo hola', 10, 60)).toBe(2);
    expect(lineasEstimadas('abcdefghijklmnopqrstuvwxy', 10, 60)).toBe(3);
    expect(lineasEstimadas('uno\ndos', 10, 60)).toBe(2);
    expect(lineasEstimadas('algo', 0, 60)).toBe(1);
    expect(lineasEstimadas('algo largo', 10, 0)).toBeGreaterThanOrEqual(2);
  });

  it('tamanoTexto da el mayor tamaño hasta el máximo que cabe, y nunca menos de 1', () => {
    expect(tamanoTexto('hola', 200, 50, 14)).toBe(14);
    const t = tamanoTexto('una frase bastante larga que no cabe en una sola línea', 100, 40, 20);
    expect(t).toBeLessThan(20);
    expect(lineasEstimadas('una frase bastante larga que no cabe en una sola línea', t, 100) * t * TEMA.disposicion.interlineado).toBeLessThanOrEqual(40);
    expect(tamanoTexto('x', 0, 0, 14)).toBe(1);
    expect(tamanoTexto('x', 10, 10, Number.NaN)).toBe(1);
  });

  it('tamanoLinea limita por el ancho y por el máximo', () => {
    expect(tamanoLinea('abc', 1000, 14)).toBe(14);
    expect(tamanoLinea('abcdefghij', 60, 14)).toBeCloseTo(10, 9);
    expect(tamanoLinea('abc', 0, 14)).toBe(1);
  });
});

describe('pantalla completa', () => {
  for (const [ancho, alto] of VENTANAS) {
    it(`ventana ${ancho}×${alto}: todo cabe y nada se solapa (lados 1 a 9, de 1 a 5 fichas)`, () => {
      for (const lado of [1, 3, 6, 9]) for (const fichas of [1, 3, 5]) comprobarPantalla(ancho, alto, lado, fichas);
    });
  }

  it('propiedad: con ventanas de 320 a 4000 en cada eje, cualquier lado y de 1 a 5 fichas', () => {
    fc.assert(
      fc.property(fc.integer({ min: 320, max: 4000 }), fc.integer({ min: 320, max: 4000 }), fc.integer({ min: 1, max: 9 }), fc.integer({ min: 1, max: 5 }), (ancho, alto, lado, fichas) => {
        comprobarPantalla(ancho, alto, lado, fichas);
      }),
      { numRuns: 200 },
    );
  });

  for (const v of VENTANAS.filter(grande)) {
    const [ancho, alto] = v;
    it(`ventana ${ancho}×${alto}: botones y fichas de al menos ${toqueMinimo} px`, () => {
      const p = disponerPantalla({ ancho, alto }, 6, 5);
      for (const r of [p.indicadores.ayuda, p.indicadores.ritmo, p.mano.deshacer, p.mano.repetir, p.mano.confirmar]) {
        expect(r.ancho).toBeGreaterThanOrEqual(toqueMinimo - EPS);
        expect(r.alto).toBeGreaterThanOrEqual(toqueMinimo - EPS);
      }
      for (const f of p.mano.fichas) expect(2 * f.radio).toBeGreaterThanOrEqual(toqueMinimo - EPS);
      expect(p.mano.texto).toBeGreaterThanOrEqual(textoMinimo - EPS);
      expect(p.indicadores.texto).toBeGreaterThanOrEqual(textoMinimo - EPS);
    });
  }

  it('en vertical la mano va debajo del tablero; en horizontal, a su derecha', () => {
    const vertical = disponerPantalla({ ancho: 375, alto: 812 }, 6, 3);
    expect(vertical.mano.banda.y).toBeGreaterThanOrEqual(vertical.tablero.tablero.y + vertical.tablero.tablero.alto - EPS);
    expect(vertical.mano.banda.ancho).toBe(375);
    const horizontal = disponerPantalla({ ancho: 812, alto: 375 }, 6, 3);
    expect(horizontal.mano.banda.x).toBeGreaterThanOrEqual(horizontal.tablero.tablero.x + horizontal.tablero.tablero.ancho - EPS);
    // Los botones, al lado del tablero y no debajo.
    expect(horizontal.mano.confirmar.y + horizontal.mano.confirmar.alto).toBeLessThanOrEqual(375 + EPS);
    expect(horizontal.mano.confirmar.x).toBeGreaterThan(horizontal.tablero.tablero.x + horizontal.tablero.tablero.ancho);
  });

  it('los botones de la mano van en una fila: Deshacer, Repetir y Confirmar', () => {
    for (const [ancho, alto] of VENTANAS) {
      const m = disponerMano({ ancho, alto }, 3);
      expect(m.deshacer.y).toBe(m.repetir.y);
      expect(m.repetir.y).toBe(m.confirmar.y);
      expect(m.deshacer.x).toBeLessThan(m.repetir.x);
      expect(m.repetir.x).toBeLessThan(m.confirmar.x);
      // Las fichas arriba, luego la descripción, los botones y el mazo.
      expect(m.descripcion.y).toBeGreaterThan(m.fichas[0]?.y ?? Number.POSITIVE_INFINITY);
      expect(m.confirmar.y).toBeGreaterThanOrEqual(m.descripcion.y + m.descripcion.alto - EPS);
      expect(m.mazo.y).toBeGreaterThanOrEqual(m.confirmar.y + m.confirmar.alto - EPS);
    }
  });

  it('la narración es la línea de la descripción de la mano', () => {
    for (const [ancho, alto] of VENTANAS) expect(disponerNarracion({ ancho, alto })).toEqual(disponerMano({ ancho, alto }, 0).descripcion);
    expect(disponerMazo({ ancho: 375, alto: 812 })).toEqual(disponerMano({ ancho: 375, alto: 812 }, 4).mazo);
  });

  it('una ventana degenerada da tamaños 0, nunca NaN', () => {
    for (const [ancho, alto] of [[0, 0], [-10, 50], [Number.NaN, 100], [10, 10]] as const) {
      const p = disponerPantalla({ ancho, alto }, 5, 3);
      const rects: Rect[] = [
        ...Object.values(p.indicadores).filter((v): v is Rect => typeof v === 'object'),
        p.tablero.tablero,
        ...p.tablero.celdas.flat(),
        p.mano.descripcion,
        p.mano.confirmar,
        p.mano.mazo,
        ...p.mano.fichas.map(cajaFicha),
        p.fin.velo,
        p.fin.boton,
      ];
      for (const r of rects) expect(finito(r)).toBe(true);
      expect(Number.isFinite(p.tablero.celda)).toBe(true);
    }
  });
});

/** Comprueba las celdas de un tablero. */
function comprobarTablero(ancho: number, alto: number, lado: number): void {
  const d = disponer(ancho, alto, lado);
  const celdas = d.celdas.flat();
  expect(d.celdas).toHaveLength(lado);
  for (const fila of d.celdas) expect(fila).toHaveLength(lado);
  expect(d.celda).toBeGreaterThan(0);
  for (const c of celdas) {
    expect(c.ancho).toBe(d.celda);
    expect(c.alto).toBe(d.celda);
    expect(dentroDe(c, d.zona)).toBe(true);
  }
  for (const [i, a] of celdas.entries()) {
    for (const b of celdas.slice(i + 1)) {
      const separacionX = Math.max(b.x - (a.x + a.ancho), a.x - (b.x + b.ancho));
      const separacionY = Math.max(b.y - (a.y + a.alto), a.y - (b.y + b.alto));
      expect(Math.max(separacionX, separacionY)).toBeGreaterThanOrEqual(d.hueco - EPS);
    }
  }
  // Centrado en su zona y del mayor tamaño que cabe en ella.
  expect(centro(d.tablero).x).toBeCloseTo(centro(d.zona).x, 6);
  expect(centro(d.tablero).y).toBeCloseTo(centro(d.zona).y, 6);
  expect(Math.min(d.zona.ancho, d.zona.alto) - d.tablero.ancho).toBeLessThan(1e-6);
  expect(disponer(ancho, alto, lado)).toEqual(d);
}

describe('tablero', () => {
  for (const [ancho, alto] of VENTANAS) {
    it(`ventana ${ancho}×${alto}: celdas cuadradas, iguales, sin solaparse y centradas en su zona (lados 1 a 9)`, () => {
      for (let lado = 1; lado <= 9; lado++) comprobarTablero(ancho, alto, lado);
    });
  }

  it('rechaza un lado que no sea un entero ≥ 1', () => {
    for (const lado of [0, -1, 1.5, Number.NaN]) expect(() => disponer(800, 600, lado)).toThrow(RangeError);
  });

  it('en 375×812 el tablero ocupa casi todo el ancho', () => {
    const d = disponer(375, 812, 6);
    expect(d.tablero.ancho).toBeGreaterThan(375 * 0.85);
  });
});

describe('selección por punto', () => {
  it('celdaEn devuelve la celda de cada centro y null en los huecos y fuera', () => {
    for (const [ancho, alto] of VENTANAS) {
      for (const lado of [1, 4, 7]) {
        const d = disponer(ancho, alto, lado);
        for (const [y, fila] of d.celdas.entries()) for (const [x, r] of fila.entries()) expect(celdaEn(centro(r), d)).toEqual({ x, y });
        expect(celdaEn({ x: d.tablero.x - 1, y: d.tablero.y }, d)).toBeNull();
        if (lado > 1) {
          const a = d.celdas[0]?.[0];
          if (a !== undefined) expect(celdaEn({ x: a.x + a.ancho + d.hueco / 2, y: a.y + 1 }, d)).toBeNull();
        }
      }
    }
  });

  it('celdaCercanaEn también acierta en los huecos y da null fuera del tablero', () => {
    const d = disponer(375, 812, 5);
    for (const [y, fila] of d.celdas.entries()) for (const [x, r] of fila.entries()) expect(celdaCercanaEn(centro(r), d)).toEqual({ x, y });
    const a = d.celdas[1]?.[2];
    if (a === undefined) throw new Error('falta la celda');
    // En el hueco justo a la derecha de (2, 1), más cerca de ella que de la siguiente.
    expect(celdaCercanaEn({ x: a.x + a.ancho + d.hueco * 0.25, y: a.y + 1 }, d)).toEqual({ x: 2, y: 1 });
    expect(celdaCercanaEn({ x: d.tablero.x + d.tablero.ancho - EPS, y: d.tablero.y + d.tablero.alto - EPS }, d)).toEqual({ x: 4, y: 4 });
    expect(celdaCercanaEn({ x: d.tablero.x - 1, y: d.tablero.y + 5 }, d)).toBeNull();
    expect(celdaCercanaEn({ x: 0, y: 0 }, disponer(0, 0, 3))).toBeNull();
  });

  it('fichaEn acierta en cada ficha y falla entre ellas y fuera', () => {
    for (const [ancho, alto] of VENTANAS) {
      for (let n = 1; n <= 5; n++) {
        const m = disponerMano({ ancho, alto }, n);
        for (const [i, f] of m.fichas.entries()) {
          expect(fichaEn({ x: f.x, y: f.y }, m)).toBe(i);
          expect(fichaEn({ x: f.x, y: f.y + f.radio * 0.99 }, m)).toBe(i);
          expect(fichaEn({ x: f.x, y: f.y + f.radio * 1.01 }, m)).toBeNull();
        }
        expect(fichaEn(centro(m.confirmar), m)).toBeNull();
      }
    }
    expect(fichaEn({ x: 0, y: 0 }, disponerMano({ ancho: 0, alto: 0 }, 3))).toBeNull();
  });

  it('cada botón acierta en su centro y en ningún otro', () => {
    for (const [ancho, alto] of VENTANAS) {
      const p = disponerPantalla({ ancho, alto }, 5, 3);
      const comprobadores = [
        (q: { x: number; y: number }) => botonConfirmarEn(q, p.mano),
        (q: { x: number; y: number }) => botonDeshacerEn(q, p.mano),
        (q: { x: number; y: number }) => botonRepetirEn(q, p.mano),
        (q: { x: number; y: number }) => botonAyudaEn(q, p.indicadores),
        (q: { x: number; y: number }) => botonRitmoEn(q, p.indicadores),
      ];
      const rects = [p.mano.confirmar, p.mano.deshacer, p.mano.repetir, p.indicadores.ayuda, p.indicadores.ritmo];
      for (const [i, r] of rects.entries()) {
        for (const [j, en] of comprobadores.entries()) expect(en(centro(r))).toBe(i === j);
      }
      expect(botonConfirmarEn({ x: -1, y: -1 }, p.mano)).toBe(false);
    }
  });
});

describe('indicadores', () => {
  it('las fichas de tiradas caben en su área, centradas y sin solaparse', () => {
    for (const [ancho, alto] of VENTANAS) {
      const area = disponerIndicadores({ ancho, alto }).tiradas;
      for (let n = 1; n <= 10; n++) {
        const fichas = disponerFichasTiradas(area, n);
        expect(fichas).toHaveLength(n);
        for (const f of fichas) {
          expect(f.radio).toBeGreaterThan(0);
          expect(dentroDe(cajaFicha(f), area)).toBe(true);
        }
        for (const [i, a] of fichas.entries()) {
          const b = fichas[i + 1];
          if (b !== undefined) expect(b.x - a.x).toBeGreaterThanOrEqual(2 * a.radio - EPS);
        }
        const medio = ((fichas[0]?.x ?? 0) + (fichas.at(-1)?.x ?? 0)) / 2;
        expect(medio).toBeCloseTo(area.x + area.ancho / 2, 6);
      }
      expect(disponerFichasTiradas(area, 0)).toEqual([]);
    }
  });

  it('en horizontal la barra del medidor no pasa del ancho de la zona del tablero', () => {
    const v: Ventana = { ancho: 1280, alto: 720 };
    const { barra } = disponerIndicadores(v);
    const { tablero } = disponer(v.ancho, v.alto, 4);
    expect(barra.x + barra.ancho).toBeLessThanOrEqual(disponerMano(v, 3).banda.x + EPS);
    expect(barra.x).toBeLessThanOrEqual(tablero.x);
  });
});

/** Comprueba una columna de panel: piezas en orden, dentro del velo y sin solaparse. */
function comprobarColumna(velo: Rect, piezas: readonly Rect[], ventana: Rect): void {
  expect(dentroDe(velo, ventana)).toBe(true);
  for (const r of piezas) {
    expect(finito(r)).toBe(true);
    expect(r.alto).toBeGreaterThan(0);
    expect(r.ancho).toBeGreaterThan(0);
    expect(dentroDe(r, velo)).toBe(true);
  }
  for (const [i, a] of piezas.entries()) {
    const b = piezas[i + 1];
    if (b !== undefined) expect(b.y).toBeGreaterThanOrEqual(a.y + a.alto - EPS);
  }
}

/** Las líneas más largas de un fin de partida. */
const LINEAS_FIN = [
  'Ronda 3 de 8: 12.345 / 20.000',
  'Rondas superadas: 2 de 8',
  'Puntos acumulados: 123.456 · mayor avalancha: 23 derrumbes',
  'Sesión: 12 partidas · mejor ronda 5 de 8',
] as const;

describe('paneles', () => {
  for (const [ancho, alto] of VENTANAS) {
    const ventana: Rect = { x: 0, y: 0, ancho, alto };
    it(`ventana ${ancho}×${alto}: fin de ronda, con y sin el botón de repetir`, () => {
      const con = disponerFinDeRonda({ ancho, alto }, { conRepetir: true, conPista: false, lineas: LINEAS_FIN });
      // En vertical, Repetir va bajo Continuar; en horizontal, a su izquierda en la misma fila.
      const orden = orientacionDe({ ancho, alto }) === 'vertical' ? [con.boton, con.repetir] : [con.boton];
      comprobarColumna(con.velo, [con.titulo, ...con.lineas, ...orden], ventana);
      expect(con.pista.alto).toBe(0);
      const todas = [con.titulo, ...con.lineas, con.boton, con.repetir];
      for (const r of todas) expect(dentroDe(r, con.velo)).toBe(true);
      for (const [i, a] of todas.entries()) for (const b of todas.slice(i + 1)) expect(solapan(a, b)).toBe(false);
      const sin = disponerFinDeRonda({ ancho, alto });
      comprobarColumna(sin.velo, [sin.titulo, ...sin.lineas, sin.boton, sin.pista], ventana);
      expect(sin.repetir.ancho * sin.repetir.alto).toBe(0);
      expect(botonRepetirFinEn(centro(con.repetir), con)).toBe(true);
      expect(botonContinuarEn(centro(con.repetir), con)).toBe(false);
      expect(botonContinuarEn(centro(con.boton), con)).toBe(true);
      expect(botonRepetirFinEn(centro(sin.boton), sin)).toBe(false);
      // El velo tapa el tablero y la mano, pero no los indicadores.
      const p = disponerPantalla({ ancho, alto }, 5, 3);
      expect(dentroDe(p.tablero.tablero, con.velo)).toBe(true);
      expect(dentroDe(p.mano.confirmar, con.velo)).toBe(true);
      expect(solapan(con.velo, p.indicadores.barra)).toBe(false);
      if (grande([ancho, alto])) {
        expect(con.texto).toBeGreaterThanOrEqual(textoMinimo - EPS);
        for (const b of [con.boton, con.repetir]) expect(b.alto).toBeGreaterThanOrEqual(toqueMinimo - EPS);
      }
    });

    it(`ventana ${ancho}×${alto}: partida guardada`, () => {
      const d = disponerReanudar({ ancho, alto });
      const orden = orientacionDe({ ancho, alto }) === 'vertical' ? [d.continuar, d.nueva] : [d.continuar];
      comprobarColumna(d.velo, [d.titulo, ...d.lineas, ...orden], ventana);
      expect(solapan(d.continuar, d.nueva)).toBe(false);
      expect(dentroDe(d.nueva, d.velo)).toBe(true);
      expect(botonReanudarEn(centro(d.continuar), d)).toBe('continuar');
      expect(botonReanudarEn(centro(d.nueva), d)).toBe('nueva');
      expect(botonReanudarEn(centro(d.titulo), d)).toBeNull();
      if (grande([ancho, alto])) {
        expect(d.texto).toBeGreaterThanOrEqual(textoMinimo - EPS);
        for (const b of [d.continuar, d.nueva]) expect(b.alto).toBeGreaterThanOrEqual(toqueMinimo - EPS);
      }
    });

    it(`ventana ${ancho}×${alto}: ayuda, con las frases de la ronda 1 en teclado y en táctil`, () => {
      for (const entrada of ['teclado', 'tactil'] as const) {
        const textos = describirAyuda(CONFIG_INICIAL, entrada);
        const d = disponerAyuda({ ancho, alto }, textos);
        expect(d.lineas).toHaveLength(textos.lineas.length);
        expect(d.velo).toEqual(ventana);
        comprobarColumna(d.velo, [d.titulo, ...d.lineas, d.cierre], ventana);
        // Cada frase cabe en su fila con el tamaño del panel.
        for (const [i, frase] of textos.lineas.entries()) {
          const r = d.lineas[i];
          if (r === undefined) throw new Error('falta la fila');
          expect(tamanoTexto(frase, r.ancho, r.alto + EPS, d.texto)).toBeCloseTo(d.texto, 9);
        }
      }
    });
  }

  it('en un móvil en vertical (375×667 o mayor) la ayuda no baja del texto mínimo', () => {
    for (const v of [{ ancho: 375, alto: 667 }, { ancho: 375, alto: 812 }, { ancho: 812, alto: 375 }]) {
      expect(disponerAyuda(v, describirAyuda(CONFIG_INICIAL, 'tactil')).texto).toBeGreaterThanOrEqual(textoMinimo - EPS);
    }
  });

  it('una ventana degenerada da tamaños 0, nunca NaN', () => {
    const vacia = { ancho: 0, alto: 0 };
    const ayuda = disponerAyuda(vacia, describirAyuda(CONFIG_INICIAL));
    for (const r of [ayuda.titulo, ...ayuda.lineas, ayuda.cierre]) expect(finito(r)).toBe(true);
    expect(Number.isFinite(ayuda.texto)).toBe(true);
    const fin = disponerFinDeRonda(vacia, { conRepetir: true });
    for (const r of [fin.titulo, ...fin.lineas, fin.boton, fin.repetir, fin.pista]) expect(finito(r)).toBe(true);
    const reanudar = disponerReanudar(vacia);
    for (const r of [reanudar.titulo, ...reanudar.lineas, reanudar.continuar, reanudar.nueva]) expect(finito(r)).toBe(true);
  });
});

describe('botón del sonido', () => {
  const solapan = (a: { x: number; y: number; ancho: number; alto: number }, b: typeof a): boolean =>
    a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
  it.each(VENTANAS)('ventana %i×%i: cuadrado, dentro de la ventana y sin tapar el ritmo, la ayuda ni la etiqueta', (ancho, alto) => {
    const d = disponerIndicadores({ ancho, alto });
    expect(d.sonido.ancho).toBe(d.sonido.alto);
    expect(d.sonido.x).toBeGreaterThanOrEqual(0);
    expect(d.sonido.x + d.sonido.ancho).toBeLessThanOrEqual(ancho);
    for (const otro of [d.ritmo, d.ayuda, d.etiqueta]) expect(solapan(d.sonido, otro)).toBe(false);
  });
});
