import { describe, expect, it } from 'vitest';
import { CONFIG_INICIAL } from '@pila/core';
import { CURVA_PARTIDA } from '../src/partida.ts';
import type { Estado } from '@pila/core';
import { CLAVE_REGISTRO } from '../src/almacenamiento.ts';
import type { Almacen } from '../src/almacenamiento.ts';
import { accionContinuar, esFinDeRonda, faseDeFlujo } from '../src/flujo.ts';
import type { FaseFlujo } from '../src/flujo.ts';
import { continuacionValida, crearJuego } from '../src/juego.ts';
import { semillaDiaria } from '../src/diario.ts';
import { MONEDAS, leerProgreso } from '../src/progreso.ts';
import { TEXTOS } from '../src/textos.ts';
import type { Continuacion, InfoSesion, Juego, Ronda } from '../src/juego.ts';
import { GUIA } from '../src/parametros.ts';
import type { Modo } from '../src/parametros.ts';
import { CLAVE_CASCADAS_VISTAS } from '../src/preferencias.ts';
import { semillaDeRonda } from '../src/partida.ts';
import type { RegistroRonda } from '../src/registro.ts';

/** Almacén falso en memoria, como `localStorage`. */
function almacenFalso(inicial: Record<string, string> = {}): Almacen & { datos: Record<string, string> } {
  const datos = { ...inicial };
  return { datos, getItem: (k) => datos[k] ?? null, setItem: (k, v) => void (datos[k] = v), removeItem: (k) => void Reflect.deleteProperty(datos, k) };
}

/**
 * Banco de pruebas: el controlador con dobles. La escena falsa registra cada llamada y hace lo mismo que `render.ts`
 * al terminar una ronda: calcula la fase con `faseDeFlujo` (con la partida que recibió en `mostrarRonda`), avisa con
 * `alFinDeRonda` solo si `esFinDeRonda`, y al continuar pide `accionContinuar` de esa fase.
 */
function banco(modo: Modo, semilla = 7, almacen: Almacen = almacenFalso(), guia: boolean | null = null) {
  const rondas: Ronda[] = [];
  const sesiones: InfoSesion[] = [];
  const mensajes: string[] = [];
  const semillasUrl: number[] = [];
  let ayudas = 0;
  let aleatoria = 1000;
  let reloj = 0;
  const r = crearJuego({
    parametros: { semilla, modo, ritmo: 1, jugador: null, temblor: true, guia },
    sesion: 'beef0001',
    almacen,
    escena: {
      mostrarRonda: (ronda) => rondas.push(ronda),
      fijarSesion: (info) => sesiones.push(info),
      mostrarMensaje: (texto) => mensajes.push(texto),
      abrirAyuda: () => void ayudas++,
      ofrecerReanudar: () => undefined,
    },
    entorno: {
      ahoraMs: () => (reloj += 1000),
      fechaIso: () => '2026-10-08T00:00:00.000Z',
      fechaLocal: () => '2026-12-16',
      semillaAleatoria: () => ++aleatoria,
      cambiarSemilla: (s) => semillasUrl.push(s),
      copiar: () => Promise.resolve({ ok: true, valor: undefined }),
    },
  });
  if (!r.ok) throw new Error(`juego rechazado: ${r.error.motivo}`);
  const juego: Juego = r.valor;
  juego.iniciar();
  let fase: FaseFlujo = 'jugando';
  const ultima = (): Ronda => {
    const x = rondas.at(-1);
    if (x === undefined) throw new Error('la escena no recibió ninguna ronda');
    return x;
  };

  /** La ronda mostrada termina con `resultado`, como lo haría la escena tras su última cascada. */
  const terminar = (resultado: 'ganada' | 'perdida'): FaseFlujo => {
    const { ui, partida } = ultima();
    const meta = ui.estado.config.meta;
    const estado: Estado = { ...ui.estado, fase: resultado, puntos: resultado === 'ganada' ? meta : meta - 1, tiradasRestantes: 0 };
    juego.alConfirmar([{ tipo: 'OleadaTerminada', k: 1, derrumbes: 3, granosFuera: 1, puntosGanados: 100 }], estado);
    fase = faseDeFlujo({ animando: false, estado, partida });
    if (esFinDeRonda(fase)) juego.alFinDeRonda(estado);
    return fase;
  };

  /** Pulsa continuar (el botón del fin, Intro, Espacio o R) en la fase actual. */
  const continuar = (): Continuacion | null => {
    const accion = accionContinuar(fase);
    if (accion === 'otraRonda' || accion === 'siguienteRonda' || accion === 'nuevaPartida') {
      juego.alContinuar(accion);
      fase = 'jugando';
      return accion;
    }
    return null;
  };

  return { juego, rondas, sesiones, mensajes, semillasUrl, almacen, ultima, terminar, continuar, ayudas: () => ayudas };
}

