import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { DEFINICIONES_GRANOS } from '@pila/core';
import { CONFIG_INICIAL, crearRonda } from '@pila/core';
import { CURVA_PARTIDA } from '../src/partida.ts';
import type { Estado, MotivoIlegal } from '@pila/core';
import type { ErrorAlmacen } from '../src/almacenamiento.ts';
import type { ErrorCascada } from '../src/cascada.ts';
import type { ErrorExportacion } from '../src/exportacion.ts';
import type { ErrorParametro } from '../src/parametros.ts';
import type { ErrorControlador } from '../src/controlador.ts';
import {
  TEXTOS,
  describirDefinicion,
  describirError,
  describirContadorRonda,
  describirDerrumbes,
  describirFinDeRonda,
  describirGrano,
  describirLado,
  describirMazo,
  describirSesion,
  describirSesionPartidas,
  describirTiradas,
  formatearPuntos,
  lineasMazo,
} from '../src/textos.ts';

describe('describirGrano', () => {
  it('describe los tres tipos del MVP a partir de DEFINICIONES_GRANOS', () => {
    expect(describirGrano('normal')).toBe('Normal: +1 en la celda');
    expect(describirGrano('pesado')).toBe('Pesado: +2 en la celda');
    expect(describirGrano('explosivo')).toBe('Explosivo: +1 en la celda y +1 en cada vecina');
  });

  it('se genera de los datos: si cambian las adiciones, cambia la frase', () => {
    const definiciones = { ...DEFINICIONES_GRANOS, normal: { tipo: 'normal', adiciones: [{ dx: 0, dy: 0, cantidad: 3 }] } };
    expect(describirGrano('normal', definiciones)).toBe('Normal: +3 en la celda');
  });

  it.each([
    [
      'cruz',
      [
        { dx: 0, dy: 0, cantidad: 2 },
        { dx: -1, dy: -1, cantidad: 1 },
        { dx: 1, dy: -1, cantidad: 1 },
        { dx: -1, dy: 1, cantidad: 1 },
        { dx: 1, dy: 1, cantidad: 1 },
      ],
      'Cruz: +2 en la celda y +1 en cada diagonal',
    ],
    [
      'cohete',
      [
        { dx: 0, dy: -1, cantidad: 1 },
        { dx: 0, dy: -1, cantidad: 1 },
      ],
      'Cohete: +2 arriba',
    ],
    [
      'gancho',
      [
        { dx: 0, dy: 0, cantidad: 1 },
        { dx: 1, dy: 0, cantidad: 1 },
        { dx: 0, dy: 1, cantidad: 2 },
      ],
      'Gancho: +1 en la celda, +1 a la derecha y +2 abajo',
    ],
    ['vacio', [], 'Vacio: sin efecto'],
    ['lejano', [{ dx: 2, dy: 0, cantidad: 1 }], 'Lejano: +1 grano en otra celda'],
    [
      'raro',
      [
        { dx: 0, dy: 0, cantidad: 1 },
        { dx: 3, dy: -2, cantidad: 2 },
      ],
      'Raro: +3 granos repartidos en 2 celdas',
    ],
  ])('una definición ficticia «%s» da una frase coherente o el respaldo genérico', (tipo, adiciones, frase) => {
    expect(describirDefinicion({ tipo, adiciones })).toBe(frase);
  });

  it('propiedad: con cualquier definición no lanza y empieza por el nombre del tipo', () => {
    const adicion = fc.record({
      dx: fc.integer({ min: -3, max: 3 }),
      dy: fc.integer({ min: -3, max: 3 }),
      cantidad: fc.integer({ min: -3, max: 5 }),
    });
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 12 }), fc.array(adicion, { maxLength: 10 }), (tipo, adiciones) => {
        const frase = describirDefinicion({ tipo, adiciones });
        expect(frase.startsWith(`${tipo.charAt(0).toUpperCase()}${tipo.slice(1)}: `)).toBe(true);
        expect(frase.length).toBeGreaterThan(tipo.length + 2);
      }),
    );
  });

  it('los textos fijos de la interfaz están en español', () => {
    expect(TEXTOS.deshacer).toBe('Deshacer');
    expect(TEXTOS.manoCompleta).toBe('Mano completa: se confirma sola (o deshaz)');
    expect(TEXTOS.confirmar).toBe('Confirmar');
    expect(TEXTOS.resolviendo).toBe('Resolviendo…');
    expect(TEXTOS.resolviendoConPista('×4')).toBe('Resolviendo… · Mantén Espacio: ×4 · Intro o clic: saltar');
    expect(TEXTOS.ritmoAcelerado('×1', '×4')).toBe('ritmo ×1 · Espacio ×4');
    expect(TEXTOS.otraRonda).toBe('Otra ronda (Enter)');
    expect(TEXTOS.bandaPractica(1, 0, 42, 3)).toBe('Práctica · Ronda 1 · 0 ganadas · semilla 42 · lado 3');
    expect(TEXTOS.bandaPractica(2, 1, 42, 3)).toBe('Práctica · Ronda 2 · 1 ganada · semilla 42 · lado 3');
    expect(TEXTOS.bandaPractica(7, 4, 4294967295, 9, 'Ana')).toBe('Ana · Práctica · Ronda 7 · 4 ganadas · semilla 4294967295 · lado 9');
    expect(TEXTOS.bandaPartida({ jugador: null, partida: 1, ronda: 1, rondas: 5, lado: 3, mejorRonda: 0 })).toBe('Partida 1 · Ronda 1/5 · 3×3');
    expect(TEXTOS.bandaPartida({ jugador: 'Ana', partida: 2, ronda: 4, rondas: 5, lado: 6, mejorRonda: 5 })).toBe(
      'Ana · Partida 2 · Ronda 4/5 · 6×6 · mejor 5/5',
    );
    expect(TEXTOS.nuevaPartida).toBe('Nueva partida (Enter)');
    expect(TEXTOS.siguienteRonda(5)).toBe('Siguiente ronda (5×5)');
    expect(describirLado(6)).toBe('6×6');
    expect(TEXTOS.pistaCopiar).toBe('C: copiar registro');
    expect(TEXTOS.registroCopiado(3)).toBe('Registro copiado: 3 rondas');
    expect(TEXTOS.registroCopiado(1)).toBe('Registro copiado: 1 ronda');
    expect(TEXTOS.copiaFallida('sin permiso')).toBe('No se pudo copiar el registro: sin permiso');
  });
});

