// Simulación del modo Héroe (prototipo): cuántas veces gana cada bot cada nivel. `pnpm --filter @pila/sim heroe`.
// Quedarse quieto y moverse al azar no deben ganar; un bot que busca la jugada con anticipación sí.
import { MOVIMIENTOS, NIVELES_HEROE, derivarFlujo, enteroEnRango, iniciarHeroe, pulsoHeroe } from '@pila/core';
import type { ConfigHeroe, EstadoFlujo, EstadoHeroe, Movimiento } from '@pila/core';

export type BotHeroe = {
  readonly nombre: string;
  readonly elegir: (estado: EstadoHeroe, flujo: EstadoFlujo) => readonly [Movimiento | null, EstadoFlujo];
};

const OPCIONES: readonly (Movimiento | null)[] = [null, ...MOVIMIENTOS];

export const QUIETO: BotHeroe = { nombre: 'quieto', elegir: (_e, f) => [null, f] };

export const ALEATORIO: BotHeroe = {
  nombre: 'aleatorio',
  elegir: (_e, f) => {
    const [i, g] = enteroEnRango(f, 0, OPCIONES.length - 1);
    return [OPCIONES[i] ?? null, g];
  },
};

/** Lo bien que va una partida: vidas y derrotados mandan; luego la vida que les queda y la arena cargada junto a ellos. */
export function valorar(e: EstadoHeroe): number {
  if (e.fase === 'ganada') return 1e9;
  if (e.fase === 'perdida') return -1e9 + e.derrotados;
  let v = e.vidas * 5000 + e.derrotados * 1000;
  for (const b of e.enemigos) {
    v -= b.vida * 150;
    let carga = 0;
    for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 1; dx++) carga += e.celdas[b.y + dy]?.[b.x + dx] ?? 0;
    v += carga * 12;
    // Estar justo debajo de un bicho es peligroso.
    if (b.x === e.heroe.x && b.y + 1 === e.heroe.y) v -= 800;
  }
  return v;
}

/** Busca la mejor secuencia de `profundidad` pulsos y juega su primer movimiento. */
export function buscador(profundidad: number): BotHeroe {
  const mejor = (e: EstadoHeroe, n: number): number => {
    if (n === 0 || e.fase !== 'jugando') return valorar(e);
    let m = -Infinity;
    for (const o of OPCIONES) m = Math.max(m, mejor(pulsoHeroe(e, o).estado, n - 1));
    return m;
  };
  return {
    nombre: `buscador${profundidad}`,
    elegir: (e, f) => {
      let eleccion: Movimiento | null = null;
      let m = -Infinity;
      for (const o of OPCIONES) {
        const v = mejor(pulsoHeroe(e, o).estado, profundidad - 1);
        if (v > m) {
          m = v;
          eleccion = o;
        }
      }
      return [eleccion, f];
    },
  };
}

/** Juega una partida entera con el bot (con un tope de pulsos por si acaso). */
export function jugarHeroe(config: ConfigHeroe, semilla: number, bot: BotHeroe): EstadoHeroe {
  let e = iniciarHeroe(config, semilla);
  let f = derivarFlujo(semilla ^ 0x5eed, 'mazo');
  for (let i = 0; i < 2000 && e.fase === 'jugando'; i++) {
    const [m, g] = bot.elegir(e, f);
    f = g;
    e = pulsoHeroe(e, m).estado;
  }
  return e;
}

function main(): void {
  const partidas = Number(process.argv[2] ?? 100);
  const bots = [QUIETO, ALEATORIO, buscador(1), buscador(3)];
  console.log(`Modo Héroe: ${partidas} partidas por nivel y bot (semillas 1..${partidas})\n`);
  console.log('| Nivel | Bot | Gana | Derrotados | Vidas al ganar | Pulsos |');
  console.log('| --- | --- | --- | --- | --- | --- |');
  NIVELES_HEROE.forEach((config, i) => {
    for (const bot of bots) {
      let gana = 0;
      let derrotados = 0;
      let total = 0;
      let vidas = 0;
      let pulsos = 0;
      for (let s = 1; s <= partidas; s++) {
        const e = jugarHeroe(config, s, bot);
        total += config.llegadas.reduce((a, g) => a + g.length, 0);
        derrotados += e.derrotados;
        pulsos += e.pulso;
        if (e.fase === 'ganada') {
          gana++;
          vidas += e.vidas;
        }
      }
      const pct = (x: number): string => `${Math.round(x * 100)} %`;
      console.log(`| ${i + 1} | ${bot.nombre} | ${pct(gana / partidas)} | ${pct(derrotados / total)} | ${gana === 0 ? '-' : (vidas / gana).toFixed(1)} | ${Math.round(pulsos / partidas)} |`);
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) main();