const PARTIDA: Modo = { tipo: 'partida', ronda: 1 };
const lado = (r: Ronda): number => r.ui.estado.config.lado;

describe('regresión: «Siguiente ronda» tras ganar la ronda 1 (T3.7b)', () => {
  it('ganar la ronda 1 y continuar pide a la escena la ronda 2: 5×5, su configuración de la curva y su semilla derivada', () => {
    const b = banco(PARTIDA, 7);
    expect(lado(b.ultima())).toBe(4);
    expect(b.terminar('ganada')).toBe('rondaGanada');
    expect(b.continuar()).toBe('siguienteRonda');
    const segunda = b.ultima();
    expect(b.rondas).toHaveLength(2);
    expect(lado(segunda)).toBe(5);
    expect(segunda.ui.estado.config).toEqual(CURVA_PARTIDA.rondas[1]);
    expect(segunda.partida).toEqual({ semilla: 7, ronda: 2, rondas: 5, fase: 'jugando', poderes: [] });
    expect(b.juego.actual().semilla).toBe(semillaDeRonda(7, 2));
    expect(segunda.ui.estado.celdas).toHaveLength(5);
    // La siguiente ronda no cambia la semilla de la URL: es la misma partida.
    expect(b.semillasUrl).toEqual([]);
    expect(b.sesiones.at(-1)?.banda).toBe('Partida 1 · Ronda 2/5 · 5×5 · mejor 1/5');
  });
});