type ErrorPosible = ErrorControlador | ErrorCascada | ErrorAlmacen | ErrorExportacion | ErrorParametro;

/** Clave de cada error posible: su tipo o, para `AccionIlegal`, su motivo. */
type ClaveError = Exclude<ErrorPosible['tipo'], 'AccionIlegal'> | MotivoIlegal;

const ilegal = (motivo: MotivoIlegal): ErrorPosible => ({ tipo: 'AccionIlegal', motivo });

/**
 * Un ejemplo de cada error conocido. El tipo `Record<ClaveError, …>` obliga a añadir aquí cualquier error nuevo
 * del controlador o del núcleo: si falta uno, esta prueba deja de compilar.
 */
const ERRORES: Readonly<Record<ClaveError, ErrorPosible>> = {
  SinGranoSeleccionado: { tipo: 'SinGranoSeleccionado' },
  GranoNoSeleccionable: { tipo: 'GranoNoSeleccionable', indice: 3 },
  NoEsLaUltimaColocacion: { tipo: 'NoEsLaUltimaColocacion', indice: 1 },
  GranoNoColocado: { tipo: 'GranoNoColocado', indice: 2 },
  ResolucionNoTermino: { tipo: 'ResolucionNoTermino', topeOleadas: 1000 },
  CascadaInvalida: { tipo: 'CascadaInvalida', motivo: 'Derrumbe de (1, 1), que no está en OleadaIniciada 1' },
  AlmacenNoDisponible: { tipo: 'AlmacenNoDisponible', detalle: 'QuotaExceededError' },
  RegistroIlegible: { tipo: 'RegistroIlegible', detalle: 'Unexpected token' },
  VersionDesconocida: { tipo: 'VersionDesconocida', version: '7' },
  EstructuraInvalida: { tipo: 'EstructuraInvalida' },
  SinPortapapeles: { tipo: 'SinPortapapeles' },
  CopiaFallida: { tipo: 'CopiaFallida', detalle: 'NotAllowedError' },
  ParametroInvalido: { tipo: 'ParametroInvalido', campo: 'jugador', recibido: 'a,b', mensaje: 'El jugador debe tener de 1 a 24 caracteres.' },
  FaseIncorrecta: ilegal('FaseIncorrecta'),
  IndiceManoInvalido: ilegal('IndiceManoInvalido'),
  GranoYaColocado: ilegal('GranoYaColocado'),
  CeldaFueraDeRejilla: ilegal('CeldaFueraDeRejilla'),
  NadaQueDeshacer: ilegal('NadaQueDeshacer'),
  ManoIncompleta: ilegal('ManoIncompleta'),
};

