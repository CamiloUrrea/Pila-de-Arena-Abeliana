import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { serializar } from '@pila/core';
import type { Estado } from '@pila/core';
import { MODO_NORMAL, construirCascada, muestrear } from '../src/cascada.ts';
import { iniciarControlador } from '../src/controlador.ts';
import type { EstadoInterfaz } from '../src/controlador.ts';
import { FASES_FLUJO } from '../src/flujo.ts';
import { crearJuego } from '../src/juego.ts';
import type { Almacen } from '../src/almacenamiento.ts';
import { CASCADA, REPETICION } from '../src/parametros.ts';
import { crearPreferencias } from '../src/preferencias.ts';
import {
  avanzarRepeticion,
  cancelarRepeticion,
  empezarRepeticion,
  repeticionDisponible,
  terminarRepeticion,
  ultimaCascada,
} from '../src/repeticion.ts';
import type { Repeticion, UltimaCascada } from '../src/repeticion.ts';
import { TEMA } from '../src/tema.ts';
import { TEXTOS, lineaInformacion } from '../src/textos.ts';
import { jugar } from './bot.ts';
import type { Tirada } from './bot.ts';

const congelar = <T>(valor: T): T => {
  if (typeof valor === 'object' && valor !== null) {
    for (const v of Object.values(valor)) congelar(v);
    Object.freeze(valor);
  }
  return valor;
};

/** Lo que muestra la escena justo antes de confirmar (la mano colocada) y el estado real tras la tirada. */
function vistas(t: Tirada): { antes: EstadoInterfaz; real: EstadoInterfaz } {
  return { antes: congelar({ estado: t.antes, seleccionado: null }), real: congelar(iniciarControlador(t.despues)) };
}

function repeticionDe(ultima: UltimaCascada, real: EstadoInterfaz): Repeticion {
  const r = empezarRepeticion(ultima, real);
  if (!r.ok) throw new Error(r.error.motivo);
  return r.valor;
}

const arbPartida = fc.record({
  lado: fc.constantFrom(3, 4, 5, 6),
  semilla: fc.nat({ max: 0xffffffff }),
  semillaBot: fc.nat({ max: 0xffffffff }),
});

describe('repetición de la última cascada: solo visual', () => {
  it('propiedad: al terminar o cancelar se vuelve exactamente al estado real, sin tocarlo, en cualquier instante', () => {
    fc.assert(
      fc.property(arbPartida, fc.array(fc.integer({ min: 1, max: 900 }), { minLength: 1, maxLength: 12 }), fc.boolean(), ({ lado, semilla, semillaBot }, pasos, cancelar) => {
        for (const t of jugar(lado, semilla, semillaBot, 6)) {
          const { antes, real } = vistas(t);
          const copiaReal = serializar(real.estado);
          const ultima = ultimaCascada(antes, t.eventos);
          expect(ultima === null).toBe(!t.eventos.some((e) => e.tipo === 'OleadaIniciada'));
          if (ultima === null) continue;
          let r = repeticionDe(ultima, real);
          for (const dt of pasos) r = avanzarRepeticion(r, dt, 1);
          if (cancelar) r = cancelarRepeticion(r);
          else while (!r.rep.terminado) r = avanzarRepeticion(r, 1000, 4);
          // Al acabar, la escena vuelve a mostrar el mismo objeto real, intacto.
          expect(terminarRepeticion(r)).toBe(real);
          expect(serializar(real.estado)).toBe(copiaReal);
          // Lo que se veía al final de la repetición es la misma rejilla y los mismos puntos que la tirada real.
          const fin = muestrear(r.rep.cascada, r.rep.cascada.duracionTotal);
          expect(fin.celdas).toEqual(real.estado.celdas);
          expect(t.antes.puntos + fin.puntosTirada).toBe(real.estado.puntos);
        }
      }),
      { numRuns: 60 },
    );
  });

  it('propiedad: empieza en lo visible antes de confirmar, va narrada y a cámara lenta (cada paso dura 1 / 0,5 veces más)', () => {
    fc.assert(
      fc.property(arbPartida, ({ lado, semilla, semillaBot }) => {
        for (const t of jugar(lado, semilla, semillaBot, 6)) {
          const { antes, real } = vistas(t);
          const ultima = ultimaCascada(antes, t.eventos);
          if (ultima === null) continue;
          const r = repeticionDe(ultima, real);
          expect(r.antes).toBe(antes);
          expect(muestrear(r.rep.cascada, 0).celdas).toEqual(t.antes.celdas);
          expect(r.rep.cascada.narrada).toBe(true);
          expect(r.rep.cascada.narraciones.length).toBeGreaterThan(0);
          expect(r.rep.cascada.factorRitmo).toBe(REPETICION.factorRitmo);
          const { lado: l, umbral, multiplicadorPorOleada } = t.antes.config;
          const normal = construirCascada(t.antes.celdas, t.eventos, l, umbral, multiplicadorPorOleada, TEMA, CASCADA, MODO_NORMAL);
          if (!normal.ok) throw new Error('cascada inválida');
          expect(r.rep.cascada.pasos.map((p) => p.duracion)).toEqual(normal.valor.pasos.map((p) => expect.closeTo(p.duracion / REPETICION.factorRitmo, 6)));
        }
      }),
      { numRuns: 30 },
    );
  });

  it('el factor de la repetición es 0,5 y se combina con el ritmo del reloj (y el ×4 de Espacio) sin cambiar lo que se ve', () => {
    expect(REPETICION.factorRitmo).toBe(0.5);
    const t = jugar(4, 2026, 3, 10).find((x) => x.eventos.some((e) => e.tipo === 'OleadaIniciada'));
    if (t === undefined) throw new Error('sin cascadas');
    const { antes, real } = vistas(t);
    const ultima = ultimaCascada(antes, t.eventos);
    if (ultima === null) throw new Error('sin cascada');
    const r = repeticionDe(ultima, real);
    const lento = avanzarRepeticion(r, 400, 1);
    const rapido = avanzarRepeticion(r, 100, 4);
    expect(rapido.rep.tMs).toBe(lento.rep.tMs);
  });

  it('no se puede repetir una tirada sin explosiones', () => {
    const t = jugar(3, 1, 1, 20).find((x) => !x.eventos.some((e) => e.tipo === 'OleadaIniciada'));
    if (t === undefined) return;
    expect(ultimaCascada(vistas(t).antes, t.eventos)).toBeNull();
  });
});