describe('partida completa', () => {
  it('5 rondas ganadas: cada una con el lado, la configuración y una semilla derivada distinta; luego, nueva partida desde la 1', () => {
    const b = banco(PARTIDA, 2026);
    const semillas: number[] = [];
    for (let r = 1; r <= 5; r++) {
      const ronda = b.ultima();
      const config = CURVA_PARTIDA.rondas[r - 1];
      expect(ronda.ui.estado.config).toEqual(config);
      expect(ronda.partida?.ronda).toBe(r);
      expect(b.juego.actual().semilla).toBe(semillaDeRonda(2026, r));
      semillas.push(b.juego.actual().semilla);
      expect(b.sesiones.at(-1)?.banda).toContain(`Ronda ${r}/5 · ${config?.lado}×${config?.lado}`);
      const fase = b.terminar('ganada');
      expect(fase).toBe(r < 5 ? 'rondaGanada' : 'partidaGanada');
      if (r < 5) expect(b.continuar()).toBe('siguienteRonda');
    }
    expect(new Set(semillas).size).toBe(5);
    expect(b.rondas.map(lado)).toEqual([4, 5, 5, 6, 6]);
    expect(b.juego.actual().partida?.fase).toBe('ganada');
    expect(b.sesiones.at(-1)?.resumen).toMatchObject({ rondasSuperadas: 5, rondaAlcanzada: 5 });

    // Nueva partida: desde la ronda 1, 4×4, con semilla nueva en la URL y la partida 2 en la banda.
    expect(b.continuar()).toBe('nuevaPartida');
    const nueva = b.ultima();
    expect(lado(nueva)).toBe(4);
    expect(nueva.partida).toEqual({ semilla: 1001, ronda: 1, rondas: 5, fase: 'jugando', poderes: [] });
    expect(b.semillasUrl).toEqual([1001]);
    expect(b.sesiones.at(-1)?.banda).toBe('Partida 2 · Ronda 1/5 · 4×4 · mejor 5/5');
  });

  it.each([1, 2, 3, 4, 5])('perder la ronda %i termina la partida, no ofrece la siguiente y la nueva empieza en la 1 (4×4)', (k) => {
    const b = banco(PARTIDA, 99);
    for (let r = 1; r < k; r++) {
      b.terminar('ganada');
      b.continuar();
    }
    expect(b.ultima().partida?.ronda).toBe(k);
    expect(b.terminar('perdida')).toBe('partidaPerdida');
    expect(accionContinuar('partidaPerdida')).not.toBe('siguienteRonda');
    expect(b.juego.actual().partida?.fase).toBe('perdida');
    // Aunque alguien pidiera la ronda siguiente, el controlador no la da.
    const antes = b.rondas.length;
    b.juego.alContinuar('siguienteRonda');
    expect(b.rondas).toHaveLength(antes);
    expect(b.sesiones.at(-1)?.resumen).toMatchObject({ rondasSuperadas: k - 1, rondaAlcanzada: k });

    expect(b.continuar()).toBe('nuevaPartida');
    expect(lado(b.ultima())).toBe(4);
    expect(b.ultima().partida).toMatchObject({ ronda: 1, fase: 'jugando' });
    expect(b.ultima().ui.estado.config).toEqual(CURVA_PARTIDA.rondas[0]);
  });
});

describe('revivir', () => {
  it('perder ofrece revivir una vez: repite la misma ronda (mismo estado inicial, mismos poderes) y la segunda derrota ya no', () => {
    const b = banco(PARTIDA, 99);
    b.terminar('ganada');
    b.continuar();
    const inicioRonda2 = b.ultima().ui.estado;
    const poderes = b.ultima().partida?.poderes;
    expect(b.terminar('perdida')).toBe('partidaPerdida');
    const antes = b.rondas.length;
    b.juego.alContinuar('revivir');
    expect(b.rondas).toHaveLength(antes + 1);
    expect(b.ultima().partida).toMatchObject({ ronda: 2, fase: 'jugando', revivida: true, poderes });
    expect(b.ultima().ui.estado).toEqual(inicioRonda2);
    expect(b.terminar('perdida')).toBe('partidaPerdida');
    b.juego.alContinuar('revivir');
    expect(b.rondas).toHaveLength(antes + 1);
    expect(b.continuar()).toBe('nuevaPartida');
    expect(b.ultima().partida).toMatchObject({ ronda: 1, fase: 'jugando' });
    expect(b.ultima().partida?.revivida).toBeUndefined();
  });
});

describe('desafío diario', () => {
  it('al terminar una partida se puede jugar la del día: misma semilla para la misma fecha, banda y mejor del día', () => {
    const b = banco(PARTIDA, 99);
    b.terminar('perdida');
    b.juego.alContinuar('desafioDiario');
    const diaria = b.ultima().partida;
    expect(diaria).toMatchObject({ ronda: 1, fase: 'jugando', diario: '2026-12-16', semilla: semillaDiaria('2026-12-16') });
    expect(b.sesiones.at(-1)?.banda).toContain('Desafío diario');
    b.terminar('ganada');
    b.continuar();
    b.terminar('perdida');
    expect(b.sesiones.at(-1)?.linea).toContain(TEXTOS.lineaDiario(1, 5));
    // Revivir sigue en el desafío diario, sin perder la fecha.
    b.juego.alContinuar('revivir');
    expect(b.ultima().partida).toMatchObject({ ronda: 2, diario: '2026-12-16', revivida: true });
  });

  it('no se puede pedir en mitad de una partida ni en práctica', () => {
    const b = banco(PARTIDA, 99);
    const antes = b.rondas.length;
    b.juego.alContinuar('desafioDiario');
    expect(b.rondas).toHaveLength(antes);
    expect(continuacionValida('desafioDiario', null)).toBe(false);
  });
});

