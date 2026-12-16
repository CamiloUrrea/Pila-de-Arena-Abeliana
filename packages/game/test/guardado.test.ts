import { describe, expect, it } from 'vitest';
import { aplicar, serializar } from '@pila/core';
import { CURVA_PARTIDA } from '../src/partida.ts';
import type { Estado } from '@pila/core';
import type { Almacen } from '../src/almacenamiento.ts';
import { faseDeFlujo, interpretarAceptar, interpretarAyuda, interpretarEspacio, permitida } from '../src/flujo.ts';
import {
  CLAVE_PARTIDA,
  borrarPartida,
  guardarPartida,
  leerPartida,
  mismaConfig,
  retomarPartida,
  seguimientoAGuardar,
} from '../src/guardado.ts';
import type { PartidaGuardada } from '../src/guardado.ts';
import { crearJuego } from '../src/juego.ts';
import type { Juego, Ronda } from '../src/juego.ts';
import type { Modo } from '../src/parametros.ts';
import { semillaDeRonda } from '../src/partida.ts';
import type { EstadoPartida } from '../src/partida.ts';
import { seguimientoNuevo } from '../src/registro.ts';
import type { OfertaReanudar } from '../src/textos.ts';
import { jugar } from './bot.ts';

function almacenFalso(inicial: Record<string, string> = {}): Almacen & { datos: Record<string, string> } {
  const datos = { ...inicial };
  return {
    datos,
    getItem: (k) => datos[k] ?? null,
    setItem: (k, v) => void (datos[k] = v),
    removeItem: (k) => void Reflect.deleteProperty(datos, k),
  };
}

const roto: Almacen = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

const SEMILLA = 2026;
const PARTIDA: EstadoPartida = { semilla: SEMILLA, ronda: 1, rondas: CURVA_PARTIDA.rondas.length, fase: 'jugando', poderes: [] };

/** Las tiradas de una ronda 1 real de la partida `SEMILLA`, jugadas al azar (la ronda 1 de la curva, 4×4). */
const RONDA_1 = CURVA_PARTIDA.rondas[0] ?? CURVA_PARTIDA.rondas[1];
const LADO_1 = RONDA_1?.lado ?? 0;
const tiradas = jugar(LADO_1, semillaDeRonda(SEMILLA, 1), 11, 3, RONDA_1);

/** Un guardado tras la tirada `i` (desde 0) de esa ronda. */
function guardadoTras(i: number): PartidaGuardada {
  const t = tiradas[i];
  if (t === undefined) throw new Error('faltan tiradas');
  const s = { ...seguimientoNuevo({ semilla: semillaDeRonda(SEMILLA, 1), lado: LADO_1, inicioMs: 0 }), tiradas: i + 1 };
  return { partida: PARTIDA, estado: t.despues, seguimiento: seguimientoAGuardar(s, 5000) };
}

