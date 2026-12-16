import { describe, expect, it } from 'vitest';
import { CURVA_AVALANCHA, validarConfig } from '@pila/core';
import { BOT_AVARO } from '../src/bots/avaro.ts';
import { BOT_CARGADOR } from '../src/bots/cargador.ts';
import { BOT_CAZADOR } from '../src/bots/cazador.ts';
import { simularAvalancha } from '../src/avalancha.ts';

describe('curva de Avalancha', () => {
  it('tiene 5 rondas válidas, todas con horda', () => {
    expect(CURVA_AVALANCHA.rondas).toHaveLength(5);
    for (const config of CURVA_AVALANCHA.rondas) {
      expect(validarConfig(config).ok).toBe(true);
      expect(config.horda).toBeDefined();
    }
  });

  it('apuntar gana y apilar o cargar sin apuntar pierde', () => {
    const [r1, , r3] = CURVA_AVALANCHA.rondas;
    if (r1 === undefined || r3 === undefined) throw new Error('faltan rondas');
    expect(simularAvalancha(r1, 1, BOT_CAZADOR, 20).victorias).toBeGreaterThanOrEqual(0.9);
    expect(simularAvalancha(r3, 3, BOT_CAZADOR, 20).victorias).toBeGreaterThanOrEqual(0.7);
    expect(simularAvalancha(r3, 3, BOT_CARGADOR, 20).victorias).toBe(0);
    expect(simularAvalancha(r3, 3, BOT_AVARO, 20).victorias).toBe(0);
  });

  it('es determinista', () => {
    const r1 = CURVA_AVALANCHA.rondas[0];
    if (r1 === undefined) throw new Error('falta la ronda 1');
    expect(simularAvalancha(r1, 1, BOT_CAZADOR, 5)).toEqual(simularAvalancha(r1, 1, BOT_CAZADOR, 5));
  });
});
