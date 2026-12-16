// Modo Héroe (prototipo, 2026-12): el jugador mueve a un héroe una casilla por pulso del compás y deja un grano en la
// casilla que abandona. Los montones se derrumban con las reglas de siempre (`resolverOleadas`) y cada derrumbe daña a
// los bichos de su casilla y de las cuatro vecinas. Los bichos llegan arriba, bajan a su ritmo, aplanan la casilla en
// la que entran, golpean al héroe si caen sobre él y quitan una vida si salen por abajo. Puro y determinista: el único
// azar (la columna de cada llegada) sale del flujo `horda` derivado de la semilla.
import { derivarFlujo, enteroEnRango } from './azar.ts';
import { ENEMIGOS } from './data/enemigos.ts';
import { resolverOleadas } from './oleadas.ts';
import { crearRejilla, dentro } from './rejilla.ts';
import type { Celdas, Coordenada, EstadoFlujo, IdEnemigo } from './tipos.ts';

export type Movimiento = 'arriba' | 'abajo' | 'izquierda' | 'derecha';
export const MOVIMIENTOS: readonly Movimiento[] = ['arriba', 'abajo', 'izquierda', 'derecha'];
const DELTA: Readonly<Record<Movimiento, Coordenada>> = {
  arriba: { x: 0, y: -1 },
  abajo: { x: 0, y: 1 },
  izquierda: { x: -1, y: 0 },
  derecha: { x: 1, y: 0 },
};

/** Pulsos entre dos pasos de un bicho que avanza cada tirada en el modo Avalancha. */
export const PULSOS_POR_AVANCE = 4;

export type ConfigHeroe = {
  readonly lado: number;
  readonly umbral: number;
  readonly vidas: number;
  /** Grupos de bichos que llegan, uno cada `pulsosPorLlegada` pulsos (el primero en el pulso 0). */
  readonly llegadas: readonly (readonly IdEnemigo[])[];
  readonly pulsosPorLlegada: number;
};

export type EnemigoHeroe = {
  readonly id: number;
  readonly tipo: IdEnemigo;
  readonly x: number;
  readonly y: number;
  readonly vida: number;
  /** Pulsos que faltan para su próximo paso. */
  readonly espera: number;
};

export type EstadoHeroe = {
  readonly config: ConfigHeroe;
  readonly celdas: Celdas;
  readonly heroe: Coordenada;
  readonly vidas: number;
  readonly pulso: number;
  readonly enemigos: readonly EnemigoHeroe[];
  /** Bichos que ya tocaba que llegaran y esperan sitio en la fila de arriba. */
  readonly pendientes: readonly IdEnemigo[];
  readonly gruposLlegados: number;
  readonly siguienteId: number;
  readonly derrotados: number;
  readonly escapados: number;
  readonly flujo: EstadoFlujo;
  readonly fase: 'jugando' | 'ganada' | 'perdida';
};

export type EventoHeroe =
  | { readonly tipo: 'HeroeMueve'; readonly desde: Coordenada; readonly hasta: Coordenada; readonly granos: number }
  | { readonly tipo: 'HeroeEmbiste'; readonly id: number; readonly x: number; readonly y: number }
  | { readonly tipo: 'Derrumbes'; readonly porCelda: Celdas; readonly oleadas: number; readonly total: number }
  | { readonly tipo: 'EnemigoDanado'; readonly id: number; readonly x: number; readonly y: number; readonly dano: number; readonly vida: number }
  | { readonly tipo: 'EnemigoDerrotado'; readonly id: number; readonly x: number; readonly y: number }
  | { readonly tipo: 'EnemigoAvanza'; readonly id: number; readonly desde: Coordenada; readonly hasta: Coordenada }
  | { readonly tipo: 'EnemigoEscapa'; readonly id: number; readonly x: number; readonly y: number }
  | { readonly tipo: 'HeroeGolpeado'; readonly id: number; readonly x: number; readonly y: number; readonly vidas: number }
  | { readonly tipo: 'EnemigoLlega'; readonly id: number; readonly enemigo: IdEnemigo; readonly x: number; readonly y: number };

/** Pulsos entre dos pasos de un bicho de ese tipo: los rápidos menos, los lentos más. */
export function periodoEnemigo(tipo: IdEnemigo): number {
  const d = ENEMIGOS[tipo];
  return Math.max(1, Math.floor((d.avanzaCada * PULSOS_POR_AVANCE) / d.filas));
}