describe('describirError', () => {
  it.each(Object.entries(ERRORES))('%s tiene un mensaje en español', (_, error) => {
    const mensaje = describirError(error);
    expect(mensaje.length).toBeGreaterThan(10);
    // Frase en español: empieza en mayúscula, termina en punto y no es el respaldo de error desconocido.
    expect(mensaje).toMatch(/^[A-ZÁÉÍÓÚÑ]/);
    expect(mensaje.endsWith('.')).toBe(true);
    expect(mensaje).not.toContain('desconocido');
  });

  it('cada error tiene un mensaje distinto', () => {
    const mensajes = Object.values(ERRORES).map(describirError);
    expect(new Set(mensajes).size).toBe(mensajes.length);
  });

  it('ManoIncompleta pide colocar todos los granos', () => {
    expect(describirError(ERRORES.ManoIncompleta)).toBe('Coloca todos los granos antes de confirmar.');
  });

  it('ResolucionNoTermino y CascadaInvalida son errores internos', () => {
    expect(describirError(ERRORES.ResolucionNoTermino)).toMatch(/^Error interno/);
    expect(describirError(ERRORES.CascadaInvalida)).toMatch(/^Error interno/);
  });

  it('NoEsLaUltimaColocacion explica cómo deshacer', () => {
    expect(describirError(ERRORES.NoEsLaUltimaColocacion)).toBe('Solo se puede deshacer la última colocación: usa Deshacer.');
  });
});

