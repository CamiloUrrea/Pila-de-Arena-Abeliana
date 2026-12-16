// Controles táctiles: los gestos (`gestos.ts`), el botón del ritmo y las pistas de toques en los textos.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CONFIG_INICIAL, aplicar, crearRonda } from '@pila/core';
import type { Estado } from '@pila/core';
import { GESTOS, SIN_GESTO, acelera, avanzarGesto, celdaDeGesto, empezarGesto, fichaArrastrada, moverFicha, moverGesto, soltarGesto } from '../src/gestos.ts';
import { RITMOS_BOTON, siguienteRitmoBoton } from '../src/ritmo.ts';
import { TEXTOS, describirAyuda, describirFinDeRonda, lineaInformacion } from '../src/textos.ts';

const { mantenerMs } = GESTOS;

describe('gestos durante una cascada', () => {
  it('un toque más corto que el umbral salta la cascada', () => {
    const g = empezarGesto({ tipo: 'cascada' }, 1000);
    expect(acelera(g)).toBe(false);
    expect(soltarGesto(g, 1000 + mantenerMs - 1)).toEqual({ tipo: 'saltar' });
  });

  it('mantener pulsado acelera desde el umbral, y al soltar no salta', () => {
    let g = empezarGesto({ tipo: 'cascada' }, 1000);
    g = avanzarGesto(g, 1000 + mantenerMs - 1);
    expect(acelera(g)).toBe(false);
    g = avanzarGesto(g, 1000 + mantenerMs);
    expect(acelera(g)).toBe(true);
    // Una vez acelerando sigue así, aunque el reloj no avance.
    expect(avanzarGesto(g, 0)).toBe(g);
    expect(soltarGesto(g, 1000 + mantenerMs + 500)).toEqual({ tipo: 'ninguna' });
  });

  it('soltar tarde sin que el ticker haya avanzado el gesto tampoco salta', () => {
    const g = empezarGesto({ tipo: 'cascada' }, 0);
    expect(soltarGesto(g, mantenerMs)).toEqual({ tipo: 'ninguna' });
  });

  it('propiedad: salta si y solo si se suelta antes del umbral', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e6 }), fc.integer({ min: 0, max: 5000 }), (inicio, duracion) => {
        const decision = soltarGesto(empezarGesto({ tipo: 'cascada' }, inicio), inicio + duracion);
        expect(decision.tipo).toBe(duracion < mantenerMs ? 'saltar' : 'ninguna');
      }),
    );
  });

  it('el umbral es un parámetro', () => {
    const g = empezarGesto({ tipo: 'cascada' }, 0);
    expect(soltarGesto(g, 100, { ...GESTOS, mantenerMs: 50 })).toEqual({ tipo: 'ninguna' });
    expect(acelera(avanzarGesto(g, 100, { ...GESTOS, mantenerMs: 500 }))).toBe(false);
  });
});

describe('gestos al colocar', () => {
  it('la vista previa sigue al dedo y al soltar se coloca en la última celda', () => {
    let g = empezarGesto({ tipo: 'celda', celda: { x: 1, y: 2 } }, 0);
    expect(celdaDeGesto(g)).toEqual({ x: 1, y: 2 });
    g = moverGesto(g, { x: 2, y: 2 });
    expect(celdaDeGesto(g)).toEqual({ x: 2, y: 2 });
    // Moverse dentro de la misma celda no crea un gesto nuevo (no hace falta redibujar).
    expect(moverGesto(g, { x: 2, y: 2 })).toBe(g);
    expect(soltarGesto(g, 10)).toEqual({ tipo: 'colocar', celda: { x: 2, y: 2 } });
    // No acelera nada.
    expect(acelera(avanzarGesto(g, 1e6))).toBe(false);
  });

  it('soltar fuera del tablero no coloca', () => {
    const g = moverGesto(empezarGesto({ tipo: 'celda', celda: { x: 0, y: 0 } }, 0), null);
    expect(celdaDeGesto(g)).toBeNull();
    expect(soltarGesto(g, 10)).toEqual({ tipo: 'cancelar' });
    // Volver al tablero antes de soltar sí coloca.
    expect(soltarGesto(moverGesto(g, { x: 3, y: 1 }), 20)).toEqual({ tipo: 'colocar', celda: { x: 3, y: 1 } });
  });

  it('cualquier otra pulsación no es un gesto', () => {
    const g = empezarGesto({ tipo: 'otro' }, 0);
    expect(g).toBe(SIN_GESTO);
    expect(soltarGesto(g, 1000)).toEqual({ tipo: 'ninguna' });
    expect(moverGesto(g, { x: 1, y: 1 })).toBe(g);
    expect(celdaDeGesto(g)).toBeNull();
    expect(acelera(g)).toBe(false);
  });
});

