// Modo Duelo (2026-12): la arena abeliana como duelo por turnos. Cada jugador pone un grano por turno en una casilla
// vacía o suya; una casilla con `umbral` granos se derrumba y reparte uno a cada vecina (los que salen por el borde se
// pierden, como siempre), y cada vecina que recibe arena pasa a ser de quien la derrumbó. Toda la cadena de una jugada
// es del jugador que la hace. Gana quien deja al rival sin casillas, o quien tenga más arena al acabar los turnos.
// Puro y determinista.
import { derivarFlujo, enteroEnRango } from './azar.ts';
import type { EstadoFlujo } from './tipos.ts';
import { DIRECCIONES } from './rejilla.ts';
import type { Coordenada } from './tipos.ts';

/** Quién es dueño de una casilla: nadie (0), el jugador (1) o el rival (2). */
export type Dueno = 0 | 1 | 2;
export type Jugador = 1 | 2;

export type CasillaDuelo = { readonly granos: number; readonly dueno: Dueno };

export type ConfigDuelo = {
  readonly lado: number;
  readonly umbral: number;
  /** Turnos de cada jugador: al acabarlos gana quien tenga más arena. */
  readonly turnos: number;
  /** Casillas neutrales cargadas al empezar («barriles»): al recibir arena estallan para quien se la dio. */
  readonly barriles: readonly (Coordenada & { readonly granos: number })[];
  /** Carga de la bomba que hace falta para tenerla: cada oleada de más en una cadena propia suma 1. */
  readonly cargaBomba: number;
};

export type EstadoDuelo = {
  readonly config: ConfigDuelo;
  readonly casillas: readonly (readonly CasillaDuelo[])[];
  readonly turno: Jugador;
  /** Jugadas hechas por cada jugador. */
  readonly jugadas: readonly [number, number];
  /** Carga de la bomba de cada jugador. */
  readonly carga: readonly [number, number];
  readonly fase: 'jugando' | 'terminada';
  readonly ganador: Dueno;
};

export type Jugada = Coordenada & { readonly bomba?: boolean };

/** Una oleada de la cadena: las casillas que se derrumban a la vez y cómo queda el tablero después. */
export type Oleada = { readonly derrumbes: readonly Coordenada[]; readonly casillas: EstadoDuelo['casillas'] };

export type ResultadoJugada = {
  readonly estado: EstadoDuelo;
  /** El tablero justo tras poner el grano (o la bomba), antes de los derrumbes. */
  readonly trasPoner: EstadoDuelo['casillas'];
  readonly oleadas: readonly Oleada[];
  /** Casillas del rival que pasaron a ser del que juega. */
  readonly conquistadas: number;
};

export const DUELO_BASE: ConfigDuelo = { lado: 5, umbral: 4, turnos: 40, barriles: [], cargaBomba: 3 };

export function iniciarDuelo(config: ConfigDuelo): EstadoDuelo {
  const casillas = Array.from({ length: config.lado }, (_, y) =>
    Array.from({ length: config.lado }, (_, x): CasillaDuelo => {
      const b = config.barriles.find((c) => c.x === x && c.y === y);
      return { granos: b?.granos ?? 0, dueno: 0 };
    }),
  );
  return { config, casillas, turno: 1, jugadas: [0, 0], carga: [0, 0], fase: 'jugando', ganador: 0 };
}

const rival = (j: Jugador): Jugador => (j === 1 ? 2 : 1);

/** Si el jugador de turno puede jugar ahí: casilla vacía o suya (la bomba, en cualquiera, si la tiene cargada). */
export function jugadaValida(e: EstadoDuelo, j: Jugada): boolean {
  if (e.fase !== 'jugando') return false;
  const c = e.casillas[j.y]?.[j.x];
  if (c === undefined) return false;
  if (j.bomba === true) return bombaLista(e, e.turno);
  return c.dueno === e.turno || (c.dueno === 0 && c.granos === 0);
}

