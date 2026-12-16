import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CONFIG_INICIAL } from '@pila/core';
import { CURVA_PARTIDA } from '../src/partida.ts';
import type { Config } from '@pila/core';
import { MODO_NORMAL, construirCascada, modoGuiado, muestrear, valorGranoFuera } from '../src/cascada.ts';
import type { Cascada, PasoOleada } from '../src/cascada.ts';
import { cajaPunto, disponer, disponerAyuda, disponerIndicadores, disponerNarracion, trayectoPunto } from '../src/disposicion.ts';
import { CASCADA, GUIA, guiaActiva, leerParametros } from '../src/parametros.ts';
import { CLAVE_AYUDA_VISTA, CLAVE_CASCADAS_VISTAS, crearPreferencias, leerContador } from '../src/preferencias.ts';
import type { Almacen } from '../src/almacenamiento.ts';
import { TEMA } from '../src/tema.ts';
import { describirAyuda, formatearPuntos, textosNarracion } from '../src/textos.ts';
import { jugar } from './bot.ts';
import type { Tirada } from './bot.ts';

describe('panel «Cómo se juega»', () => {
  it('con CONFIG_INICIAL: seis frases con los valores de la ronda 1', () => {
    expect(describirAyuda(CONFIG_INICIAL)).toEqual({
      titulo: 'Cómo se juega',
      lineas: [
        'Arrastra los 5 granos de tu mano a las celdas; con la mano completa, la tirada se confirma sola.',
        'Una celda con 4 granos o más explota: da 1 grano a cada una de sus 4 vecinas (arriba, abajo, izquierda y derecha).',
        'Los granos que caen fuera de la rejilla suman puntos: 1 cada uno en la primera oleada.',
        'Si una vecina llega a 4, explota en la oleada siguiente: ¡cadena! Cada oleada vale más: ×1, ×1,5, ×2…',
        'Ganas la ronda si al terminar una tirada llevas 50 puntos o más. Tienes 5 tiradas.',
        'Pulsa R para ver otra vez la última cascada, más despacio.',
      ],
      cierre: 'Intro, Escape o clic: cerrar · H o ?: volver a abrir',
    });
  });

  it('propiedad: cada número sale de la configuración (mano, umbral, multiplicador, meta y tiradas)', () => {
    fc.assert(
      fc.property(
        fc.record({
          tamanoMano: fc.integer({ min: 1, max: 12 }),
          umbral: fc.integer({ min: 2, max: 9 }),
          multiplicadorPorOleada: fc.integer({ min: 0, max: 300 }),
          meta: fc.integer({ min: 1, max: 99_999 }),
          tiradas: fc.integer({ min: 1, max: 20 }),
        }),
        (cambios) => {
          const config: Config = { ...CONFIG_INICIAL, ...cambios };
          const [mano, explota, puntos, cadena, meta] = describirAyuda(config).lineas;
          expect(mano).toContain(`Arrastra los ${cambios.tamanoMano} granos`);
          expect(explota).toContain(`con ${cambios.umbral} granos o más`);
          expect(puntos).toContain(`${formatearPuntos(valorGranoFuera(1, cambios.multiplicadorPorOleada))} cada uno`);
          const m = (k: number) => `×${formatearPuntos(valorGranoFuera(k, cambios.multiplicadorPorOleada))}`;
          expect(cadena).toContain(`llega a ${cambios.umbral}`);
          expect(cadena).toContain(`${m(1)}, ${m(2)}, ${m(3)}…`);
          expect(meta).toContain(`llevas ${formatearPuntos(cambios.meta)} puntos o más`);
          expect(meta).toContain(`Tienes ${cambios.tiradas} ${cambios.tiradas === 1 ? 'tirada' : 'tiradas'}`);
        },
      ),
    );
  });

  it.each(CURVA_PARTIDA.rondas.map((c, i) => [i + 1, c] as const))('ronda %i de la curva: la ayuda dice las vidas de la ronda', (_, config) => {
    expect(describirAyuda(config).lineas[0]).toContain(`${config.horda?.vidas ?? 0} vidas`);
  });

  it('sin horda (práctica clásica), la ayuda dice la meta', () => {
    expect(describirAyuda(CONFIG_INICIAL).lineas[4]).toContain(`${formatearPuntos(CONFIG_INICIAL.meta)} puntos`);
  });
});