describe('describirFinDeRonda', () => {
  const estado = (): Estado => {
    const r = crearRonda(CONFIG_INICIAL, 1);
    if (!r.ok) throw new Error('configuración inválida');
    return r.valor.estado;
  };

  const practica = { modo: 'practica', sesion: 'Sesión: 2 de 3 ganadas · racha 1 · mejor racha 2' } as const;
  const resumen = { rondasSuperadas: 3, rondaAlcanzada: 4, puntosAcumulados: 17_550, avalanchaMax: 23 };
  const enPartida = (ronda: number, rondaInicial = 1) => ({
    modo: 'partida' as const,
    partida: { semilla: 1, ronda, rondas: 5, fase: 'jugando' as const, poderes: [] },
    resumen: { ...resumen, rondaAlcanzada: ronda, rondasSuperadas: ronda - rondaInicial },
    sesion: 'Sesión: 2 partidas · mejor ronda 5 de 5',
  });

  it('práctica, ronda ganada: título, puntos sobre la meta, tiradas usadas, sesión y «Otra ronda»', () => {
    expect(describirFinDeRonda({ ...estado(), fase: 'ganada', puntos: 523_450, tiradasRestantes: 2 }, practica)).toEqual({
      titulo: 'RONDA GANADA',
      exito: true,
      lineas: ['5234,5 / 50', 'Tiradas usadas: 3 de 5', practica.sesion, ''],
      boton: 'Otra ronda (Enter)',
    });
  });

  it('práctica, ronda perdida, con todas las tiradas usadas', () => {
    expect(describirFinDeRonda({ ...estado(), fase: 'perdida', puntos: 4_007, tiradasRestantes: 0 }, practica)).toEqual({
      titulo: 'RONDA PERDIDA',
      exito: false,
      lineas: ['40,07 / 50', 'Tiradas usadas: 5 de 5', practica.sesion, ''],
      boton: 'Otra ronda (Enter)',
    });
  });

  const enemigosDe = (ronda: number): number => (CURVA_PARTIDA.rondas[ronda - 1]?.horda?.llegadas ?? []).reduce((s, l) => s + l.length, 0);

  it('partida, ronda 3 ganada: anuncia la ronda 4 (6×6) con su horda y ofrece «Siguiente ronda (6×6)»', () => {
    expect(describirFinDeRonda({ ...estado(), fase: 'ganada', puntos: 5_000, tiradasRestantes: 1 }, enPartida(3))).toEqual({
      titulo: 'RONDA 3 GANADA',
      exito: true,
      lineas: ['50 / 50', 'Tiradas usadas: 4 de 5', `Siguiente: ronda 4 de 5 · 6×6 · ${enemigosDe(4)} enemigos`, 'Elige un poder para el resto de la partida:'],
      boton: 'Siguiente ronda (6×6)',
    });
  });

  it.each([1, 2, 3, 4])('partida, ronda %i ganada: el botón y la línea anuncian el lado y la meta de la siguiente', (ronda) => {
    const siguiente = CURVA_PARTIDA.rondas[ronda];
    const t = describirFinDeRonda({ ...estado(), fase: 'ganada' }, enPartida(ronda));
    expect(t?.boton).toBe(`Siguiente ronda (${siguiente?.lado}×${siguiente?.lado})`);
    expect(t?.lineas[2]).toBe(`Siguiente: ronda ${ronda + 1} de 5 · ${siguiente?.lado}×${siguiente?.lado} · ${enemigosDe(ronda + 1)} enemigos`);
  });

  it.each([1, 2, 3, 4, 5])('partida perdida en la ronda %i: resumen y «Nueva partida», nunca «Siguiente ronda»', (ronda) => {
    const t = describirFinDeRonda({ ...estado(), fase: 'perdida', puntos: 4_007 }, enPartida(ronda));
    expect(t?.titulo).toBe('PARTIDA PERDIDA');
    expect(t?.exito).toBe(false);
    expect(t?.boton).toBe('Nueva partida (Enter)');
    expect(t?.lineas).toEqual([
      `Ronda ${ronda} de 5: 40,07 / 50`,
      `Rondas superadas: ${ronda - 1} de 5`,
      'Puntos acumulados: 175,5 · mayor avalancha: 23 derrumbes',
      'Sesión: 2 partidas · mejor ronda 5 de 5',
    ]);
  });

  it('partida ganada (la ronda 8): título de éxito, resumen y «Nueva partida»', () => {
    const t = describirFinDeRonda({ ...estado(), fase: 'ganada', puntos: 5_100 }, enPartida(8));
    expect(t?.titulo).toBe('PARTIDA GANADA');
    expect(t?.exito).toBe(true);
    expect(t?.boton).toBe('Nueva partida (Enter)');
    expect(t?.lineas[1]).toBe('Rondas superadas: 7 de 5');
  });

  it('el resumen usa el singular con un solo derrumbe', () => {
    const contexto = { ...enPartida(2), resumen: { ...resumen, avalanchaMax: 1 } };
    expect(describirFinDeRonda({ ...estado(), fase: 'perdida' }, contexto)?.lineas[2]).toBe('Puntos acumulados: 175,5 · mayor avalancha: 1 derrumbe');
    expect(describirDerrumbes(0)).toBe('0 derrumbes');
  });

  it.each([1, 3, 12])('el contador de ronda %i', (n) => {
    expect(describirContadorRonda(n)).toBe(`Ronda ${n}`);
  });

  it('con la ronda en juego no hay texto de fin', () => {
    expect(describirFinDeRonda(estado(), practica)).toBeNull();
    expect(describirFinDeRonda(estado(), enPartida(3))).toBeNull();
  });

  it('formatearPuntos usa aritmética entera, coma decimal y sin ceros sobrantes', () => {
    expect([0, 5, 10, 100, 150, 175, 200, 4007, 523_450].map(formatearPuntos)).toEqual([
      '0',
      '0,05',
      '0,1',
      '1',
      '1,5',
      '1,75',
      '2',
      '40,07',
      '5234,5',
    ]);
    expect(formatearPuntos(-150)).toBe('−1,5');
  });
});

