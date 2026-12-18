// Simulación del modo Duelo: cómo le va a jugadores de distinta habilidad contra cada rival, cuánto dura un duelo y
// cuánto tarda el rival en pensar. `pnpm --filter @pila/sim duelo [partidas]`.
import { RIVALES_DUELO, azarDuelo, iniciarDuelo, jugadasValidas, jugarDuelo, mejorJugada } from '@pila/core';
import type { EstadoDuelo, Jugada, RivalDuelo } from '@pila/core';

/** Un tipo de jugador simulado: cómo elige su jugada. */
export type Jugador = { readonly nombre: string; readonly elegir: (e: EstadoDuelo, azar: (n: number) => number) => Jugada | null };

export const PERSONAS: readonly Jugador[] = [
  { nombre: 'al azar', elegir: (e, azar) => jugadasValidas(e)[azar(jugadasValidas(e).length)] ?? null },
  { nombre: 'novata (1 jugada, con despistes)', elegir: (e, azar) => mejorJugada(e, 1, azar, 0.35) },
  { nombre: 'atenta (1 jugada)', elegir: (e, azar) => mejorJugada(e, 1, azar) },
  { nombre: 'buena (2 jugadas)', elegir: (e, azar) => mejorJugada(e, 2, azar) },
];

export type Duelo = { readonly ganador: 0 | 1 | 2; readonly jugadas: number; readonly msRival: number; readonly maxRival: number; readonly jugadasRival: number };

/** Un duelo entero: la persona es el jugador 1 (empieza), el rival el 2. */
export function jugarDueloCompleto(rival: RivalDuelo, persona: Jugador, semilla: number): Duelo {
  let e = iniciarDuelo(rival.config);
  const azarPersona = azarDuelo(semilla * 2 + 1);
  const azarRival = azarDuelo(semilla * 2 + 2);
  let msRival = 0;
  let maxRival = 0;
  let jugadasRival = 0;
  while (e.fase === 'jugando') {
    let j: Jugada | null;
    if (e.turno === 1) {
      j = persona.elegir(e, azarPersona);
    } else {
      const t0 = performance.now();
      j = mejorJugada(e, rival.profundidad, azarRival, rival.ruido);
      const ms = performance.now() - t0;
      msRival += ms;
      maxRival = Math.max(maxRival, ms);
      jugadasRival++;
    }
    const r = j === null ? null : jugarDuelo(e, j);
    if (r === null) break;
    e = r.estado;
  }
  return { ganador: e.ganador, jugadas: e.jugadas[0] + e.jugadas[1], msRival, maxRival, jugadasRival };
}

function main(): void {
  const partidas = Number(process.argv[2] ?? '30');
  console.log(`Modo Duelo: ${partidas} duelos por rival y tipo de jugador (semillas 1..${partidas})\n`);
  console.log('| Rival | Jugador | Gana el jugador | Empates | Jugadas por duelo | Rival piensa (ms por jugada, máx.) |');
  console.log('| --- | --- | --- | --- | --- | --- |');
  for (const rival of RIVALES_DUELO) {
    for (const persona of PERSONAS) {
      let gana = 0;
      let empates = 0;
      let jugadas = 0;
      let ms = 0;
      let max = 0;
      let nRival = 0;
      for (let s = 1; s <= partidas; s++) {
        const d = jugarDueloCompleto(rival, persona, s);
        if (d.ganador === 1) gana++;
        if (d.ganador === 0) empates++;
        jugadas += d.jugadas;
        ms += d.msRival;
        max = Math.max(max, d.maxRival);
        nRival += d.jugadasRival;
      }
      const pct = (n: number): string => `${Math.round((100 * n) / partidas)} %`;
      console.log(
        `| ${rival.nombre} | ${persona.nombre} | ${pct(gana)} | ${pct(empates)} | ${Math.round(jugadas / partidas)} | ${(ms / Math.max(1, nRival)).toFixed(1)} (${Math.round(max)}) |`,
      );
    }
  }
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) main();