/** La partida al empezar: el héroe abajo en el centro, el tablero vacío y los primeros bichos llegando. */
export function iniciarHeroe(config: ConfigHeroe, semilla: number): EstadoHeroe {
  const base: EstadoHeroe = {
    config,
    celdas: crearRejilla(config.lado),
    heroe: { x: Math.floor((config.lado - 1) / 2), y: config.lado - 1 },
    vidas: config.vidas,
    pulso: 0,
    enemigos: [],
    pendientes: [],
    gruposLlegados: 0,
    siguienteId: 1,
    derrotados: 0,
    escapados: 0,
    flujo: derivarFlujo(semilla, 'horda'),
    fase: 'jugando',
  };
  return llegadas(base, []).estado;
}

/**
 * Un pulso: el movimiento del héroe (o ninguno), los derrumbes, el daño, el paso de los bichos a los que les toca y las
 * llegadas. `granos` es lo que deja el héroe al moverse (2 en fiebre). Fuera de `jugando` no cambia nada.
 */
export function pulsoHeroe(estado: EstadoHeroe, movimiento: Movimiento | null, granos = 1): { readonly estado: EstadoHeroe; readonly eventos: readonly EventoHeroe[] } {
  if (estado.fase !== 'jugando') return { estado, eventos: [] };
  const eventos: EventoHeroe[] = [];
  const { lado, umbral } = estado.config;
  let celdas = estado.celdas.map((f) => [...f]);
  let heroe = estado.heroe;
  let enemigos = [...estado.enemigos];
  let derrotados = estado.derrotados;

  // 1. El héroe: se mueve dejando granos en la casilla que abandona, o embiste al bicho que tiene delante.
  if (movimiento !== null) {
    const d = DELTA[movimiento];
    const destino = { x: heroe.x + d.x, y: heroe.y + d.y };
    const bicho = enemigos.find((e) => e.x === destino.x && e.y === destino.y);
    if (bicho !== undefined) {
      eventos.push({ tipo: 'HeroeEmbiste', id: bicho.id, x: bicho.x, y: bicho.y });
      const r = danar(enemigos, bicho.id, 1, eventos);
      enemigos = r.enemigos;
      derrotados += r.caidos;
    } else if (dentro(lado, destino.x, destino.y)) {
      const fila = celdas[heroe.y];
      if (fila !== undefined) fila[heroe.x] = (fila[heroe.x] ?? 0) + granos;
      eventos.push({ tipo: 'HeroeMueve', desde: heroe, hasta: destino, granos });
      heroe = destino;
    }
  }

  // 2. Derrumbes con las reglas de siempre; cada uno daña a los bichos de su casilla y de las cuatro vecinas.
  const oleadas = resolverOleadas(celdas, { lado, umbral, multiplicadorPorOleada: 0, topeOleadas: 10000 });
  if (oleadas.ok && oleadas.valor.derrumbes > 0) {
    const { derrumbesPorCelda } = oleadas.valor;
    celdas = oleadas.valor.celdas.map((f) => [...f]);
    eventos.push({ tipo: 'Derrumbes', porCelda: derrumbesPorCelda, oleadas: oleadas.valor.oleadas, total: oleadas.valor.derrumbes });
    for (const e of [...enemigos]) {
      let dano = 0;
      for (const v of [{ x: 0, y: 0 }, ...Object.values(DELTA)]) dano += derrumbesPorCelda[e.y + v.y]?.[e.x + v.x] ?? 0;
      if (dano === 0) continue;
      const r = danar(enemigos, e.id, dano, eventos);
      enemigos = r.enemigos;
      derrotados += r.caidos;
    }
  }

  // 3. Los bichos a los que les toca bajan una fila, de abajo arriba.
  let vidas = estado.vidas;
  let escapados = estado.escapados;
  const orden = [...enemigos].sort((a, b) => b.y - a.y || a.x - b.x);
  const movidos: EnemigoHeroe[] = [];
  const ocupada = (x: number, y: number): boolean => movidos.some((e) => e.x === x && e.y === y) || orden.some((e) => e.x === x && e.y === y && !movidos.some((m) => m.id === e.id));
  for (const e of orden) {
    if (e.espera > 1) {
      movidos.push({ ...e, espera: e.espera - 1 });
      continue;
    }
    const espera = periodoEnemigo(e.tipo);
    const hasta = { x: e.x, y: e.y + 1 };
    if (hasta.y >= lado) {
      vidas = Math.max(0, vidas - 1);
      escapados++;
      eventos.push({ tipo: 'EnemigoEscapa', id: e.id, x: e.x, y: e.y });
      continue;
    }
    if (hasta.x === heroe.x && hasta.y === heroe.y) {
      vidas = Math.max(0, vidas - 1);
      eventos.push({ tipo: 'HeroeGolpeado', id: e.id, x: hasta.x, y: hasta.y, vidas });
      continue;
    }
    if (ocupada(hasta.x, hasta.y)) {
      movidos.push({ ...e, espera: 1 });
      continue;
    }
    const fila = celdas[hasta.y];
    if (fila !== undefined) fila[hasta.x] = 0;
    eventos.push({ tipo: 'EnemigoAvanza', id: e.id, desde: { x: e.x, y: e.y }, hasta });
    movidos.push({ ...e, ...hasta, espera });
  }

  let siguiente: EstadoHeroe = { ...estado, celdas, heroe, enemigos: movidos, vidas, escapados, derrotados, pulso: estado.pulso + 1 };
  // 4. Llegadas.
  siguiente = llegadas(siguiente, eventos).estado;
  // 5. Fin.
  if (siguiente.vidas <= 0) siguiente = { ...siguiente, fase: 'perdida' };
  else if (siguiente.gruposLlegados >= siguiente.config.llegadas.length && siguiente.pendientes.length === 0 && siguiente.enemigos.length === 0) {
    siguiente = { ...siguiente, fase: 'ganada' };
  }
  return { estado: siguiente, eventos };
}

