import { describe, expect, it } from 'vitest';
import { aplicar, crearRonda } from '@pila/core';
import type { Estado, Evento } from '@pila/core';
import { construirCascada, muestrear } from '../src/cascada.ts';
import type { Marcha } from '../src/cascada.ts';
import { describirEnemigos, describirMarcha, resumenHorda } from '../src/enemigos.ts';
import { describirIndicadores } from '../src/indicadores.ts';
import { CURVA_PARTIDA } from '../src/partida.ts';
import { describirAyuda } from '../src/textos.ts';
import { preverDano } from '../src/previsualizacion.ts';
import type { Cuadro } from '../src/cascada.ts';

function ronda1(semilla = 5): Estado {
  const config = CURVA_PARTIDA.rondas[0];
  if (config === undefined) throw new Error('falta la ronda 1');
  const r = crearRonda(config, semilla);
  if (!r.ok) throw new Error('config inválida');
  return r.valor.estado;
}

describe('enemigos en pantalla', () => {
  it('la partida es de Avalancha y empieza con enemigos arriba', () => {
    const e = ronda1();
    const lista = describirEnemigos(e);
    expect(lista.length).toBeGreaterThan(0);
    for (const en of lista) expect(en).toMatchObject({ y: 0, golpe: 0, caido: false, vida: en.vidaMaxima });
  });

  it('durante una cascada la vida baja con cada derrumbe de su celda y cae al llegar a 0', () => {
    const e = ronda1();
    const [primero] = describirEnemigos(e);
    if (primero === undefined) throw new Error('sin enemigos');
    const cuadro = (veces: number, progreso: number | null) =>
      ({
        golpes: [{ x: primero.x, y: primero.y, veces }],
        impactos: progreso === null ? [] : [{ x: primero.x, y: primero.y, progreso, k: 1 }],
      }) as unknown as Cuadro;
    expect(describirEnemigos(e, cuadro(1, 0))[0]).toMatchObject({ vida: primero.vidaMaxima - 1, golpe: 1, caido: false });
    expect(describirEnemigos(e, cuadro(primero.vidaMaxima + 3, null))[0]).toMatchObject({ vida: 0, caido: true, golpe: 0 });
  });

  it('el medidor cuenta la horda y las fichas son las vidas', () => {
    const e = ronda1();
    const h = resumenHorda(e);
    expect(h).not.toBeNull();
    const i = describirIndicadores(e);
    expect(i.medidor.texto).toBe(`Horda 0 / ${h?.total}`);
    expect(i.tiradas).toEqual({ total: h?.vidasMaximas, restantes: h?.vidas, vidas: true });
  });

  it('la ayuda explica la horda con los datos de los enemigos', () => {
    const lineas = describirAyuda(ronda1().config).lineas;
    expect(lineas).toHaveLength(6);
    expect(lineas[0]).toContain('3 vidas');
    expect(lineas.join(' ')).toContain('Caparazón: 5');
  });
});

