// Simulación del modo Avalancha: cuántas rondas de la curva gana cada bot. `pnpm --filter @pila/sim avalancha`.
import { CURVA_AVALANCHA } from '@pila/core';
import type { Config } from '@pila/core';
import { BOT_ALEATORIO } from './bots/aleatorio.ts';
import { BOT_AVARO } from './bots/avaro.ts';
import { BOT_CARGADOR } from './bots/cargador.ts';
import { BOT_CAZADOR } from './bots/cazador.ts';
import type { Bot } from './bot.ts';
import { jugarConBot } from './jugar.ts';

/** Bots del modo Avalancha: el cazador apunta; los demás sirven de referencia de lo que no debe ganar. */
export const BOTS_AVALANCHA: readonly Bot[] = [BOT_CAZADOR, BOT_CARGADOR, BOT_AVARO, BOT_ALEATORIO];

export type ResumenAvalancha = {
  readonly bot: string;
  readonly ronda: number;
  readonly partidas: number;
  /** Fracción de rondas ganadas, de 0 a 1. */
  readonly victorias: number;
  /** Fracción de enemigos derrotados sobre los que llegaron. */
  readonly derrotados: number;
  /** Vidas medias que quedan al ganar. */
  readonly vidasAlGanar: number;
};

/** Juega `partidas` veces la ronda `config` con el bot, semillas 1..partidas. */
export function simularAvalancha(config: Config, ronda: number, bot: Bot, partidas: number): ResumenAvalancha {
  let victorias = 0;
  let derrotados = 0;
  let llegados = 0;
  let vidas = 0;
  for (let semilla = 1; semilla <= partidas; semilla++) {
    const { estado } = jugarConBot(config, semilla, bot);
    const a = estado.avalancha;
    if (a === undefined) throw new Error('la configuración no es de Avalancha');
    derrotados += a.derrotados;
    llegados += a.derrotados + a.escapados + a.enemigos.length;
    if (estado.fase === 'ganada') {
      victorias++;
      vidas += a.vidas;
    }
  }
  return {
    bot: bot.nombre,
    ronda,
    partidas,
    victorias: victorias / partidas,
    derrotados: llegados === 0 ? 0 : derrotados / llegados,
    vidasAlGanar: victorias === 0 ? 0 : vidas / victorias,
  };
}

/** Tabla de la curva entera para todos los bots de Avalancha. */
export function tablaAvalancha(partidas: number, rondas: readonly Config[] = CURVA_AVALANCHA.rondas): ResumenAvalancha[] {
  return rondas.flatMap((config, i) => BOTS_AVALANCHA.map((bot) => simularAvalancha(config, i + 1, bot, partidas)));
}

const pct = (v: number): string => `${Math.round(v * 100)} %`;

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  const partidas = Number(process.argv[2] ?? 200);
  console.log(`| Ronda | Bot | Gana | Derrota enemigos | Vidas al ganar |\n|---|---|---|---|---|`);
  for (const r of tablaAvalancha(partidas)) {
    console.log(`| ${r.ronda} | ${r.bot} | ${pct(r.victorias)} | ${pct(r.derrotados)} | ${r.vidasAlGanar.toFixed(1)} |`);
  }
}
