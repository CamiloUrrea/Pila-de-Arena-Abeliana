// Esta prueba protege la calibración de la ronda 1 (T2.5: multiplicadorPorOleada 50, meta 5000). Si falla tras un
// cambio de reglas o de CONFIG_INICIAL, hay que recalibrar con `pnpm --filter @pila/sim barrido` y ajustar los
// valores, en vez de relajar estos umbrales.
import { describe, expect, it } from 'vitest';
import { CONFIG_INICIAL, CURVA_PARTIDA, configDeRonda } from '@pila/core';
import { BOTS } from '../src/bots/index.ts';
import { diferenciaEmparejada, tasa } from '../src/informe.ts';
import { semillaDeRonda, simularRonda } from '../src/simulacion.ts';

const RONDAS = 4000;
const SEMILLA_INICIAL = 1;
const RONDA_1 = CURVA_PARTIDA.rondas[0] ?? CONFIG_INICIAL;

/** Victorias por semilla de un bot con la ronda 1 de la curva de la partida (`CONFIG_INICIAL`). */
function victorias(nombre: string): Map<number, boolean> {
  const bot = BOTS[nombre];
  if (bot === undefined) throw new Error(`bot desconocido: ${nombre}`);
  const porSemilla = new Map<number, boolean>();
  for (let i = 0; i < RONDAS; i++) {
    const r = simularRonda(RONDA_1, semillaDeRonda(SEMILLA_INICIAL, i), bot);
    porSemilla.set(r.semilla, r.fase === 'ganada');
  }
  return porSemilla;
}

describe('calibración de la ronda 1 con CONFIG_INICIAL (4000 rondas, semilla inicial 1)', () => {
  const aleatorio = victorias('aleatorio');

  it('el aleatorio gana entre el 45 % y el 55 % de las rondas', () => {
    expect(tasa(aleatorio)).toBeGreaterThanOrEqual(0.45);
    expect(tasa(aleatorio)).toBeLessThanOrEqual(0.55);
  });

  it('el cargador saca al aleatorio al menos 10 puntos porcentuales, emparejado por semilla', () => {
    const d = diferenciaEmparejada(victorias('cargador'), aleatorio);
    expect(d.n).toBe(RONDAS);
    expect(d.media).toBeGreaterThanOrEqual(0.1);
  });

  it('el borde gana menos que el aleatorio', () => {
    expect(tasa(victorias('borde'))).toBeLessThan(tasa(aleatorio));
  });
});

// La curva de la partida (`CURVA_PARTIDA`, en el núcleo) es la única fuente de las configuraciones de cada ronda: el
// simulador las toma de ella con `--ronda`. Sus rondas 1 a 3 deben ser exactamente las de la puerta de H2 (T2.5), tal
// como se calibraron y documentaron en docs/simulador.md.
describe('la curva de la partida coincide con las configuraciones de la puerta de H2', () => {
  const PUERTA_H2 = [
    CONFIG_INICIAL,
    { ...CONFIG_INICIAL, lado: 4, meta: 4650 },
    { ...CONFIG_INICIAL, lado: 5, meta: 4250 },
  ];

  it.each([1, 2, 3])('la ronda %i de la curva es la configuración provisional de H2', (n) => {
    expect(configDeRonda(n)).toEqual({ ok: true, valor: PUERTA_H2[n - 1] });
  });
});