describe('frases de la narración', () => {
  it('salen del umbral y del multiplicador de la configuración', () => {
    const t = textosNarracion(4, 50);
    expect(t.explotan).toBe('Estas celdas tienen 4 granos o más: van a explotar');
    expect(t.reparten).toBe('Cada una da 1 grano a cada vecina');
    expect(t.puntos(1)).toBe('Los granos que salen del tablero suman puntos: +1 cada uno');
    expect(t.puntos(3)).toBe('Los granos que salen del tablero suman puntos: +2 cada uno');
    expect(t.cadena).toBe('Otra vez hay celdas con 4 o más: segunda oleada, ¡cadena! Ahora cada grano que sale vale ×1,5');
    const otra = textosNarracion(7, 25);
    expect(otra.explotan).toContain('7 granos o más');
    expect(otra.cadena).toContain('×1,25');
    expect(otra.puntos(2)).toContain('+1,25');
  });
});

function cascadaDe(t: Tirada, guiada: boolean): Cascada {
  const { lado, umbral, multiplicadorPorOleada } = t.antes.config;
  const r = construirCascada(t.antes.celdas, t.eventos, lado, umbral, multiplicadorPorOleada, TEMA, CASCADA, guiada ? modoGuiado() : MODO_NORMAL);
  if (!r.ok) throw new Error(`cascada inválida: ${r.error.motivo}`);
  return r.valor;
}

const oleadas = (c: Cascada): PasoOleada[] => c.pasos.filter((p): p is PasoOleada => p.tipo === 'oleada');
const arbPartida = fc.record({ lado: fc.constantFrom(3, 4, 5), semilla: fc.nat({ max: 0xffffffff }), semillaBot: fc.nat({ max: 0xffffffff }) });