/** Quita `dano` de vida al bicho `id`; si cae, lo saca. */
function danar(enemigos: EnemigoHeroe[], id: number, dano: number, eventos: EventoHeroe[]): { enemigos: EnemigoHeroe[]; caidos: number } {
  const e = enemigos.find((x) => x.id === id);
  if (e === undefined) return { enemigos, caidos: 0 };
  const vida = e.vida - dano;
  eventos.push({ tipo: 'EnemigoDanado', id, x: e.x, y: e.y, dano, vida: Math.max(0, vida) });
  if (vida > 0) return { enemigos: enemigos.map((x) => (x.id === id ? { ...x, vida } : x)), caidos: 0 };
  eventos.push({ tipo: 'EnemigoDerrotado', id, x: e.x, y: e.y });
  return { enemigos: enemigos.filter((x) => x.id !== id), caidos: 1 };
}

/** Si toca, llega el grupo siguiente; los que no caben en la fila de arriba esperan. Cada uno, en una columna libre al azar. */
function llegadas(estado: EstadoHeroe, eventos: EventoHeroe[]): { estado: EstadoHeroe } {
  const { config } = estado;
  let { pendientes, gruposLlegados, flujo, siguienteId } = estado;
  if (gruposLlegados < config.llegadas.length && estado.pulso % config.pulsosPorLlegada === 0) {
    pendientes = [...pendientes, ...(config.llegadas[gruposLlegados] ?? [])];
    gruposLlegados++;
  }
  const enemigos = [...estado.enemigos];
  const restantes: IdEnemigo[] = [];
  const celdas = estado.celdas.map((f) => [...f]);
  for (const tipo of pendientes) {
    const libres = Array.from({ length: config.lado }, (_, x) => x).filter(
      (x) => !enemigos.some((e) => e.x === x && e.y === 0) && !(estado.heroe.x === x && estado.heroe.y === 0),
    );
    if (libres.length === 0) {
      restantes.push(tipo);
      continue;
    }
    const [i, f] = enteroEnRango(flujo, 0, libres.length - 1);
    flujo = f;
    const x = libres[i] ?? 0;
    const fila = celdas[0];
    if (fila !== undefined) fila[x] = 0;
    enemigos.push({ id: siguienteId, tipo, x, y: 0, vida: ENEMIGOS[tipo].vida, espera: periodoEnemigo(tipo) });
    eventos.push({ tipo: 'EnemigoLlega', id: siguienteId, enemigo: tipo, x, y: 0 });
    siguienteId++;
  }
  return { estado: { ...estado, pendientes: restantes, gruposLlegados, flujo, siguienteId, celdas, enemigos } };
}

/** Lee una horda escrita como texto («e|.|ea»): un grupo por pulso de llegada; e escarabajo, c caparazón, a avispa. */
export function leerGrupos(patron: string): IdEnemigo[][] {
  const letra: Readonly<Record<string, IdEnemigo>> = { e: 'escarabajo', c: 'caparazon', a: 'avispa' };
  return patron.split('|').map((g) => [...g].flatMap((ch) => (letra[ch] === undefined ? [] : [letra[ch]])));
}

/** Los niveles del prototipo: tablero, vidas, horda y cada cuántos pulsos llega un grupo. */
export const NIVELES_HEROE: readonly ConfigHeroe[] = [
  { lado: 5, umbral: 4, vidas: 3, pulsosPorLlegada: 8, llegadas: leerGrupos('e|.|e|e|.|ee|.|e|e') },
  { lado: 6, umbral: 4, vidas: 3, pulsosPorLlegada: 7, llegadas: leerGrupos('e|e|a|.|ee|c|e|a|ee|.|ea|e') },
  { lado: 6, umbral: 4, vidas: 3, pulsosPorLlegada: 6, llegadas: leerGrupos('ee|a|c|e|ea|.|ee|c|a|ee|ea|c|ee') },
];