describe('disponibilidad de R', () => {
  const t = jugar(4, 77, 2, 10).find((x) => x.eventos.some((e) => e.tipo === 'OleadaIniciada'));
  const ultima = t === undefined ? null : ultimaCascada(vistas(t).antes, t.eventos);

  it('hay una cascada para probar', () => {
    expect(ultima).not.toBeNull();
  });

  it('con una última cascada: al jugar y en todos los fines; no durante una cascada, otra repetición ni con la ayuda', () => {
    const esperado: Record<(typeof FASES_FLUJO)[number], boolean> = {
      jugando: true,
      animando: false,
      fin: true,
      rondaGanada: true,
      partidaPerdida: true,
      partidaGanada: true,
      ayuda: false,
      repeticion: false,
      reanudar: false,
    };
    for (const fase of FASES_FLUJO) expect(repeticionDisponible(fase, ultima)).toBe(esperado[fase]);
  });

  it('sin última cascada (primera tirada, tras confirmar o en una ronda nueva), en ninguna fase', () => {
    for (const fase of FASES_FLUJO) expect(repeticionDisponible(fase, null)).toBe(false);
  });
});

describe('aviso de R en la línea de información', () => {
  const base = { mensaje: null, descripcion: 'Mano completa: confirma la tirada', factorAcelerar: '×4' };

  it('solo con la línea libre: no durante una cascada (ni narrada ni con «Resolviendo…») ni con un mensaje', () => {
    expect(lineaInformacion({ ...base, animando: false, narrada: false, repetible: true })).toBe(
      `Mano completa: confirma la tirada · ${TEXTOS.pistaRepetir}`,
    );
    expect(TEXTOS.pistaRepetir).toBe('R: ver otra vez la última cascada');
    expect(lineaInformacion({ ...base, animando: false, narrada: false, repetible: false })).toBe('Mano completa: confirma la tirada');
    expect(lineaInformacion({ ...base, animando: true, narrada: false, repetible: true })).toBe(TEXTOS.resolviendoConPista('×4'));
    expect(lineaInformacion({ ...base, animando: true, narrada: true, repetible: true })).toBe('');
    expect(lineaInformacion({ ...base, mensaje: 'Error', animando: false, narrada: false, repetible: true })).toBe('Error');
  });
});

/** Almacén falso en memoria. */
function almacenFalso(): Almacen & { datos: Record<string, string> } {
  const datos: Record<string, string> = {};
  return { datos, getItem: (k) => datos[k] ?? null, setItem: (k, v) => void (datos[k] = v), removeItem: (k) => void Reflect.deleteProperty(datos, k) };
}