describe('guardar y leer la partida', () => {
  it('hay tiradas para probar y la ronda sigue en juego tras la primera', () => {
    expect(tiradas.length).toBeGreaterThanOrEqual(2);
    expect(tiradas[0]?.despues.fase).toBe('colocando');
  });

  it('sin nada guardado, leer da null', () => {
    expect(leerPartida(almacenFalso())).toEqual({ ok: true, valor: null });
  });

  it('ida y vuelta exacta: la partida, el estado del núcleo (con su azar) y el seguimiento', () => {
    const almacen = almacenFalso();
    const g = guardadoTras(0);
    expect(guardarPartida(almacen, g).ok).toBe(true);
    const leido = leerPartida(almacen);
    expect(leido).toEqual({ ok: true, valor: g });
    if (!leido.ok || leido.valor === null) throw new Error('no se leyó');
    expect(serializar(leido.valor.estado)).toBe(serializar(g.estado));
  });

  it('la partida revivida se guarda y se lee como revivida', () => {
    const almacen = almacenFalso();
    const g = guardadoTras(0);
    const revivida = { ...g, partida: { ...g.partida, revivida: true as const, diario: '2026-12-16' } };
    guardarPartida(almacen, revivida);
    expect(leerPartida(almacen)).toEqual({ ok: true, valor: revivida });
  });

  it('seguir jugando tras retomar da lo mismo que sin guardar (mismo azar, mismas manos)', () => {
    const almacen = almacenFalso();
    guardarPartida(almacen, guardadoTras(0));
    const leido = leerPartida(almacen);
    if (!leido.ok || leido.valor === null) throw new Error('no se leyó');
    const retomada = retomarPartida(leido.valor, 9000);
    if (!retomada.ok) throw new Error('no se retomó');
    // La tirada 2 de la partida original, colocando los mismos granos en las mismas celdas sobre el estado retomado.
    const original = tiradas[1];
    if (original === undefined) throw new Error('falta la tirada 2');
    let estado: Estado = retomada.valor.ronda.ui.estado;
    for (const [indiceMano, grano] of original.antes.mano.entries()) {
      if (grano.celda === null) throw new Error('grano sin colocar');
      const paso = aplicar(estado, { tipo: 'Colocar', indiceMano, x: grano.celda.x, y: grano.celda.y });
      if (!paso.ok) throw new Error('colocación rechazada');
      estado = paso.valor.estado;
    }
    const paso = aplicar(estado, { tipo: 'Confirmar' });
    if (!paso.ok) throw new Error('confirmación rechazada');
    expect(paso.valor.estado).toEqual(original.despues);
    expect(paso.valor.eventos).toEqual(original.eventos);
  });

  it('retomar en juego: la misma ronda, el primer grano seleccionado y la duración sigue contando lo ya jugado', () => {
    const g = guardadoTras(1);
    const r = retomarPartida(g, 100_000);
    if (!r.ok) throw new Error('no se retomó');
    expect(r.valor.ronda.ui).toEqual({ estado: g.estado, seleccionado: 0 });
    expect(r.valor.ronda.partida).toEqual(PARTIDA);
    expect(r.valor.ronda.semilla).toBe(semillaDeRonda(SEMILLA, 1));
    expect(r.valor.seguimiento.tiradas).toBe(2);
    expect(r.valor.seguimiento.inicioMs).toBe(100_000 - 5000);
    expect(r.valor.seguimiento.excluidoMs).toBe(0);
  });

  it('retomar tras ganar una ronda vuelve a su fin, para elegir el poder: la misma ronda, ganada, y su seguimiento', () => {
    const t = tiradas[0];
    if (t === undefined) throw new Error('falta la tirada');
    const ganada: Estado = { ...t.despues, fase: 'ganada', puntos: t.despues.config.meta };
    const g: PartidaGuardada = { ...guardadoTras(0), partida: { ...PARTIDA, fase: 'rondaGanada' }, estado: ganada };
    const r = retomarPartida(g, 7);
    if (!r.ok) throw new Error('no se retomó');
    expect(r.valor.ronda.partida).toEqual({ ...PARTIDA, fase: 'rondaGanada' });
    expect(r.valor.ronda.ui.estado).toEqual(ganada);
    expect(r.valor.ronda.semilla).toBe(semillaDeRonda(SEMILLA, 1));
    expect(r.valor.seguimiento.tiradas).toBe(g.seguimiento.tiradas);
  });

  it('seguimientoAGuardar descuenta las repeticiones y nunca da un tiempo negativo', () => {
    const s = { ...seguimientoNuevo({ semilla: 1, lado: 3, inicioMs: 1000 }), excluidoMs: 500 };
    expect(seguimientoAGuardar(s, 4000).jugadoMs).toBe(2500);
    expect(seguimientoAGuardar(s, 0).jugadoMs).toBe(0);
    expect(seguimientoAGuardar(s, Number.NaN).jugadoMs).toBe(0);
  });

  it('borrar quita el guardado', () => {
    const almacen = almacenFalso();
    guardarPartida(almacen, guardadoTras(0));
    expect(borrarPartida(almacen).ok).toBe(true);
    expect(almacen.datos[CLAVE_PARTIDA]).toBeUndefined();
  });

  it('con un almacén roto no lanza: da GuardadoNoDisponible', () => {
    expect(guardarPartida(roto, guardadoTras(0))).toMatchObject({ ok: false, error: { tipo: 'GuardadoNoDisponible' } });
    expect(leerPartida(roto)).toMatchObject({ ok: false, error: { tipo: 'GuardadoNoDisponible' } });
    expect(borrarPartida(roto)).toMatchObject({ ok: false, error: { tipo: 'GuardadoNoDisponible' } });
  });

  it('mismaConfig compara campo a campo', () => {
    const [a, b] = CURVA_PARTIDA.rondas;
    if (a === undefined || b === undefined) throw new Error('curva vacía');
    expect(mismaConfig(a, { ...a })).toBe(true);
    expect(mismaConfig(a, b)).toBe(false);
    expect(mismaConfig(a, { ...a, mazo: { ...a.mazo, explosivo: a.mazo.explosivo + 1 } })).toBe(false);
  });
});