describe('cascadas guiadas', () => {
  it('propiedad: el resultado final es el del núcleo, con la guía y sin ella', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6)) {
          for (const guiada of [true, false]) {
            const c = cascadaDe(t, guiada);
            expect(c.celdasFinales).toEqual(t.despues.celdas);
            expect(muestrear(c, c.duracionTotal).celdas).toEqual(t.despues.celdas);
            const resuelta = t.eventos.find((e) => e.tipo === 'TiradaResuelta');
            expect(muestrear(c, c.duracionTotal).puntosTirada).toBe(resuelta?.tipo === 'TiradaResuelta' ? resuelta.puntosGanados : 0);
          }
        }
      }),
      { numRuns: 40 },
    );
  });

  it('propiedad: con la guía, cada paso dura 1 / factorRitmo veces más y el total aumenta al menos en esa proporción', () => {
    const escala = 1 / GUIA.factorRitmo;
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6)) {
          const normal = cascadaDe(t, false);
          const guiada = cascadaDe(t, true);
          expect(guiada.pasos.map((p) => p.duracion)).toEqual(normal.pasos.map((p) => expect.closeTo(p.duracion * escala, 6)));
          const fin = (c: Cascada) => c.pasos.reduce((a, p) => Math.max(a, p.inicio + p.duracion), 0);
          expect(fin(guiada)).toBeCloseTo(fin(normal) * escala, 6);
          expect(guiada.duracionTotal).toBeGreaterThanOrEqual(normal.duracionTotal * escala - 1e-6);
        }
      }),
      { numRuns: 30 },
    );
  });

  it('propiedad: las frases salen en orden, una vez cada una y sin solaparse; sin guía no hay ninguna', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6)) {
          const sin = cascadaDe(t, false);
          expect(sin.narraciones).toEqual([]);
          for (const f of [0, 0.3, 0.6, 0.99]) expect(muestrear(sin, f * sin.duracionTotal).narracion).toBeNull();

          const c = cascadaDe(t, true);
          const textos = textosNarracion(t.antes.config.umbral, t.antes.config.multiplicadorPorOleada);
          const os = oleadas(c);
          const esperadas: string[] = [];
          if (os.length > 0) esperadas.push(textos.explotan, textos.reparten);
          const salida = os.flatMap((p) => p.salidas).sort((a, b) => a.llegada - b.llegada)[0];
          if (salida !== undefined) esperadas.push(textos.puntos(salida.k));
          if (os.length > 1) esperadas.push(textos.cadena);
          // Cada frase, una sola vez.
          expect([...c.narraciones.map((n) => n.texto)].sort()).toEqual([...esperadas].sort());
          expect(new Set(c.narraciones.map((n) => n.texto)).size).toBe(c.narraciones.length);
          // En orden y sin solaparse; cada una a la vista al menos el mínimo, y nunca antes de lo que cuenta.
          for (const [i, n] of c.narraciones.entries()) {
            expect(n.fin).toBeGreaterThan(n.inicio);
            const siguiente = c.narraciones[i + 1];
            if (siguiente !== undefined) {
              expect(siguiente.inicio).toBe(n.fin);
              expect(n.fin - n.inicio).toBeGreaterThanOrEqual(GUIA.narracionMinimaMs - 1e-9);
            }
          }
          const primera = os[0];
          if (primera !== undefined) {
            expect(c.narraciones[0]).toMatchObject({ inicio: primera.inicio, texto: textos.explotan });
            const derrumbe = primera.derrumbes[0];
            const reparten = c.narraciones.find((n) => n.texto === textos.reparten);
            expect(reparten?.inicio).toBeGreaterThanOrEqual((derrumbe?.inicio ?? 0) - 1e-9);
          }
          if (salida !== undefined) {
            expect(c.narraciones.find((n) => n.texto === textos.puntos(salida.k))?.inicio).toBeGreaterThanOrEqual(salida.llegada - 1e-9);
          }
          const segunda = os[1];
          if (segunda !== undefined) expect(c.narraciones.find((n) => n.texto === textos.cadena)?.inicio).toBeGreaterThanOrEqual(segunda.inicio - 1e-9);
          // El muestreo da la frase de cada intervalo, y ninguna al final.
          for (const n of c.narraciones) expect(muestrear(c, (n.inicio + n.fin) / 2).narracion).toBe(n.texto);
          expect(muestrear(c, c.duracionTotal).narracion).toBeNull();
        }
      }),
      { numRuns: 40 },
    );
  });

  it('una cascada sin oleadas (solo adiciones) no tiene narración aunque vaya guiada', () => {
    const r = construirCascada([[0, 0], [0, 0]], [{ tipo: 'AdicionAplicada', x: 0, y: 0, cantidad: 2 }], 2, 4, 50, TEMA, CASCADA, modoGuiado());
    expect(r.ok && r.valor.narraciones).toEqual([]);
    expect(r.ok && r.valor.narrada).toBe(true);
  });
});

describe('guiaActiva', () => {
  it(`sin ?guia=, guiada mientras se hayan visto menos de ${GUIA.cascadas} cascadas`, () => {
    expect([0, 1, 2, 3, 4, 100].map((n) => guiaActiva(null, n))).toEqual([true, true, true, false, false, false]);
    expect(GUIA).toEqual({ cascadas: 3, factorRitmo: 0.6, narracionMinimaMs: 1400, narracionFinalMs: 2200 });
  });

  it('?guia=1 la fuerza y ?guia=0 la quita, se hayan visto las que se hayan visto', () => {
    for (const n of [0, 2, 3, 50]) {
      expect(guiaActiva(true, n)).toBe(true);
      expect(guiaActiva(false, n)).toBe(false);
    }
  });

  it('?guia= se lee de la URL; un valor que no sea 0 ni 1 es un error en español', () => {
    const leer = (q: string) => leerParametros(q, () => 1);
    const guia = (q: string) => {
      const r = leer(q);
      return r.ok ? r.valor.guia : 'error';
    };
    expect(guia('')).toBeNull();
    expect(guia('?guia=1')).toBe(true);
    expect(guia('?guia=0')).toBe(false);
    for (const malo of ['', '2', 'si', 'true', ' 1']) {
      const r = leer(`?guia=${encodeURIComponent(malo)}`);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.errores.map((e) => e.campo)).toEqual(['guia']);
        expect(r.errores[0]?.mensaje).toBe(`La guía debe ser 0 (nunca) o 1 (siempre); se recibió «${malo}».`);
      }
    }
  });
});