describe('marcha de los bichos', () => {
  /** Juega la ronda 1 colocando la mano en la esquina de abajo a la izquierda hasta ver avanzar a alguien. */
  function tiradaConAvance(): { antes: Estado; despues: Estado; eventos: readonly Evento[] } {
    let estado = ronda1(9);
    for (let n = 0; n < 10 && estado.fase === 'colocando'; n++) {
      let e = estado;
      for (let i = 0; i < e.mano.length; i++) {
        const p = aplicar(e, { tipo: 'Colocar', indiceMano: i, x: 0, y: e.config.lado - 1 });
        if (!p.ok) throw new Error('colocar');
        e = p.valor.estado;
      }
      const c = aplicar(e, { tipo: 'Confirmar' });
      if (!c.ok) throw new Error('confirmar');
      if (c.valor.eventos.some((v) => v.tipo === 'EnemigoAvanza')) return { antes: e, despues: c.valor.estado, eventos: c.valor.eventos };
      estado = c.valor.estado;
    }
    throw new Error('nadie avanzó');
  }

  it('la cascada termina con la marcha, y los bichos van de su celda de antes a la nueva', () => {
    const { antes, despues, eventos } = tiradaConAvance();
    const { lado, umbral, multiplicadorPorOleada } = antes.config;
    const c = construirCascada(antes.celdas, eventos, lado, umbral, multiplicadorPorOleada);
    if (!c.ok) throw new Error('cascada');
    const marcha = c.valor.marcha;
    if (marcha === null) throw new Error('sin marcha');
    expect(marcha.inicio + marcha.duracion).toBeLessThanOrEqual(c.valor.duracionTotal);
    expect(muestrear(c.valor, marcha.inicio + marcha.duracion / 2).marcha).toBeCloseTo(0.5, 6);
    expect(muestrear(c.valor, Math.max(0, marcha.inicio - 1)).marcha).toBeNull();
    const [avance] = marcha.avances;
    if (avance === undefined) throw new Error('sin avances');
    const pos = (u: number) => describirMarcha(antes, despues, marcha, u).find((e) => e.id === avance.id);
    for (const [u, c] of [
      [0, avance.desde],
      [1, avance.hacia],
    ] as const) {
      expect(pos(u)?.x).toBeCloseTo(c.x, 9);
      expect(pos(u)?.y).toBeCloseTo(c.y, 9);
    }
    expect(pos(1)?.opacidad).toBe(1);
    // La celda a la que entra se vacía al final de la marcha, también en el último cuadro.
    expect(muestrear(c.valor, marcha.aplanadoEn).celdas[avance.hacia.y]?.[avance.hacia.x]).toBe(0);
    expect(muestrear(c.valor, c.valor.duracionTotal).celdas).toEqual(despues.celdas);
  });

  it('los que escapan caen por abajo y se desvanecen', () => {
    const marcha: Marcha = { inicio: 0, duracion: 100, avances: [], llegadas: [], escapes: [], celdasAplanadas: [], aplanadoEn: 60 };
    const e = ronda1();
    const [primero] = describirEnemigos(e);
    if (primero === undefined) throw new Error('sin enemigos');
    const conEscape: Marcha = { ...marcha, escapes: [{ id: primero.id, x: primero.x, y: primero.y }] };
    const sinElla = { ...e, avalancha: e.avalancha === undefined ? undefined : { ...e.avalancha, enemigos: [] } } as Estado;
    const [escapa] = describirMarcha(e, sinElla, conEscape, 0.5);
    expect(escapa).toMatchObject({ id: primero.id, escapando: true, opacidad: 0.5 });
    expect(escapa?.y).toBeGreaterThan(primero.y);
  });
});

describe('vista previa del daño', () => {
  it('sin granos colocados no prevé nada; con la mano sobre un bicho, prevé su golpe con las reglas reales', () => {
    const e = ronda1(5);
    expect(preverDano(e, null, null).size).toBe(0);
    const [bicho] = e.avalancha?.enemigos ?? [];
    if (bicho === undefined) throw new Error('sin bichos');
    // Todos los granos de la mano sobre el bicho: su celda (vacía al llegar) recibe al menos 5 y se derrumba.
    let conMano = e;
    for (let i = 0; i < e.mano.length; i++) {
      const p = aplicar(conMano, { tipo: 'Colocar', indiceMano: i, x: bicho.x, y: bicho.y });
      if (!p.ok) throw new Error('colocar');
      conMano = p.valor.estado;
    }
    const previsto = preverDano(conMano, null, null).get(bicho.id);
    const real = aplicar(conMano, { tipo: 'Confirmar' });
    if (!real.ok) throw new Error('confirmar');
    const golpe = real.valor.eventos.find((v) => v.tipo === 'EnemigoDanado' && v.id === bicho.id);
    expect(golpe).toBeDefined();
    expect(previsto).toEqual({ dano: golpe?.tipo === 'EnemigoDanado' ? golpe.dano : -1, cae: golpe?.tipo === 'EnemigoDanado' && golpe.vida <= 0 });
    const [descrito] = describirEnemigos(conMano, null, preverDano(conMano, null, null)).filter((d) => d.id === bicho.id);
    expect(descrito?.danoPrevisto).toBeGreaterThan(0);
  });

  it('cuenta la candidata (el grano seleccionado bajo el dedo) sin modificar el estado', () => {
    const e = ronda1(5);
    const antes = JSON.stringify(e);
    preverDano(e, 0, { x: 0, y: 0 });
    expect(JSON.stringify(e)).toBe(antes);
  });
});