describe('guardados que no se pueden retomar', () => {
  const valido = (): Record<string, unknown> => {
    const almacen = almacenFalso();
    guardarPartida(almacen, guardadoTras(0));
    return JSON.parse(almacen.datos[CLAVE_PARTIDA] ?? '') as Record<string, unknown>;
  };
  const conPartida = (cambios: Partial<EstadoPartida>): Record<string, unknown> => ({ ...valido(), partida: { ...PARTIDA, ...cambios } });
  const t0 = tiradas[0];
  if (t0 === undefined) throw new Error('falta la tirada');

  const casos: [string, string][] = [
    ['no es JSON', '{'],
    ['formato desconocido', JSON.stringify({ ...valido(), formato: 2 })],
    ['la curva tiene otro número de rondas', JSON.stringify(conPartida({ rondas: 9 }))],
    ['ronda fuera de la curva', JSON.stringify(conPartida({ ronda: 9 }))],
    ['ronda ganada que era la última', JSON.stringify(conPartida({ ronda: 8, fase: 'rondaGanada' }))],
    ['partida terminada', JSON.stringify(conPartida({ fase: 'perdida' }))],
    ['estado del núcleo corrupto', JSON.stringify({ ...valido(), estado: '{"formato":1}' })],
    ['configuración que no es la de la ronda', JSON.stringify(conPartida({ ronda: 2 }))],
    ['fase del estado incoherente', JSON.stringify(conPartida({ fase: 'rondaGanada' }))],
    ['seguimiento de otra ronda', JSON.stringify({ ...valido(), seguimiento: { ...guardadoTras(0).seguimiento, semilla: 1 } })],
    ['seguimiento con un recuento negativo', JSON.stringify({ ...valido(), seguimiento: { ...guardadoTras(0).seguimiento, tiradas: -1 } })],
  ];
  it.each(casos)('%s: GuardadoInvalido, sin lanzar', (_, texto) => {
    expect(leerPartida(almacenFalso({ [CLAVE_PARTIDA]: texto }))).toMatchObject({ ok: false, error: { tipo: 'GuardadoInvalido' } });
  });
});

describe('fase reanudar del flujo', () => {
  const t = tiradas[0];
  if (t === undefined) throw new Error('falta la tirada');
  it('tapa todo, también la ayuda y una cascada', () => {
    expect(faseDeFlujo({ animando: true, estado: t.despues, partida: PARTIDA, ayuda: true, reanudar: true })).toBe('reanudar');
  });
  it('solo acepta retomar o descartar; Intro y Espacio retoman, H y Escape no hacen nada', () => {
    expect(permitida('reanudar', 'retomar')).toBe(true);
    expect(permitida('reanudar', 'descartarGuardado')).toBe(true);
    expect(permitida('reanudar', 'colocar')).toBe(false);
    expect(permitida('reanudar', 'abrirAyuda')).toBe(false);
    expect(interpretarAceptar('reanudar')).toBe('retomar');
    expect(interpretarEspacio('reanudar', false)).toBe('retomar');
    expect(interpretarEspacio('reanudar', true)).toBeNull();
    expect(interpretarAyuda('reanudar', 'ayuda')).toBeNull();
    expect(interpretarAyuda('reanudar', 'escape')).toBeNull();
  });
});

/** El controlador con dobles, sobre un almacén dado: lo que pide a la escena y lo que cambia de la URL. */
function juegoSobre(almacen: Almacen, modo: Modo = { tipo: 'partida', ronda: 1 }, semilla = SEMILLA) {
  const rondas: Ronda[] = [];
  const ofertas: OfertaReanudar[] = [];
  const mensajes: string[] = [];
  const semillasUrl: number[] = [];
  let ayudas = 0;
  const r = crearJuego({
    parametros: { semilla, modo, ritmo: 1, jugador: null, temblor: true, guia: null },
    sesion: 'feed0003',
    almacen,
    escena: {
      mostrarRonda: (ronda) => rondas.push(ronda),
      fijarSesion: () => undefined,
      mostrarMensaje: (texto) => mensajes.push(texto),
      abrirAyuda: () => void ayudas++,
      ofrecerReanudar: (o) => ofertas.push(o),
    },
    entorno: {
      ahoraMs: () => 1000,
      fechaIso: () => '2026-12-05T00:00:00.000Z',
      fechaLocal: () => '2026-12-16',
      semillaAleatoria: () => 4242,
      cambiarSemilla: (s) => semillasUrl.push(s),
      copiar: () => Promise.resolve({ ok: true, valor: undefined }),
    },
  });
  if (!r.ok) throw new Error('juego rechazado');
  const juego: Juego = r.valor;
  juego.iniciar();
  return { juego, rondas, ofertas, mensajes, semillasUrl, ayudas: () => ayudas };
}