describe('?ronda=N', () => {
  it.each([2, 4, 5])('?ronda=%i: la primera ronda ya usa el lado de esa ronda, y «Nueva partida» vuelve a empezar en ella', (n) => {
    const b = banco({ tipo: 'partida', ronda: n }, 5);
    const config = CURVA_PARTIDA.rondas[n - 1];
    expect(b.ultima().ui.estado.config).toEqual(config);
    expect(b.ultima().partida?.ronda).toBe(n);
    expect(b.sesiones.at(-1)?.banda).toContain(`Ronda ${n}/5 · ${config?.lado}×${config?.lado}`);
    b.terminar('perdida');
    expect(b.continuar()).toBe('nuevaPartida');
    expect(b.ultima().partida?.ronda).toBe(n);
    expect(b.ultima().ui.estado.config).toEqual(config);
  });
});

describe('modo práctica (?lado=N)', () => {
  it('rondas sueltas con el lado fijo y «Otra ronda», sin progresión, ganes o pierdas', () => {
    const b = banco({ tipo: 'practica', lado: 5 }, 11);
    for (const resultado of ['ganada', 'perdida', 'ganada'] as const) {
      expect(b.ultima().partida).toBeNull();
      expect(b.ultima().ui.estado.config).toEqual({ ...CONFIG_INICIAL, lado: 5 });
      expect(b.terminar(resultado)).toBe('fin');
      expect(b.continuar()).toBe('otraRonda');
    }
    expect(b.rondas.map(lado)).toEqual([5, 5, 5, 5]);
    expect(b.semillasUrl).toEqual([1001, 1002, 1003]);
    expect(b.sesiones.at(-1)?.banda).toBe('Práctica · Ronda 4 · 2 ganadas · semilla 1003 · lado 5');
    // En práctica no hay siguiente ronda ni nueva partida.
    const antes = b.rondas.length;
    b.juego.alContinuar('siguienteRonda');
    b.juego.alContinuar('nuevaPartida');
    expect(b.rondas).toHaveLength(antes);
  });
});

describe('registro de las rondas', () => {
  it('cada ronda de la partida se guarda con partida, rondaPartida y modo; pidioOtra solo al continuar', () => {
    const almacen = almacenFalso();
    const b = banco(PARTIDA, 3, almacen);
    b.terminar('ganada');
    // Al terminar, la ronda se registra sin pidioOtra; se marca al pulsar continuar.
    expect(b.juego.registros().at(-1)).toMatchObject({ partida: 1, rondaPartida: 1, modo: 'partida', pidioOtra: false });
    b.continuar();
    b.terminar('ganada');
    b.continuar();
    b.terminar('perdida');
    b.continuar();
    b.terminar('ganada');
    const registros = b.juego.registros();
    expect(registros.map((r) => [r.partida, r.rondaPartida, r.modo, r.resultado, r.pidioOtra])).toEqual([
      [1, 1, 'partida', 'ganada', true],
      [1, 2, 'partida', 'ganada', true],
      [1, 3, 'partida', 'perdida', true],
      [2, 1, 'partida', 'ganada', false],
    ]);
    expect(registros.map((r) => r.lado)).toEqual([4, 5, 5, 4]);
    expect(registros.map((r) => r.semilla)).toEqual([semillaDeRonda(3, 1), semillaDeRonda(3, 2), semillaDeRonda(3, 3), semillaDeRonda(1001, 1)]);
    expect(registros.map((r) => r.indice)).toEqual([1, 2, 3, 4]);
    expect(registros.every((r) => r.avalanchaMax === 3)).toBe(true);
    // Y se guardan en el almacén.
    const guardado = JSON.parse(almacen.datos[CLAVE_REGISTRO] ?? '{}') as { registros: RegistroRonda[] };
    expect(guardado.registros).toEqual(registros);
  });

  it('en práctica, el registro va sin partida ni ronda de partida', () => {
    const b = banco({ tipo: 'practica', lado: 4 });
    b.terminar('perdida');
    expect(b.juego.registros().at(-1)).toMatchObject({ partida: null, rondaPartida: null, modo: 'practica', lado: 4 });
  });

  it('si el registro guardado no se puede leer, avisa una vez y no lo sobrescribe', () => {
    const almacen = almacenFalso({ [CLAVE_REGISTRO]: 'no es json' });
    const b = banco(PARTIDA, 1, almacen);
    b.terminar('ganada');
    b.continuar();
    // Además del aviso del premio de la racha del día, uno solo del registro.
    expect(b.mensajes.filter((m) => !String(m).includes('monedas'))).toHaveLength(1);
    expect(almacen.datos[CLAVE_REGISTRO]).toBe('no es json');
    expect(b.juego.registros()).toHaveLength(1);
  });
});