/** Almacén falso en memoria. */
function almacenFalso(inicial: Record<string, string> = {}): Almacen & { datos: Record<string, string> } {
  const datos = { ...inicial };
  return { datos, getItem: (k) => datos[k] ?? null, setItem: (k, v) => void (datos[k] = v), removeItem: (k) => void Reflect.deleteProperty(datos, k) };
}

describe('preferencias', () => {
  it('se leen, se incrementan y se guardan cada una bajo su clave', () => {
    const almacen = almacenFalso({ [CLAVE_CASCADAS_VISTAS]: '2' });
    const p = crearPreferencias(almacen);
    expect(p.ayudaVista()).toBe(false);
    expect(p.cascadasVistas()).toBe(2);
    p.contarCascada();
    p.marcarAyudaVista();
    expect(p.cascadasVistas()).toBe(3);
    expect(p.ayudaVista()).toBe(true);
    expect(almacen.datos).toEqual({ [CLAVE_CASCADAS_VISTAS]: '3', [CLAVE_AYUDA_VISTA]: '1' });
    // Otra visita lo lee.
    const otra = crearPreferencias(almacen);
    expect([otra.ayudaVista(), otra.cascadasVistas()]).toEqual([true, 3]);
  });

  it('un valor corrupto cuenta como 0 y una bandera que no es «1» como no vista', () => {
    for (const malo of ['-1', '2.5', 'tres', '', '1e3', ' 4', '99999999999999999999']) expect(leerContador(malo)).toBe(0);
    expect(leerContador(null)).toBe(0);
    expect(leerContador('17')).toBe(17);
    const p = crearPreferencias(almacenFalso({ [CLAVE_CASCADAS_VISTAS]: 'basura', [CLAVE_AYUDA_VISTA]: 'sí' }));
    expect(p.cascadasVistas()).toBe(0);
    expect(p.ayudaVista()).toBe(false);
  });

  it('con un almacén roto no lanza y sigue en memoria', () => {
    const roto: Almacen = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    let p: ReturnType<typeof crearPreferencias> | undefined;
    expect(() => {
      p = crearPreferencias(roto);
      p.contarCascada();
      p.contarCascada();
      p.marcarAyudaVista();
    }).not.toThrow();
    expect(p?.cascadasVistas()).toBe(2);
    expect(p?.ayudaVista()).toBe(true);
  });
});

const solapan = (a: { x: number; y: number; ancho: number; alto: number }, b: { x: number; y: number; ancho: number; alto: number }) =>
  a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
const VENTANAS = [
  [1280, 720],
  [1920, 1080],
  [390, 844],
  [360, 640],
  [800, 600],
  [1024, 768],
  [2560, 1080],
  [600, 1000],
] as const;