describe('describirMazo y describirTiradas', () => {
  it('el mazo con sus recuentos por tipo, con los nombres generados de los datos', () => {
    expect(describirMazo({ total: 17, porTipo: { normal: 12, pesado: 3, explosivo: 2 } })).toBe(
      'Mazo 17 · Normal 12 · Pesado 3 · Explosivo 2',
    );
    expect(describirMazo({ total: 0, porTipo: { normal: 0, pesado: 0, explosivo: 0 } })).toBe(
      'Mazo 0 · Normal 0 · Pesado 0 · Explosivo 0',
    );
    expect(lineasMazo({ total: 4, porTipo: { normal: 0, pesado: 4, explosivo: 0 } })).toEqual([
      'Mazo 4',
      'Normal 0',
      'Pesado 4',
      'Explosivo 0',
    ]);
  });

  it('los nombres del mazo coinciden con los de describirGrano', () => {
    for (const tipo of ['normal', 'pesado', 'explosivo'] as const) {
      const nombre = describirGrano(tipo).split(':')[0];
      expect(describirMazo({ total: 1, porTipo: { normal: 0, pesado: 0, explosivo: 0, [tipo]: 1 } })).toContain(`${nombre} 1`);
    }
  });

  it.each<[number, number, string]>([
    [5, 5, 'Tiradas 5/5'],
    [5, 3, 'Tiradas 3/5'],
    [5, 0, 'Tiradas 0/5'],
    [1, 1, 'Tiradas 1/1'],
  ])('tiradas %i con %i restantes: «%s»', (total, restantes, texto) => {
    expect(describirTiradas({ total, restantes })).toBe(texto);
  });
});

describe('estadísticas de la sesión', () => {
  it('«Sesión: G de R ganadas · racha A · mejor racha M»', () => {
    expect(describirSesion({ rondas: 3, ganadas: 2, perdidas: 1, rachaActual: 1, mejorRacha: 2, pidioOtra: 2, partidas: 0, mejorRonda: 0 })).toBe(
      'Sesión: 2 de 3 ganadas · racha 1 · mejor racha 2',
    );
    expect(describirSesion({ rondas: 0, ganadas: 0, perdidas: 0, rachaActual: 0, mejorRacha: 0, pidioOtra: 0, partidas: 0, mejorRonda: 0 })).toBe(
      'Sesión: 0 de 0 ganadas · racha 0 · mejor racha 0',
    );
  });

  it('en partidas: «Sesión: N partidas · mejor ronda M de 8», con singular y sin mejor ronda al empezar', () => {
    const base = { rondas: 5, ganadas: 4, perdidas: 1, rachaActual: 0, mejorRacha: 4, pidioOtra: 4 };
    expect(describirSesionPartidas({ ...base, partidas: 1, mejorRonda: 5 }, 8)).toBe('Sesión: 1 partida · mejor ronda 5 de 8');
    expect(describirSesionPartidas({ ...base, partidas: 3, mejorRonda: 8 }, 8)).toBe('Sesión: 3 partidas · mejor ronda 8 de 8');
    expect(describirSesionPartidas({ ...base, partidas: 0, mejorRonda: 0 }, 8)).toBe('Sesión: 0 partidas');
  });

  it('los errores nuevos tienen su mensaje; el de un parámetro es el suyo', () => {
    expect(describirError(ERRORES.AlmacenNoDisponible)).toContain('no está disponible');
    expect(describirError(ERRORES.SinPortapapeles)).toBe('Este navegador no permite copiar al portapapeles.');
    expect(describirError(ERRORES.ParametroInvalido)).toBe('El jugador debe tener de 1 a 24 caracteres.');
  });
});