/** Si el jugador tiene la bomba cargada. */
export function bombaLista(e: EstadoDuelo, j: Jugador): boolean {
  return (e.carga[j - 1] ?? 0) >= e.config.cargaBomba;
}

/** Las jugadas válidas del jugador de turno, por filas (sin bomba). */
export function jugadasValidas(e: EstadoDuelo): Jugada[] {
  const r: Jugada[] = [];
  e.casillas.forEach((fila, y) => fila.forEach((_, x) => (jugadaValida(e, { x, y }) ? r.push({ x, y }) : undefined)));
  return r;
}

/** Arena total y casillas de cada jugador. */
export function recuento(casillas: EstadoDuelo['casillas']): { readonly granos: readonly [number, number]; readonly casillas: readonly [number, number] } {
  const granos: [number, number] = [0, 0];
  const n: [number, number] = [0, 0];
  for (const fila of casillas) {
    for (const c of fila) {
      if (c.dueno === 0) continue;
      const i = c.dueno - 1;
      granos[i] = (granos[i] ?? 0) + c.granos;
      n[i] = (n[i] ?? 0) + 1;
    }
  }
  return { granos, casillas: n };
}

/**
 * Juega `jugada` con el jugador de turno: pone un grano (la bomba pone uno en la casilla y otro en cada vecina, y todas
 * pasan a ser suyas) y resuelve los derrumbes por oleadas, todas a la vez como en el resto del juego. Una jugada no
 * válida no cambia nada (devuelve `null`).
 */
export function jugarDuelo(e: EstadoDuelo, jugada: Jugada): ResultadoJugada | null {
  if (!jugadaValida(e, jugada)) return null;
  const quien = e.turno;
  const { lado, umbral } = e.config;
  const t = e.casillas.map((f) => f.map((c) => ({ ...c })));
  const antes = e.casillas;
  const dar = (x: number, y: number): void => {
    const c = t[y]?.[x];
    if (c === undefined) return;
    c.granos += 1;
    c.dueno = quien;
  };
  dar(jugada.x, jugada.y);
  const carga: [number, number] = [e.carga[0], e.carga[1]];
  if (jugada.bomba === true) {
    for (const d of DIRECCIONES) dar(jugada.x + d.dx, jugada.y + d.dy);
    carga[quien - 1] = 0;
  }
  const trasPoner = t.map((f) => f.map((c) => ({ ...c })));
  const oleadas: Oleada[] = [];
  // Un tope generoso: en un montón con bordes la cadena siempre termina, pero así un error no cuelga el juego.
  for (let k = 0; k < lado * lado * 64; k++) {
    const caen: Coordenada[] = [];
    t.forEach((fila, y) => fila.forEach((c, x) => (c.granos >= umbral ? caen.push({ x, y }) : undefined)));
    if (caen.length === 0) break;
    for (const { x, y } of caen) {
      const c = t[y]?.[x];
      if (c === undefined) continue;
      c.granos -= 4;
      if (c.granos === 0) c.dueno = 0;
    }
    for (const { x, y } of caen) for (const d of DIRECCIONES) dar(x + d.dx, y + d.dy);
    oleadas.push({ derrumbes: caen, casillas: t.map((f) => f.map((c) => ({ ...c }))) });
  }
  // Cada oleada de más en la cadena carga la bomba (la bomba no se recarga con su propia cadena).
  if (jugada.bomba !== true) carga[quien - 1] = Math.min(e.config.cargaBomba, (carga[quien - 1] ?? 0) + Math.max(0, oleadas.length - 1));
  let conquistadas = 0;
  t.forEach((fila, y) => fila.forEach((c, x) => (c.dueno === quien && antes[y]?.[x]?.dueno === rival(quien) ? conquistadas++ : undefined)));
  const jugadas: [number, number] = [e.jugadas[0], e.jugadas[1]];
  jugadas[quien - 1] = (jugadas[quien - 1] ?? 0) + 1;
  let estado: EstadoDuelo = { ...e, casillas: t, turno: rival(quien), jugadas, carga };
  estado = evaluarFin(estado);
  return { estado, trasPoner, oleadas, conquistadas };
}