/** Controlador del juego con dobles y un reloj que se mueve a mano. */
function juegoDePrueba() {
  const almacen = almacenFalso();
  let reloj = 0;
  const llamadas: string[] = [];
  const r = crearJuego({
    parametros: { semilla: 5, modo: { tipo: 'partida', ronda: 1 }, ritmo: 1, jugador: null, temblor: true, guia: null },
    sesion: 'cafe0002',
    almacen,
    escena: {
      mostrarRonda: () => llamadas.push('mostrarRonda'),
      fijarSesion: () => llamadas.push('fijarSesion'),
      mostrarMensaje: () => llamadas.push('mostrarMensaje'),
      abrirAyuda: () => llamadas.push('abrirAyuda'),
      ofrecerReanudar: () => llamadas.push('ofrecerReanudar'),
    },
    entorno: {
      ahoraMs: () => reloj,
      fechaIso: () => '2026-10-09T00:00:00.000Z',
      fechaLocal: () => '2026-12-16',
      semillaAleatoria: () => 9,
      cambiarSemilla: () => undefined,
      copiar: () => Promise.resolve({ ok: true, valor: undefined }),
    },
  });
  if (!r.ok) throw new Error('juego rechazado');
  r.valor.iniciar();
  const terminar = (resultado: 'ganada' | 'perdida'): void => {
    const estado: Estado = { ...r.valor.actual().ui.estado, fase: resultado, puntos: resultado === 'ganada' ? 99_999 : 0 };
    r.valor.alFinDeRonda(estado);
  };
  return { juego: r.valor, almacen, llamadas, terminar, avanzarReloj: (ms: number) => void (reloj += ms) };
}

describe('la repetición en el registro', () => {
  it('no cuenta en la duración de la ronda, no toca la ronda ni la guía, y cuenta en las repeticiones', () => {
    const j = juegoDePrueba();
    const guiaAntes = j.juego.guiaActiva();
    const vistasAntes = crearPreferencias(j.almacen).cascadasVistas();
    const actual = j.juego.actual();
    const llamadas = j.llamadas.length;
    j.avanzarReloj(10_000);
    j.juego.alRepetir();
    j.avanzarReloj(50_000);
    j.juego.alFinRepeticion();
    j.avanzarReloj(5_000);
    j.juego.alRepetir();
    j.avanzarReloj(20_000);
    j.juego.alFinRepeticion();
    // Ni el estado, ni la escena, ni la guía cambian.
    expect(j.juego.actual()).toBe(actual);
    expect(j.llamadas).toHaveLength(llamadas);
    expect(j.juego.guiaActiva()).toBe(guiaAntes);
    expect(crearPreferencias(j.almacen).cascadasVistas()).toBe(vistasAntes);
    j.terminar('perdida');
    const registro = j.juego.registros().at(-1);
    // 85 s de reloj, de los que 70 fueron repeticiones.
    expect(registro?.duracionMs).toBe(15_000);
    expect(registro?.repeticiones).toBe(2);
  });

  it('una repetición en la pantalla de fin cuenta en el registro de esa ronda, ya guardado; su tiempo no cambia la duración', () => {
    const j = juegoDePrueba();
    j.avanzarReloj(30_000);
    j.terminar('ganada');
    const duracion = j.juego.registros().at(-1)?.duracionMs;
    j.juego.alRepetir();
    j.avanzarReloj(40_000);
    j.juego.alFinRepeticion();
    const registro = j.juego.registros().at(-1);
    expect(registro?.repeticiones).toBe(1);
    expect(registro?.duracionMs).toBe(duracion);
    expect(JSON.parse(j.almacen.datos['pila-arena-abeliana:registro'] ?? '{}').registros.at(-1).repeticiones).toBe(1);
    // La ronda siguiente empieza con 0.
    j.juego.alContinuar('siguienteRonda');
    j.terminar('perdida');
    expect(j.juego.registros().at(-1)?.repeticiones).toBe(0);
  });

  it('las aperturas de la ayuda cuentan por ronda, incluida la automática de la primera visita y las del fin', () => {
    const j = juegoDePrueba();
    // La primera visita abre la ayuda sola: cuenta 1.
    expect(j.llamadas).toContain('abrirAyuda');
    j.juego.alAbrirAyuda();
    j.terminar('ganada');
    expect(j.juego.registros().at(-1)?.ayudaAbierta).toBe(2);
    j.juego.alAbrirAyuda();
    expect(j.juego.registros().at(-1)?.ayudaAbierta).toBe(3);
    j.juego.alContinuar('siguienteRonda');
    j.terminar('perdida');
    expect(j.juego.registros().at(-1)?.ayudaAbierta).toBe(0);
  });
});
