import { describe, expect, it } from 'vitest';
import { crearRonda } from '@pila/core';
import type { Estado } from '@pila/core';
import { describirEnemigos, resumenHorda } from '../src/enemigos.ts';
import { describirIndicadores } from '../src/indicadores.ts';
import { CURVA_PARTIDA } from '../src/partida.ts';
import { describirAyuda } from '../src/textos.ts';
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