describe('disposición de la ayuda y de la narración', () => {
  it.each(VENTANAS)('ventana %i×%i: la narración (y el aviso de R, en la misma línea) no toca el tablero ni la etiqueta, con lados 3 a 6', (ancho, alto) => {
    const narracion = disponerNarracion({ ancho, alto });
    expect(narracion.ancho).toBeGreaterThan(0);
    expect(narracion.alto).toBeGreaterThan(0);
    const { etiqueta } = disponerIndicadores({ ancho, alto });
    expect(solapan(narracion, etiqueta)).toBe(false);
    for (const lado of [3, 4, 5, 6]) expect(solapan(narracion, disponer(ancho, alto, lado).tablero)).toBe(false);
  });

  it.each(VENTANAS)('ventana %i×%i: los puntos viajeros, desde cualquier celda y a cualquier escala, no chocan con la etiqueta ni con la narración en todo su trayecto (lados 3 a 6)', (ancho, alto) => {
    const indicadores = disponerIndicadores({ ancho, alto });
    const narracion = disponerNarracion({ ancho, alto });
    for (const lado of [3, 4, 5, 6]) {
      const d = disponer(ancho, alto, lado);
      for (let y = 0; y < lado; y++) {
        for (let x = 0; x < lado; x++) {
          for (const escala of [1, TEMA.animacion.popups.escalaMaxima]) {
            for (let i = 0; i <= 50; i++) {
              const caja = cajaPunto(trayectoPunto(d, indicadores, { x, y }, escala, i / 50));
              expect(solapan(caja, indicadores.etiqueta)).toBe(false);
              expect(solapan(caja, narracion)).toBe(false);
            }
          }
        }
      }
    }
  });

  it('el punto viajero nace en el centro de su celda con el tamaño de su escala y llega al centro de la barra del medidor', () => {
    const d = disponer(1280, 720, 4);
    const indicadores = disponerIndicadores({ ancho: 1280, alto: 720 });
    const paso = d.celda + d.hueco;
    const inicio = trayectoPunto(d, indicadores, { x: 2, y: 3 }, 1.5, 0);
    expect(inicio.x).toBeCloseTo(d.tablero.x + d.celda / 2 + 2 * paso, 9);
    expect(inicio.y).toBeCloseTo(d.tablero.y + d.celda / 2 + 3 * paso, 9);
    expect(inicio.tamano).toBeCloseTo(d.celda * TEMA.animacion.popups.tamano * 1.5, 9);
    const fin = trayectoPunto(d, indicadores, { x: 2, y: 3 }, 1.5, 1);
    const b = indicadores.barra;
    expect(fin.x).toBeCloseTo(b.x + b.ancho / 2, 9);
    expect(fin.y).toBeCloseTo(b.y + b.alto / 2, 9);
    expect(fin.tamano).toBeCloseTo(b.alto * TEMA.animacion.popups.tamanoLlegada, 9);
    expect(trayectoPunto(d, indicadores, { x: 2, y: 3 }, 1.5, Number.NaN)).toEqual(inicio);
  });

  it.each(VENTANAS)('ventana %i×%i: el botón «?» es un cuadrado en la esquina superior derecha, sin tocar el ritmo', (ancho, alto) => {
    const d = disponerIndicadores({ ancho, alto });
    expect(d.ayuda.ancho).toBeGreaterThan(0);
    expect(d.ayuda.ancho).toBeCloseTo(d.ayuda.alto, 9);
    expect(solapan(d.ayuda, d.ritmo)).toBe(false);
    expect(d.ayuda.x).toBeGreaterThan(d.ritmo.x);
    expect(d.ayuda.y + d.ayuda.alto).toBeLessThanOrEqual(d.barra.y);
  });

  it.each(VENTANAS)('ventana %i×%i: el panel cabe en la banda central, con sus piezas en orden y sin solaparse', (ancho, alto) => {
    const d = disponerAyuda({ ancho, alto }, describirAyuda(CONFIG_INICIAL));
    const piezas = [d.titulo, ...d.lineas, d.cierre];
    expect(d.lineas).toHaveLength(describirAyuda(CONFIG_INICIAL).lineas.length);
    for (const r of piezas) {
      expect(r.alto).toBeGreaterThan(0);
      expect(r.y).toBeGreaterThanOrEqual(d.velo.y - 1e-9);
      expect(r.y + r.alto).toBeLessThanOrEqual(d.velo.y + d.velo.alto + 1e-9);
    }
    for (const [i, a] of piezas.entries()) for (const b of piezas.slice(i + 1)) expect(solapan(a, b)).toBe(false);
  });

  it('una ventana degenerada da tamaños 0, nunca NaN', () => {
    const d = disponerAyuda({ ancho: 0, alto: 0 }, describirAyuda(CONFIG_INICIAL));
    for (const r of [d.titulo, ...d.lineas, d.cierre]) expect(Number.isNaN(r.alto) || Number.isNaN(r.y)).toBe(false);
  });
});