describe('arrastrar una ficha de la mano', () => {
  const { arrastreMinimoPx } = GESTOS;
  const origen = { x: 100, y: 500 };

  it('sin moverse es un toque y no arrastra nada', () => {
    const g = empezarGesto({ tipo: 'ficha', indice: 2, punto: origen }, 0);
    expect(fichaArrastrada(g)).toBeNull();
    expect(celdaDeGesto(g)).toBeNull();
    expect(soltarGesto(g, 50)).toEqual({ tipo: 'toque' });
  });

  it('moverse menos que el umbral sigue siendo un toque, aunque pase por una celda', () => {
    let g = empezarGesto({ tipo: 'ficha', indice: 0, punto: origen }, 0);
    g = moverFicha(g, { x: origen.x + arrastreMinimoPx - 1, y: origen.y }, { x: 1, y: 1 });
    expect(fichaArrastrada(g)).toBeNull();
    expect(celdaDeGesto(g)).toBeNull();
    expect(soltarGesto(g, 50)).toEqual({ tipo: 'toque' });
  });

  it('arrastrada hasta una celda, al soltar se coloca ahí el grano de esa ficha', () => {
    let g = empezarGesto({ tipo: 'ficha', indice: 3, punto: origen }, 0);
    g = moverFicha(g, { x: 100, y: 300 }, { x: 0, y: 2 });
    expect(fichaArrastrada(g)).toEqual({ indice: 3, punto: { x: 100, y: 300 } });
    expect(celdaDeGesto(g)).toEqual({ x: 0, y: 2 });
    g = moverFicha(g, { x: 150, y: 250 }, { x: 1, y: 1 });
    expect(soltarGesto(g, 900)).toEqual({ tipo: 'colocarFicha', indice: 3, celda: { x: 1, y: 1 } });
    // No acelera nada.
    expect(acelera(g)).toBe(false);
  });

  it('una vez arrastrada no vuelve a ser un toque, y fuera del tablero se cancela', () => {
    let g = empezarGesto({ tipo: 'ficha', indice: 1, punto: origen }, 0);
    g = moverFicha(g, { x: 100, y: 400 }, { x: 2, y: 2 });
    g = moverFicha(g, origen, null);
    expect(fichaArrastrada(g)).not.toBeNull();
    expect(soltarGesto(g, 10)).toEqual({ tipo: 'cancelar' });
  });

  it('sin cambios devuelve el mismo gesto, y no afecta a los demás gestos', () => {
    let g = empezarGesto({ tipo: 'ficha', indice: 0, punto: origen }, 0);
    g = moverFicha(g, { x: 100, y: 300 }, { x: 0, y: 0 });
    expect(moverFicha(g, { x: 100, y: 300 }, { x: 0, y: 0 })).toBe(g);
    const celda = empezarGesto({ tipo: 'celda', celda: { x: 0, y: 0 } }, 0);
    expect(moverFicha(celda, { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(celda);
    expect(moverFicha(SIN_GESTO, origen, null)).toBe(SIN_GESTO);
  });

  it('propiedad: es un arrastre si y solo si se alejó al menos el umbral', () => {
    fc.assert(
      fc.property(fc.integer({ min: -60, max: 60 }), fc.integer({ min: -60, max: 60 }), (dx, dy) => {
        const g = moverFicha(empezarGesto({ tipo: 'ficha', indice: 0, punto: origen }, 0), { x: origen.x + dx, y: origen.y + dy }, { x: 0, y: 0 });
        expect(fichaArrastrada(g) !== null).toBe(Math.hypot(dx, dy) >= arrastreMinimoPx);
      }),
    );
  });
});

describe('botón del ritmo', () => {
  it('recorre los ritmos del botón y vuelve al primero', () => {
    expect(RITMOS_BOTON).toEqual([0.5, 1, 2, 4]);
    let ritmo = 0.5;
    const vistos = [ritmo];
    for (let i = 0; i < RITMOS_BOTON.length; i++) {
      ritmo = siguienteRitmoBoton(ritmo);
      vistos.push(ritmo);
    }
    expect(vistos).toEqual([0.5, 1, 2, 4, 0.5]);
  });

  it('un ritmo que no es del botón pasa al siguiente que sí lo es', () => {
    expect(siguienteRitmoBoton(0.25)).toBe(0.5);
    expect(siguienteRitmoBoton(0.75)).toBe(1);
    expect(siguienteRitmoBoton(1.5)).toBe(2);
    expect(siguienteRitmoBoton(3)).toBe(4);
    expect(siguienteRitmoBoton(8)).toBe(0.5);
  });
});

/** Juega la ronda de `CONFIG_INICIAL` hasta el final colocando cada grano en la esquina. */
function rondaTerminada(): Estado {
  const creada = crearRonda(CONFIG_INICIAL, 7);
  if (!creada.ok) throw new Error('no se pudo crear la ronda');
  let estado = creada.valor.estado;
  for (let paso = 0; paso < 1000 && estado.fase === 'colocando'; paso++) {
    for (const [indice, grano] of estado.mano.entries()) {
      if (grano.celda !== null) continue;
      const r = aplicar(estado, { tipo: 'Colocar', indiceMano: indice, x: 0, y: 0 });
      if (!r.ok) throw new Error('no se pudo colocar');
      estado = r.valor.estado;
    }
    const r = aplicar(estado, { tipo: 'Confirmar' });
    if (!r.ok) throw new Error('no se pudo confirmar');
    estado = r.valor.estado;
  }
  return estado;
}

describe('textos con pantalla táctil', () => {
  it('la línea de la cascada habla de mantener pulsado y de tocar, no de teclas', () => {
    const base = { mensaje: null, descripcion: 'Normal', animando: true, narrada: false, repetible: false, factorAcelerar: '×4' } as const;
    expect(lineaInformacion({ ...base, entrada: 'tactil' })).toBe('Resolviendo… · Mantén pulsado: ×4 · Toca: saltar');
    expect(lineaInformacion(base)).toBe(TEXTOS.resolviendoConPista('×4'));
    expect(lineaInformacion(base)).toContain('Espacio');
  });

  it('con táctil no se menciona la tecla R: para eso está el botón «Repetir»', () => {
    const base = { mensaje: null, descripcion: 'Normal', animando: false, narrada: false, repetible: true, factorAcelerar: '×4' } as const;
    expect(lineaInformacion({ ...base, entrada: 'tactil' })).toBe('Normal');
    expect(lineaInformacion(base)).toBe(`Normal · ${TEXTOS.pistaRepetir}`);
  });

  it('el ritmo acelerado y la repetición, sin teclas', () => {
    expect(TEXTOS.ritmoAcelerado('×1', '×4', 'tactil')).toBe('ritmo ×1 · ×4');
    expect(TEXTOS.ritmoAcelerado('×1', '×4')).toContain('Espacio');
    expect(TEXTOS.repeticionTactil).not.toMatch(/Intro|Escape|clic/);
  });

  it('el botón del fin no lleva la tecla Enter', () => {
    const estado = rondaTerminada();
    const contexto = { modo: 'practica', sesion: 'Sesión: 1 partida' } as const;
    const teclado = describirFinDeRonda(estado, contexto);
    const tactil = describirFinDeRonda(estado, contexto, 'tactil');
    expect(teclado?.boton).toContain('Enter');
    expect(tactil?.boton).toBe(TEXTOS.otraRondaTactil);
    expect(tactil?.lineas).toEqual(teclado?.lineas);
  });

  it('la ayuda táctil habla de tocar, sin teclas', () => {
    const tactil = describirAyuda(CONFIG_INICIAL, 'tactil');
    const teclado = describirAyuda(CONFIG_INICIAL);
    expect(tactil.lineas).toHaveLength(teclado.lineas.length);
    expect(tactil.cierre).toMatch(/^Toca/);
    for (const texto of [...tactil.lineas, tactil.cierre]) expect(texto).not.toMatch(/\b(Espacio|Intro|Enter|Escape)\b|tecla R/);
  });
});