/** Fin: si los dos han jugado y uno se quedó sin casillas, gana el otro; al acabar los turnos, el de más arena. */
function evaluarFin(e: EstadoDuelo): EstadoDuelo {
  const r = recuento(e.casillas);
  const ambos = e.jugadas[0] > 0 && e.jugadas[1] > 0;
  if (ambos && r.casillas[0] === 0) return { ...e, fase: 'terminada', ganador: 2 };
  if (ambos && r.casillas[1] === 0) return { ...e, fase: 'terminada', ganador: 1 };
  if (e.jugadas[0] >= e.config.turnos && e.jugadas[1] >= e.config.turnos) {
    const [a, b] = r.granos;
    const ganador: Dueno = a > b ? 1 : b > a ? 2 : r.casillas[0] > r.casillas[1] ? 1 : r.casillas[1] > r.casillas[0] ? 2 : 0;
    return { ...e, fase: 'terminada', ganador };
  }
  // Sin jugada posible (no debería pasar: siempre hay una casilla propia), pierde quien no puede jugar.
  if (jugadasValidas(e).length === 0) return { ...e, fase: 'terminada', ganador: rival(e.turno) };
  return e;
}

/**
 * Valoración del tablero para `j`: arena y casillas propias menos las del rival, con un plus por casillas a punto
 * (umbral − 1) que el rival no puede tocar sin darte la cadena. Terminado, la victoria o la derrota mandan.
 */
export function valorarDuelo(e: EstadoDuelo, j: Jugador): number {
  if (e.fase === 'terminada') return e.ganador === j ? 1e6 : e.ganador === 0 ? 0 : -1e6;
  const r = recuento(e.casillas);
  const yo = j - 1;
  const otro = 1 - yo;
  let v = 10 * ((r.granos[yo] ?? 0) - (r.granos[otro] ?? 0)) + 6 * ((r.casillas[yo] ?? 0) - (r.casillas[otro] ?? 0));
  const u = e.config.umbral - 1;
  e.casillas.forEach((fila, y) =>
    fila.forEach((c, x) => {
      if (c.granos !== u || c.dueno === 0) return;
      // Una casilla a punto junto a otra a punto del rival: quien juegue primero ahí se la lleva.
      const vecinaRival = DIRECCIONES.some((d) => {
        const n = e.casillas[y + d.dy]?.[x + d.dx];
        return n !== undefined && n.dueno !== 0 && n.dueno !== c.dueno && n.granos === u;
      });
      const s = c.dueno === j ? 1 : -1;
      v += s * (vecinaRival ? (e.turno === c.dueno ? 8 : -8) : 3);
    }),
  );
  v += 5 * ((e.carga[yo] ?? 0) - (e.carga[otro] ?? 0));
  return v;
}

/**
 * La mejor jugada para el jugador de turno con búsqueda minimax de `profundidad` medias jugadas (poda alfa-beta).
 * Prueba también la bomba si está cargada. Desempata por el orden de las jugadas; `ruido` (0 a 1, con su propio
 * azar determinista) elige a veces otra de la mitad buena, para los rivales fáciles.
 */