describe('continuacionValida', () => {
  const p = (fase: 'jugando' | 'rondaGanada' | 'ganada' | 'perdida') => ({ semilla: 1, ronda: 2, rondas: 5, fase, poderes: [] });
  it('otra ronda solo en práctica; siguiente solo tras ganar una ronda; nueva partida solo con la partida terminada', () => {
    expect(continuacionValida('otraRonda', null)).toBe(true);
    expect(continuacionValida('otraRonda', p('rondaGanada'))).toBe(false);
    expect(continuacionValida('siguienteRonda', p('rondaGanada'))).toBe(true);
    for (const f of ['jugando', 'ganada', 'perdida'] as const) expect(continuacionValida('siguienteRonda', p(f))).toBe(false);
    expect(continuacionValida('siguienteRonda', null)).toBe(false);
    expect(continuacionValida('nuevaPartida', p('ganada'))).toBe(true);
    expect(continuacionValida('nuevaPartida', p('perdida'))).toBe(true);
    for (const f of ['jugando', 'rondaGanada'] as const) expect(continuacionValida('nuevaPartida', p(f))).toBe(false);
    expect(continuacionValida('nuevaPartida', null)).toBe(false);
  });

  it('revivir solo con la partida perdida y sin haber revivido antes', () => {
    expect(continuacionValida('revivir', p('perdida'))).toBe(true);
    expect(continuacionValida('revivir', { ...p('perdida'), revivida: true as const })).toBe(false);
    for (const f of ['jugando', 'rondaGanada', 'ganada'] as const) expect(continuacionValida('revivir', p(f))).toBe(false);
    expect(continuacionValida('revivir', null)).toBe(false);
  });
});

describe('esFinDeRonda', () => {
  it('avisa del fin en todos los fines (también los de partida) y en ningún otro momento', () => {
    expect(esFinDeRonda('fin')).toBe(true);
    expect(esFinDeRonda('rondaGanada')).toBe(true);
    expect(esFinDeRonda('partidaPerdida')).toBe(true);
    expect(esFinDeRonda('partidaGanada')).toBe(true);
    expect(esFinDeRonda('jugando')).toBe(false);
    expect(esFinDeRonda('animando')).toBe(false);
  });
});

/** Almacén que lanza en cada acceso, como un `localStorage` bloqueado. */
const almacenRoto: Almacen = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