describe('el controlador guarda, ofrece y borra la partida', () => {
  const t = tiradas[0];
  if (t === undefined) throw new Error('falta la tirada');

  it('tras una tirada que no termina la ronda, guarda; al volver a abrir ofrece retomarla y «Continuar» sigue con ella', () => {
    const almacen = almacenFalso();
    const a = juegoSobre(almacen);
    a.juego.alConfirmar(t.eventos, t.despues);
    expect(almacen.datos[CLAVE_PARTIDA]).toBeDefined();

    const b = juegoSobre(almacen, { tipo: 'partida', ronda: 1 }, 1);
    expect(b.ofertas).toEqual([
      {
        ronda: 1,
        rondas: 5,
        lado: LADO_1,
        puntos: t.despues.puntos,
        meta: t.despues.config.meta,
        tiradasRestantes: t.despues.tiradasRestantes,
        tiradas: t.despues.config.tiradas,
      },
    ]);
    // La escena muestra la ronda guardada debajo del panel; la ayuda de la primera visita no se abre encima.
    expect(b.rondas.at(-1)?.ui.estado).toEqual(t.despues);
    expect(b.ayudas()).toBe(0);
    b.juego.alRetomar('continuar');
    expect(b.semillasUrl).toEqual([SEMILLA]);
    expect(b.rondas).toHaveLength(1);
    expect(b.juego.actual().ui.estado).toEqual(t.despues);
    // Contestar otra vez no hace nada.
    b.juego.alRetomar('nueva');
    expect(b.rondas).toHaveLength(1);
  });

  it('«Nueva partida» borra el guardado y empieza otra con semilla nueva', () => {
    const almacen = almacenFalso();
    juegoSobre(almacen).juego.alConfirmar(t.eventos, t.despues);
    const b = juegoSobre(almacen);
    b.juego.alRetomar('nueva');
    expect(almacen.datos[CLAVE_PARTIDA]).toBeUndefined();
    expect(b.semillasUrl).toEqual([4242]);
    expect(b.juego.actual().partida).toEqual({ semilla: 4242, ronda: 1, rondas: 5, fase: 'jugando', poderes: [] });
    expect(b.rondas).toHaveLength(2);
  });

  it('perder la ronda borra el guardado', () => {
    const almacen = almacenFalso();
    const a = juegoSobre(almacen);
    a.juego.alConfirmar(t.eventos, t.despues);
    a.juego.alConfirmar(t.eventos, { ...t.despues, fase: 'perdida', tiradasRestantes: 0 });
    expect(almacen.datos[CLAVE_PARTIDA]).toBeUndefined();
    expect(juegoSobre(almacen).ofertas).toEqual([]);
  });

  it('ganar una ronda que no es la última guarda la partida; al retomar se vuelve a su fin, para elegir el poder', () => {
    const almacen = almacenFalso();
    const a = juegoSobre(almacen);
    // Una ronda ganada coherente: la horda acabada.
    const av = t.despues.avalancha;
    if (av === undefined) throw new Error('la ronda 1 es de Avalancha');
    const llegadas = t.despues.config.horda?.llegadas.length ?? 0;
    const ganada = { ...t.despues, fase: 'ganada' as const, avalancha: { ...av, enemigos: [], pendientes: [], turno: llegadas } };
    a.juego.alConfirmar(t.eventos, ganada);
    const b = juegoSobre(almacen);
    expect(b.ofertas).toMatchObject([{ ronda: 1, lado: LADO_1, puntos: ganada.puntos }]);
    expect(b.juego.actual().partida).toEqual({ semilla: SEMILLA, ronda: 1, rondas: 5, fase: 'rondaGanada', poderes: [] });
  });

  it('el modo práctica no guarda nada ni ofrece nada', () => {
    const almacen = almacenFalso();
    juegoSobre(almacen, { tipo: 'practica', lado: 3 }).juego.alConfirmar(t.eventos, t.despues);
    expect(almacen.datos[CLAVE_PARTIDA]).toBeUndefined();
    guardarPartida(almacen, guardadoTras(0));
    expect(juegoSobre(almacen, { tipo: 'practica', lado: 3 }).ofertas).toEqual([]);
  });

  it('un guardado inválido se borra y se avisa; la partida empieza normal', () => {
    const almacen = almacenFalso({ [CLAVE_PARTIDA]: '{' });
    const b = juegoSobre(almacen);
    expect(b.ofertas).toEqual([]);
    expect(almacen.datos[CLAVE_PARTIDA]).toBeUndefined();
    expect(b.mensajes.some((m) => m.includes('no se puede retomar'))).toBe(true);
  });

  it('con un almacén roto avisa una sola vez (al abrir) de que no se guardará, y sigue', () => {
    const b = juegoSobre(roto);
    b.juego.alConfirmar(t.eventos, t.despues);
    b.juego.alConfirmar(t.eventos, t.despues);
    expect(b.mensajes.filter((m) => m.includes('No se puede guardar la partida'))).toHaveLength(1);
  });
});