export function mejorJugada(e: EstadoDuelo, profundidad: number, azar: (n: number) => number = () => 0, ruido = 0): Jugada | null {
  const yo = e.turno;
  const candidatas = (s: EstadoDuelo): Jugada[] => {
    const base = jugadasValidas(s);
    if (bombaLista(s, s.turno)) {
      s.casillas.forEach((fila, y) => fila.forEach((_, x) => base.push({ x, y, bomba: true })));
    }
    return base;
  };
  const buscar = (s: EstadoDuelo, n: number, alfa: number, beta: number): number => {
    if (n === 0 || s.fase === 'terminada') return valorarDuelo(s, yo);
    const maximiza = s.turno === yo;
    let a = alfa;
    let b = beta;
    let mejor = maximiza ? -Infinity : Infinity;
    for (const j of candidatas(s)) {
      const r = jugarDuelo(s, j);
      if (r === null) continue;
      const v = buscar(r.estado, n - 1, a, b);
      if (maximiza) {
        mejor = Math.max(mejor, v);
        a = Math.max(a, v);
      } else {
        mejor = Math.min(mejor, v);
        b = Math.min(b, v);
      }
      if (b <= a) break;
    }
    return mejor;
  };
  const puntuadas: { j: Jugada; v: number }[] = [];
  for (const j of candidatas(e)) {
    const r = jugarDuelo(e, j);
    if (r === null) continue;
    puntuadas.push({ j, v: buscar(r.estado, profundidad - 1, -Infinity, Infinity) });
  }
  if (puntuadas.length === 0) return null;
  puntuadas.sort((p, q) => q.v - p.v);
  if (ruido > 0 && azar(100) < ruido * 100) {
    const cuantas = Math.min(puntuadas.length, Math.max(4, Math.floor(puntuadas.length / 2)));
    return puntuadas[azar(cuantas)]?.j ?? puntuadas[0]?.j ?? null;
  }
  // Entre las empatadas en la mejor, una al azar (determinista), para que el rival no juegue siempre igual.
  const mejores = puntuadas.filter((p) => p.v === puntuadas[0]?.v);
  return mejores[azar(mejores.length)]?.j ?? null;
}

/** Un rival: nombre, cómo piensa y el tablero que propone (que se ve antes de jugar). */
export type RivalDuelo = {
  readonly id: string;
  readonly nombre: string;
  readonly lema: string;
  readonly profundidad: number;
  readonly ruido: number;
  readonly config: ConfigDuelo;
};

export const RIVALES_DUELO: readonly RivalDuelo[] = [
  { id: 'grano', nombre: 'Grano', lema: 'Aprende a mover la arena', profundidad: 1, ruido: 0.85, config: { ...DUELO_BASE } },
  { id: 'duna', nombre: 'Duna', lema: 'Juega a lo seguro', profundidad: 1, ruido: 0.45, config: { ...DUELO_BASE } },
  {
    id: 'polvora',
    nombre: 'Pólvora',
    lema: 'Hay barriles cargados: el primero que los toque se los lleva',
    profundidad: 1,
    ruido: 0,
    config: {
      ...DUELO_BASE,
      barriles: [
        { x: 1, y: 1, granos: 3 },
        { x: 3, y: 1, granos: 3 },
        { x: 1, y: 3, granos: 3 },
        { x: 3, y: 3, granos: 3 },
      ],
    },
  },
  { id: 'ciclon', nombre: 'Ciclón', lema: 'Piensa dos jugadas por delante', profundidad: 2, ruido: 0.2, config: { ...DUELO_BASE } },
  {
    id: 'volcan',
    nombre: 'Volcán',
    lema: 'El jefe: una corona de barriles en el centro',
    profundidad: 2,
    ruido: 0,
    config: {
      ...DUELO_BASE,
      lado: 6,
      turnos: 50,
      barriles: [
        { x: 2, y: 2, granos: 3 },
        { x: 3, y: 2, granos: 2 },
        { x: 2, y: 3, granos: 2 },
        { x: 3, y: 3, granos: 3 },
      ],
    },
  },
];

/** El azar del rival para `mejorJugada` (desempates y despistes), determinista a partir de una semilla. */
export function azarDuelo(semilla: number): (n: number) => number {
  let f: EstadoFlujo = derivarFlujo(semilla, 'mazo');
  return (n: number) => {
    if (n <= 1) return 0;
    const [v, g] = enteroEnRango(f, 0, n - 1);
    f = g;
    return v;
  };
}