describe('primer minuto: pistas en contexto en lugar de la ayuda', () => {
  it('la ayuda no se abre sola; las primeras tiradas de la partida llevan una pista por cascada vista', () => {
    const almacen = almacenFalso();
    const b = banco(PARTIDA, 1, almacen);
    expect(b.ayudas()).toBe(0);
    const umbral = b.ultima().ui.estado.config.umbral;
    expect(b.juego.pistaInicio('tactil')).toBe(TEXTOS.pistasInicio[0](umbral, true));
    expect(b.juego.pistaInicio('teclado')).toContain('Coloca');
    b.juego.alTerminarCascada(true);
    expect(b.juego.pistaInicio('tactil')).toBe(TEXTOS.pistasInicio[1]());
    b.juego.alTerminarCascada(true);
    b.juego.alTerminarCascada(true);
    expect(b.juego.pistaInicio('tactil')).toBeNull();
    // Se recuerda entre visitas.
    expect(banco(PARTIDA, 2, almacen).juego.pistaInicio('tactil')).toBeNull();
  });

  it('sin pistas en práctica', () => {
    expect(banco({ tipo: 'practica', lado: 4 }, 1).juego.pistaInicio('tactil')).toBeNull();
  });
});

describe('monedas y racha', () => {
  it('al abrir el juego se cobra el premio del día una vez y se avisa; las rondas dan monedas', () => {
    const almacen = almacenFalso();
    const b = banco(PARTIDA, 1, almacen);
    expect(b.mensajes.some((m) => String(m).includes('+10 monedas'))).toBe(true);
    expect(leerProgreso(almacen)).toEqual({ monedas: 10, ultimoDia: '2026-12-16', racha: 1 });
    b.terminar('ganada');
    expect(leerProgreso(almacen).monedas).toBeGreaterThanOrEqual(10 + MONEDAS.porRonda);
    expect(b.sesiones.at(-1)?.linea).toContain('racha 1 día');
    // Otra visita el mismo día no vuelve a cobrar.
    const otra = banco(PARTIDA, 2, almacen);
    expect(otra.mensajes.some((m) => String(m).includes('monedas'))).toBe(false);
  });
});

describe('guía de las primeras cascadas', () => {
  it(`las primeras ${GUIA.cascadas} cascadas con oleadas van guiadas; después ya no, y se recuerda entre visitas`, () => {
    const almacen = almacenFalso();
    const b = banco(PARTIDA, 1, almacen);
    const vistas: boolean[] = [];
    for (let i = 0; i < GUIA.cascadas + 2; i++) {
      vistas.push(b.juego.guiaActiva());
      b.juego.alTerminarCascada(true);
    }
    expect(vistas).toEqual([...Array<boolean>(GUIA.cascadas).fill(true), false, false]);
    expect(almacen.datos[CLAVE_CASCADAS_VISTAS]).toBe(String(GUIA.cascadas + 2));
    expect(banco(PARTIDA, 2, almacen).juego.guiaActiva()).toBe(false);
  });

  it('una cascada sin oleadas (solo las adiciones) no gasta la guía', () => {
    const b = banco(PARTIDA);
    for (let i = 0; i < 10; i++) b.juego.alTerminarCascada(false);
    expect(b.juego.guiaActiva()).toBe(true);
  });

  it('?guia=1 la fuerza siempre y ?guia=0 la quita siempre', () => {
    const siempre = banco(PARTIDA, 1, almacenFalso(), true);
    const nunca = banco(PARTIDA, 1, almacenFalso(), false);
    expect(nunca.juego.guiaActiva()).toBe(false);
    for (let i = 0; i < 10; i++) {
      siempre.juego.alTerminarCascada(true);
      expect(siempre.juego.guiaActiva()).toBe(true);
    }
  });

  it('con el almacén roto la guía se cuenta en memoria: se acaba igual tras las cascadas previstas', () => {
    const b = banco(PARTIDA, 1, almacenRoto);
    for (let i = 0; i < GUIA.cascadas; i++) b.juego.alTerminarCascada(true);
    expect(b.juego.guiaActiva()).toBe(false);
  });
});
