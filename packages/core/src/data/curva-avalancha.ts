// Curva de la partida en modo Avalancha: 5 rondas, cada una con su lado y su horda. Es contenido de balance: los
// valores salen del simulador (`pnpm --filter @pila/sim avalancha`) y están documentados en docs/simulador.md
// («Curva de Avalancha»).
import type { Config, Horda, IdEnemigo } from '../tipos.ts';
import { CONFIG_INICIAL } from './config-inicial.ts';
import { ENEMIGOS } from './enemigos.ts';
import type { CurvaPartida } from './curva.ts';

const LETRAS: Readonly<Record<string, IdEnemigo>> = { e: 'escarabajo', c: 'caparazon', a: 'avispa' };

/**
 * Lee una horda escrita como texto: una entrada por tirada separada por `|`, con una letra por enemigo (`e`
 * escarabajo, `c` caparazón, `a` avispa) o `.` si no llega nadie. `"e|.|ea"`: un escarabajo al empezar, nada tras la
 * primera tirada, y un escarabajo y una avispa tras la segunda.
 */
export function leerHorda(vidas: number, patron: string): Horda {
  const llegadas = patron.split('|').map((t) =>
    [...t.trim()].flatMap((letra) => {
      if (letra === '.') return [];
      const id = LETRAS[letra];
      if (id === undefined) throw new RangeError(`letra de enemigo desconocida: ${letra}`);
      return [id];
    }),
  );
  return { vidas, llegadas };
}

/** Tiradas de sobra para la horda: todas las llegadas, la cola y el cruce del tablero más lento, con margen. */
function tiradasPara(horda: Horda, lado: number): number {
  const total = horda.llegadas.reduce((s, l) => s + l.length, 0);
  const lento = Math.max(...Object.values(ENEMIGOS).map((d) => d.avanzaCada));
  return horda.llegadas.length + total + (lado + 1) * lento;
}

function ronda(lado: number, vidas: number, patron: string): Config {
  const horda = leerHorda(vidas, patron);
  return { ...CONFIG_INICIAL, lado, horda, tiradas: tiradasPara(horda, lado) };
}

/**
 * Las rondas de Avalancha, de la 1 a la 5, con 3 vidas. Con 200 partidas, el bot cazador (codicioso, apunta a los
 * enemigos) gana el 100, 100, 94, 66 y 45 %; los bots que no apuntan (cargador, avaro, aleatorio) casi nunca ganan.
 */
export const CURVA_AVALANCHA: CurvaPartida = {
  rondas: [
    ronda(4, 3, 'e|.|.|e|.|.|e|.|e'),
    ronda(5, 3, 'e|.|e|.|a|e|.|e|a|.|e'),
    ronda(5, 3, 'e|e|c|.|e|a|e|.|ea|c|e|a|e|e'),
    ronda(6, 3, 'ee|.|e|a|c|e|.|ec|ea|e|.|c|e|a|e|c|ea'),
    ronda(6, 3, 'ee|.|e|a|c|e|e|ec|.|ea|e|a|c|e|a|.|e|c|ea'),
  ],
};
