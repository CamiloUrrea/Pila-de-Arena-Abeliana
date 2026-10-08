import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { accionDeTecla, sueltaAceleracion } from '../src/entrada.ts';

const sinModificadores = { ctrl: false, alt: false, meta: false };
const tecla = (t: string) => accionDeTecla({ tecla: t, ...sinModificadores });

describe('accionDeTecla', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('la tecla %i selecciona el índice número − 1', (n) => {
    expect(tecla(String(n))).toEqual({ tipo: 'seleccionar', indice: n - 1 });
  });

  it('las flechas ciclan: izquierda −1 y derecha +1', () => {
    expect(tecla('ArrowLeft')).toEqual({ tipo: 'ciclar', direccion: -1 });
    expect(tecla('ArrowRight')).toEqual({ tipo: 'ciclar', direccion: 1 });
  });

  it.each(['z', 'Z', 'Backspace'])('%s deshace', (t) => {
    expect(tecla(t)).toEqual({ tipo: 'deshacer' });
  });

  it('+ (o su alias =) sube el ritmo y - lo baja', () => {
    expect(tecla('+')).toEqual({ tipo: 'ritmo', direccion: 1 });
    expect(tecla('=')).toEqual({ tipo: 'ritmo', direccion: 1 });
    expect(tecla('-')).toEqual({ tipo: 'ritmo', direccion: -1 });
  });

  it.each(['c', 'C'])('«%s» copia el registro', (t) => {
    expect(tecla(t)).toEqual({ tipo: 'copiar' });
  });

  it.each(['h', 'H', '?'])('«%s» abre o cierra la ayuda', (t) => {
    expect(tecla(t)).toEqual({ tipo: 'ayuda' });
  });

  it('Escape es «escape» (cierra la ayuda)', () => {
    expect(tecla('Escape')).toEqual({ tipo: 'escape' });
  });

  it.each(['r', 'R'])('«%s» continúa (otra ronda, siguiente ronda o nueva partida, según la fase)', (t) => {
    expect(tecla(t)).toEqual({ tipo: 'continuar' });
  });

  it('Intro acepta; su repetición automática (tecla mantenida) no hace nada', () => {
    expect(tecla('Enter')).toEqual({ tipo: 'aceptar' });
    expect(accionDeTecla({ tecla: 'Enter', ...sinModificadores, repetida: true })).toBeNull();
  });

  it('Espacio es «espacio», con su marca de repetición, porque mantenerlo acelera la cascada', () => {
    expect(tecla(' ')).toEqual({ tipo: 'espacio', repetida: false });
    expect(accionDeTecla({ tecla: ' ', ...sinModificadores, repetida: true })).toEqual({ tipo: 'espacio', repetida: true });
  });

  it('solo soltar Espacio deja de acelerar', () => {
    expect(sueltaAceleracion(' ')).toBe(true);
    for (const t of ['Enter', 'a', 'Shift', 'Spacebar', '']) expect(sueltaAceleracion(t)).toBe(false);
  });

  it.each(['0', 'a', 'x', 'Tab', 'Spacebar', '_', '*', 'ArrowUp', 'ArrowDown', 'Delete', '10', 'F1', ''])(
    'la tecla «%s» no está mapeada',
    (t) => {
      expect(tecla(t)).toBeNull();
    },
  );

  it.each([
    { ctrl: true, alt: false, meta: false },
    { ctrl: false, alt: true, meta: false },
    { ctrl: false, alt: false, meta: true },
    { ctrl: true, alt: true, meta: true },
  ])('con modificadores %o ninguna tecla hace nada', (mods) => {
    for (const t of ['1', '9', 'ArrowLeft', 'ArrowRight', 'z', 'Z', 'Backspace', 'Enter', ' ', '+', '=', '-', 'r', 'R', 'c', 'C', 'h', 'H', '?', 'Escape']) {
      expect(accionDeTecla({ tecla: t, ...mods })).toBeNull();
    }
  });

  it('propiedad: nunca lanza y solo devuelve acciones bien formadas', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 12 }), fc.boolean(), fc.boolean(), fc.boolean(), (t, ctrl, alt, meta) => {
        const accion = accionDeTecla({ tecla: t, ctrl, alt, meta });
        if (ctrl || alt || meta) expect(accion).toBeNull();
        if (accion?.tipo === 'seleccionar') expect(accion.indice).toBeGreaterThanOrEqual(0);
        if (accion?.tipo === 'seleccionar') expect(accion.indice).toBeLessThanOrEqual(8);
      }),
    );
  });
});
