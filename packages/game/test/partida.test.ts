import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CONFIG_INICIAL, CURVA_PARTIDA, serializar, validarEstado } from '@pila/core';
import type { CurvaPartida } from '@pila/core';
import {
  configDeRondaActual,
  configSiguiente,
  crearPartida,
  partidaTerminada,
  resumenPartida,
  semillaDeRonda,
  siguienteRonda,
  terminarRonda,
} from '../src/partida.ts';
import type { EstadoPartida } from '../src/partida.ts';
import type { RegistroRonda } from '../src/registro.ts';
import { empezarJuego, rondaDePartida, rondaJuegoDePartida } from '../src/rondas.ts';

function partida(semilla = 7, ronda = 1): EstadoPartida {
  const p = crearPartida(semilla, ronda);
  if (!p.ok) throw new Error('ronda fuera de la curva');
  return p.valor;
}

/** Juega la partida con una secuencia de resultados, como haría el flujo: terminar y, si se puede, seguir. */
function jugarResultados(p0: EstadoPartida, resultados: readonly ('ganada' | 'perdida')[]): EstadoPartida[] {
  const estados: EstadoPartida[] = [];
  let p = p0;
  for (const r of resultados) {
    p = terminarRonda(p, r);
    estados.push(p);
    if (p.fase !== 'rondaGanada') break;
    p = siguienteRonda(p);
  }
  return estados;
}

describe('crearPartida', () => {
  it('empieza en la ronda 1, jugando, con el número de rondas de la curva', () => {
    expect(partida(7)).toEqual({ semilla: 7, ronda: 1, rondas: 8, fase: 'jugando', poderes: [] });
  });

  it.each([1, 4, 8])('puede empezar en la ronda %i (?ronda=)', (n) => {
    expect(partida(7, n)).toMatchObject({ ronda: n, fase: 'jugando' });
  });

  it.each([0, 9, 2.5, -1, Number.NaN])('una ronda inicial %d fuera de la curva da un error tipado', (n) => {
    expect(crearPartida(7, n)).toEqual({ ok: false, error: { tipo: 'RondaFueraDeCurva', ronda: n, rondas: 8 } });
  });

  it('lee el número de rondas de la curva, sin suponer 8', () => {
    const corta: CurvaPartida = { rondas: [CONFIG_INICIAL, { ...CONFIG_INICIAL, lado: 4 }] };
    const p = crearPartida(1, 1, corta);
    if (!p.ok) throw new Error('rechazada');
    expect(p.valor.rondas).toBe(2);
    expect(jugarResultados(p.valor, ['ganada', 'ganada']).map((e) => e.fase)).toEqual(['rondaGanada', 'ganada']);
  });
});

