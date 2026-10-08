import { describe, expect, it } from 'vitest';
import { CONFIG_INICIAL, crearRonda } from '@pila/core';
import type { Estado, Fase } from '@pila/core';
import { FASES_FLUJO, accionContinuar, faseDeFlujo, interpretarAceptar, interpretarEspacio, permitida } from '../src/flujo.ts';
import type { AccionFlujo, FaseFlujo } from '../src/flujo.ts';
import type { EstadoPartida, FasePartida } from '../src/partida.ts';

function estadoEn(fase: Fase): Estado {
  const r = crearRonda(CONFIG_INICIAL, 1);
  if (!r.ok) throw new Error('configuración inválida');
  return { ...r.valor.estado, fase };
}

const partidaEn = (ronda: number, fase: FasePartida = 'jugando'): EstadoPartida => ({ semilla: 7, ronda, rondas: 8, fase });

describe('faseDeFlujo', () => {
  it.each<Fase>(['colocando', 'ganada', 'perdida'])('con una cascada en curso es animando, aunque la ronda esté en %s', (fase) => {
    expect(faseDeFlujo({ animando: true, estado: estadoEn(fase) })).toBe('animando');
    expect(faseDeFlujo({ animando: true, estado: estadoEn(fase), partida: partidaEn(8) })).toBe('animando');
  });

  it.each<[Fase, FaseFlujo]>([
    ['colocando', 'jugando'],
    ['ganada', 'fin'],
    ['perdida', 'fin'],
  ])('en modo práctica (sin partida), la ronda en %s es %s', (fase, esperada) => {
    expect(faseDeFlujo({ animando: false, estado: estadoEn(fase) })).toBe(esperada);
    expect(faseDeFlujo({ animando: false, estado: estadoEn(fase), partida: null })).toBe(esperada);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('en una partida, ronda %i: colocando es jugando y perder es partidaPerdida', (ronda) => {
    expect(faseDeFlujo({ animando: false, estado: estadoEn('colocando'), partida: partidaEn(ronda) })).toBe('jugando');
    expect(faseDeFlujo({ animando: false, estado: estadoEn('perdida'), partida: partidaEn(ronda) })).toBe('partidaPerdida');
    expect(faseDeFlujo({ animando: false, estado: estadoEn('perdida'), partida: partidaEn(ronda, 'perdida') })).toBe('partidaPerdida');
  });

  it.each([1, 2, 3, 4, 5, 6, 7])('ganar la ronda %i de 8 es rondaGanada', (ronda) => {
    expect(faseDeFlujo({ animando: false, estado: estadoEn('ganada'), partida: partidaEn(ronda) })).toBe('rondaGanada');
    expect(faseDeFlujo({ animando: false, estado: estadoEn('ganada'), partida: partidaEn(ronda, 'rondaGanada') })).toBe('rondaGanada');
  });

  it('ganar la ronda 8 de 8 es partidaGanada', () => {
    expect(faseDeFlujo({ animando: false, estado: estadoEn('ganada'), partida: partidaEn(8) })).toBe('partidaGanada');
    expect(faseDeFlujo({ animando: false, estado: estadoEn('ganada'), partida: partidaEn(8, 'ganada') })).toBe('partidaGanada');
  });
});

describe('permitida', () => {
  const ACCIONES: readonly AccionFlujo[] = [
    'seleccionar',
    'ciclar',
    'colocar',
    'deshacer',
    'confirmar',
    'ritmo',
    'saltar',
    'acelerar',
    'otraRonda',
    'siguienteRonda',
    'nuevaPartida',
    'copiar',
  ];

  const ninguna: Record<AccionFlujo, boolean> = {
    seleccionar: false,
    ciclar: false,
    colocar: false,
    deshacer: false,
    confirmar: false,
    ritmo: true,
    saltar: false,
    acelerar: false,
    otraRonda: false,
    siguienteRonda: false,
    nuevaPartida: false,
    copiar: true,
  };

  /** Tabla esperada, explícita: cada acción en cada fase. El ritmo y copiar valen siempre. */
  const TABLA: Readonly<Record<FaseFlujo, Readonly<Record<AccionFlujo, boolean>>>> = {
    jugando: { ...ninguna, seleccionar: true, ciclar: true, colocar: true, deshacer: true, confirmar: true },
    animando: { ...ninguna, saltar: true, acelerar: true },
    fin: { ...ninguna, otraRonda: true },
    rondaGanada: { ...ninguna, siguienteRonda: true },
    partidaPerdida: { ...ninguna, nuevaPartida: true },
    partidaGanada: { ...ninguna, nuevaPartida: true },
  };

  it('la tabla cubre todas las fases', () => {
    expect([...FASES_FLUJO].sort()).toEqual(Object.keys(TABLA).sort());
  });

  for (const fase of FASES_FLUJO) {
    it.each(ACCIONES.map((a) => [a]))(`en ${fase}, %s sigue la tabla`, (accion) => {
      expect(permitida(fase, accion)).toBe(TABLA[fase][accion]);
    });
  }

  it('la derrota nunca ofrece la ronda siguiente, ni la partida ganada tampoco', () => {
    expect(permitida('partidaPerdida', 'siguienteRonda')).toBe(false);
    expect(permitida('partidaGanada', 'siguienteRonda')).toBe(false);
    expect(accionContinuar('partidaPerdida')).toBe('nuevaPartida');
    for (const fase of FASES_FLUJO) {
      if (fase !== 'rondaGanada') expect(permitida(fase, 'siguienteRonda')).toBe(false);
    }
  });

  it('el ritmo y copiar el registro se aceptan en todas las fases', () => {
    expect(FASES_FLUJO.every((f) => permitida(f, 'ritmo'))).toBe(true);
    expect(FASES_FLUJO.every((f) => permitida(f, 'copiar'))).toBe(true);
  });
});

describe('continuar, Intro y Espacio', () => {
  it.each<[FaseFlujo, AccionFlujo | null]>([
    ['jugando', null],
    ['animando', null],
    ['fin', 'otraRonda'],
    ['rondaGanada', 'siguienteRonda'],
    ['partidaPerdida', 'nuevaPartida'],
    ['partidaGanada', 'nuevaPartida'],
  ])('continuar en %s es %s, que la fase permite', (fase, accion) => {
    expect(accionContinuar(fase)).toBe(accion);
    if (accion !== null) expect(permitida(fase, accion)).toBe(true);
  });

  it.each<[FaseFlujo, AccionFlujo]>([
    ['jugando', 'confirmar'],
    ['animando', 'saltar'],
    ['fin', 'otraRonda'],
    ['rondaGanada', 'siguienteRonda'],
    ['partidaPerdida', 'nuevaPartida'],
    ['partidaGanada', 'nuevaPartida'],
  ])('Intro en %s significa %s, que la fase permite', (fase, accion) => {
    expect(interpretarAceptar(fase)).toBe(accion);
    expect(permitida(fase, interpretarAceptar(fase))).toBe(true);
  });

  it.each<[FaseFlujo, AccionFlujo]>([
    ['jugando', 'confirmar'],
    ['animando', 'acelerar'],
    ['fin', 'otraRonda'],
    ['rondaGanada', 'siguienteRonda'],
    ['partidaPerdida', 'nuevaPartida'],
    ['partidaGanada', 'nuevaPartida'],
  ])('Espacio en %s significa %s, que la fase permite', (fase, accion) => {
    expect(interpretarEspacio(fase, false)).toBe(accion);
    expect(permitida(fase, accion)).toBe(true);
  });

  it('mantenido, Espacio solo acelera la cascada: fuera de ella su repetición no confirma ni continúa', () => {
    expect(interpretarEspacio('animando', true)).toBe('acelerar');
    for (const fase of FASES_FLUJO) if (fase !== 'animando') expect(interpretarEspacio(fase, true)).toBeNull();
  });
});
