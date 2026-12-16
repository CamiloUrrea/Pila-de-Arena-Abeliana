// Poderes en la partida: la oferta al ganar una ronda, la elección, la configuración de las rondas siguientes y sus
// textos.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { IDS_PODER, PODERES_AVALANCHA, aplicarPoderes } from '@pila/core';
import { CURVA_PARTIDA } from '../src/partida.ts';
import type { IdPoder } from '@pila/core';
import { PODERES_OFRECIDOS, configDeRondaActual, crearPartida, ofertaPoderes, siguienteRonda, terminarRonda } from '../src/partida.ts';
import type { EstadoPartida } from '../src/partida.ts';
import { NOMBRES_PODER, describirPoder } from '../src/textos.ts';

const nueva = (semilla: number): EstadoPartida => {
  const p = crearPartida(semilla);
  if (!p.ok) throw new Error('sin partida');
  return p.valor;
};
const ganar = (p: EstadoPartida): EstadoPartida => terminarRonda(p, 'ganada');

describe('oferta de poderes', () => {
  it('solo se ofrece al ganar una ronda que no es la última', () => {
    const p = nueva(5);
    expect(ofertaPoderes(p)).toEqual([]);
    expect(ofertaPoderes(terminarRonda(p, 'perdida'))).toEqual([]);
    expect(ofertaPoderes(ganar(p))).toHaveLength(PODERES_OFRECIDOS);
  });

  it('es determinista y depende de la semilla de la partida y la ronda', () => {
    expect(ofertaPoderes(ganar(nueva(5)))).toEqual(ofertaPoderes(ganar(nueva(5))));
    const distintas = new Set(Array.from({ length: 30 }, (_, s) => ofertaPoderes(ganar(nueva(s))).join()));
    expect(distintas.size).toBeGreaterThan(1);
  });

  it('elegir un poder ofrecido lo añade y se aplica a la ronda siguiente; uno no ofrecido se ignora', () => {
    const g = ganar(nueva(9));
    const [elegido] = ofertaPoderes(g);
    if (elegido === undefined) throw new Error('sin oferta');
    const s = siguienteRonda(g, elegido);
    expect(s).toMatchObject({ ronda: 2, fase: 'jugando', poderes: [elegido] });
    const esperada = aplicarPoderes(CURVA_PARTIDA.rondas[1] ?? CURVA_PARTIDA.rondas[0]!, [elegido]);
    expect(configDeRondaActual(s)).toEqual(esperada);
    const noOfrecido = IDS_PODER.find((id) => !ofertaPoderes(g).includes(id));
    if (noOfrecido !== undefined) expect(siguienteRonda(g, noOfrecido).poderes).toEqual([]);
    expect(siguienteRonda(g).poderes).toEqual([]);
  });

  it('propiedad: a lo largo de una partida nunca se ofrece un poder ya elegido ni se repite', () => {
    fc.assert(
      fc.property(fc.nat(), fc.array(fc.nat({ max: 2 }), { minLength: CURVA_PARTIDA.rondas.length }), (semilla, elecciones) => {
        let p = nueva(semilla >>> 0);
        for (const e of elecciones.slice(0, p.rondas - 1)) {
          p = ganar(p);
          const oferta = ofertaPoderes(p);
          expect(new Set(oferta).size).toBe(oferta.length);
          for (const id of oferta) expect(p.poderes).not.toContain(id);
          expect(oferta.length).toBe(Math.min(PODERES_OFRECIDOS, PODERES_AVALANCHA.length - p.poderes.length));
          p = siguienteRonda(p, oferta[e] ?? null);
          expect(configDeRondaActual(p).ok).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('textos de los poderes', () => {
  it('cada poder tiene nombre y una descripción generada de sus efectos', () => {
    const textos = Object.fromEntries(IDS_PODER.map((id) => [id, describirPoder(id)]));
    expect(textos).toEqual({
      tiradaExtra: { nombre: 'Tirada extra', descripcion: '+1 tirada en cada ronda' },
      manoGrande: { nombre: 'Mano grande', descripcion: '+1 grano en cada mano' },
      olaDorada: { nombre: 'Ola dorada', descripcion: 'Cada oleada de la cadena vale +0,25 más' },
      polvora: { nombre: 'Pólvora', descripcion: '+3 granos explosivos en el mazo' },
      plomo: { nombre: 'Plomo', descripcion: '+10 granos pesados en el mazo' },
      corazon: { nombre: 'Corazón', descripcion: '+1 vida contra la horda' },
    } satisfies Record<IdPoder, unknown>);
    for (const id of IDS_PODER) expect(NOMBRES_PODER[id].length).toBeGreaterThan(0);
  });
});