describe('transiciones', () => {
  it.each([1, 2, 3, 4, 5, 6, 7])('ganar la ronda %i lleva a rondaGanada y después a la siguiente', (n) => {
    const ganada = terminarRonda(partida(7, n), 'ganada');
    expect(ganada).toMatchObject({ ronda: n, fase: 'rondaGanada' });
    expect(partidaTerminada(ganada)).toBe(false);
    expect(siguienteRonda(ganada)).toMatchObject({ ronda: n + 1, fase: 'jugando' });
  });

  it('ganar la ronda 8 gana la partida y no hay ronda siguiente', () => {
    const ganada = terminarRonda(partida(7, 8), 'ganada');
    expect(ganada).toMatchObject({ ronda: 8, fase: 'ganada' });
    expect(partidaTerminada(ganada)).toBe(true);
    expect(siguienteRonda(ganada)).toBe(ganada);
    expect(configSiguiente(ganada)).toBeNull();
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('perder la ronda %i termina la partida, perdida, sin ronda siguiente', (n) => {
    const perdida = terminarRonda(partida(7, n), 'perdida');
    expect(perdida).toMatchObject({ ronda: n, fase: 'perdida' });
    expect(partidaTerminada(perdida)).toBe(true);
    expect(siguienteRonda(perdida)).toBe(perdida);
  });

  it('una partida entera ganada recorre las 8 rondas con los lados 3, 4, 5, 6, 6, 6, 6 y 6', () => {
    const estados = jugarResultados(partida(), Array<'ganada'>(8).fill('ganada'));
    expect(estados.map((e) => e.fase)).toEqual([...Array<string>(7).fill('rondaGanada'), 'ganada']);
    const lados = estados.map((e) => {
      const c = configDeRondaActual(e);
      return c.ok ? c.valor.lado : 0;
    });
    expect(lados).toEqual([3, 4, 5, 6, 6, 6, 6, 6]);
  });

  it('fuera de su fase, terminar y seguir no cambian nada', () => {
    const jugando = partida();
    expect(siguienteRonda(jugando)).toBe(jugando);
    const ganada = terminarRonda(jugando, 'ganada');
    expect(terminarRonda(ganada, 'perdida')).toBe(ganada);
    const perdida = terminarRonda(jugando, 'perdida');
    expect(terminarRonda(perdida, 'ganada')).toBe(perdida);
  });

  it('propiedad: con cualquier secuencia de resultados, la partida acaba en la primera derrota o tras ganar la 8', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<'ganada' | 'perdida'>('ganada', 'perdida'), { minLength: 1, maxLength: 12 }), fc.integer({ min: 1, max: 8 }), (resultados, inicio) => {
        const estados = jugarResultados(partida(1, inicio), resultados);
        const ultimo = estados.at(-1);
        const primeraDerrota = resultados.indexOf('perdida');
        const hastaLaOcho = 8 - inicio + 1;
        if (primeraDerrota !== -1 && primeraDerrota < hastaLaOcho) {
          expect(estados).toHaveLength(primeraDerrota + 1);
          expect(ultimo?.fase).toBe('perdida');
        } else if (resultados.length >= hastaLaOcho) {
          expect(estados).toHaveLength(hastaLaOcho);
          expect(ultimo).toMatchObject({ ronda: 8, fase: 'ganada' });
        } else {
          expect(ultimo?.fase).toBe('rondaGanada');
        }
        // Las rondas avanzan de una en una desde la inicial.
        expect(estados.map((e) => e.ronda)).toEqual(estados.map((_, i) => inicio + i));
      }),
    );
  });
});

describe('semillaDeRonda', () => {
  it('es determinista', () => {
    expect(semillaDeRonda(2026, 3)).toBe(semillaDeRonda(2026, 3));
    fc.assert(fc.property(fc.nat({ max: 0xffffffff }), fc.integer({ min: 1, max: 8 }), (s, r) => semillaDeRonda(s, r) === semillaDeRonda(s, r)));
  });

  it('propiedad: es un entero de 32 bits y distinto en cada ronda de una misma partida', () => {
    fc.assert(
      fc.property(fc.nat({ max: 0xffffffff }), (s) => {
        const semillas = CURVA_PARTIDA.rondas.map((_, i) => semillaDeRonda(s, i + 1));
        expect(new Set(semillas).size).toBe(semillas.length);
        for (const x of semillas) {
          expect(Number.isInteger(x)).toBe(true);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(0xffffffff);
        }
      }),
    );
  });

  it('partidas con semillas cercanas no comparten semillas de ronda', () => {
    const vistas = new Set<number>();
    for (let s = 0; s < 500; s++) for (let r = 1; r <= 8; r++) vistas.add(semillaDeRonda(s, r));
    expect(vistas.size).toBe(500 * 8);
  });

  it('valores fijados, para que no cambien sin querer (cambiarían todas las partidas guardadas por semilla)', () => {
    expect([1, 2, 3].map((r) => semillaDeRonda(0, r))).toEqual([2462723854, 1020716019, 454327756]);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((r) => semillaDeRonda(2026, r))).toEqual([
      3705979955, 956177921, 506830889, 917415618, 998817322, 864928943, 3045376938, 3099949311,
    ]);
    // Ninguna ronda reutiliza la semilla de la partida.
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((r) => semillaDeRonda(2026, r))).not.toContain(2026);
  });
});

describe('las rondas de la partida', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('la ronda %i usa la configuración de la curva y la semilla derivada', (n) => {
    const p = partida(2026, n);
    const r = rondaJuegoDePartida(p);
    if (!r.ok) throw new Error(r.error.motivo);
    expect(r.valor.ui.estado.config).toEqual(CURVA_PARTIDA.rondas[n - 1]);
    expect(r.valor.semilla).toBe(semillaDeRonda(2026, n));
    expect(r.valor.partida).toBe(p);
    expect(validarEstado(r.valor.ui.estado).ok).toBe(true);
  });

  it('rondas distintas de la misma partida dan rejillas iniciales distintas (no comparten semilla)', () => {
    const p = partida(5, 4);
    const a = rondaDePartida(p);
    const b = rondaDePartida({ ...p, ronda: 5 });
    if (!a.ok || !b.ok) throw new Error('rechazada');
    expect(serializar(a.valor.estado)).not.toBe(serializar(b.valor.estado));
  });

  it('empezarJuego: partida desde la ronda pedida, o ronda suelta de práctica con la semilla tal cual', () => {
    const enPartida = empezarJuego({ tipo: 'partida', ronda: 3 }, 99);
    expect(enPartida.ok && enPartida.valor.partida).toEqual({ semilla: 99, ronda: 3, rondas: 8, fase: 'jugando', poderes: [] });
    expect(enPartida.ok && enPartida.valor.ui.estado.config.lado).toBe(5);
    const practica = empezarJuego({ tipo: 'practica', lado: 6 }, 99);
    expect(practica.ok && practica.valor.partida).toBeNull();
    expect(practica.ok && practica.valor.semilla).toBe(99);
    expect(practica.ok && practica.valor.ui.estado.config).toEqual({ ...CONFIG_INICIAL, lado: 6 });
  });

  it('empezarJuego con una ronda fuera de la curva o una semilla inválida da un error, sin lanzar', () => {
    expect(empezarJuego({ tipo: 'partida', ronda: 9 }, 1)).toMatchObject({ ok: false, error: { campo: 'ronda' } });
    for (const s of [-1, 1.5, 4294967296, Number.NaN]) {
      expect(empezarJuego({ tipo: 'partida', ronda: 1 }, s)).toMatchObject({ ok: false, error: { campo: 'semilla' } });
      expect(empezarJuego({ tipo: 'practica', lado: 3 }, s)).toMatchObject({ ok: false, error: { campo: 'semilla' } });
    }
  });
});

describe('resumenPartida', () => {
  const registro = (ronda: number, resultado: 'ganada' | 'perdida', puntos: number, avalanchaMax: number): RegistroRonda => ({
    version: 3,
    sesion: 's',
    jugador: null,
    indice: ronda,
    semilla: ronda,
    lado: 3,
    resultado,
    puntos,
    meta: 5000,
    tiradasUsadas: 5,
    tiradasTotales: 5,
    oleadasMax: 2,
    avalanchaMax,
    deshacer: 0,
    duracionMs: 0,
    pidioOtra: false,
    fecha: '',
    partida: 1,
    rondaPartida: ronda,
    modo: 'partida',
    repeticiones: 0,
    ayudaAbierta: 0,
  });

  it('rondas superadas, ronda alcanzada, puntos acumulados y mayor avalancha', () => {
    const registros = [registro(1, 'ganada', 5_100, 7), registro(2, 'ganada', 4_700, 19), registro(3, 'perdida', 3_000, 12)];
    expect(resumenPartida(registros)).toEqual({ rondasSuperadas: 2, rondaAlcanzada: 3, puntosAcumulados: 12_800, avalanchaMax: 19 });
  });

  it('sin registros, todo a cero', () => {
    expect(resumenPartida([])).toEqual({ rondasSuperadas: 0, rondaAlcanzada: 0, puntosAcumulados: 0, avalanchaMax: 0 });
  });

  it('una partida ganada entera supera las 8 rondas', () => {
    const registros = [1, 2, 3, 4, 5, 6, 7, 8].map((r) => registro(r, 'ganada', 5_000, r));
    expect(resumenPartida(registros)).toMatchObject({ rondasSuperadas: 8, rondaAlcanzada: 8, avalanchaMax: 8 });
  });
});
