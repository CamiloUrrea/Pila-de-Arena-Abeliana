import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { LADO_POR_DEFECTO, leerParametros, semillaAleatoria, urlConSemilla } from '../src/parametros.ts';
import { RITMOS } from '../src/ritmo.ts';

const SEMILLA_INYECTADA = 777;
const generar = (): number => SEMILLA_INYECTADA;
const leer = (busqueda: string) => leerParametros(busqueda, generar);

describe('parámetros de la URL', () => {
  it('lee valores válidos: ?semilla=2026&lado=4', () => {
    expect(leer('?semilla=2026&lado=4')).toEqual({ ok: true, valor: { semilla: 2026, modo: { tipo: 'practica', lado: 4 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
  });

  it('acepta los extremos: semilla 0 y 4294967295, lado 1 y 9; también sin «?»', () => {
    expect(leer('semilla=0&lado=1')).toEqual({ ok: true, valor: { semilla: 0, modo: { tipo: 'practica', lado: 1 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
    expect(leer('?semilla=4294967295&lado=9')).toEqual({ ok: true, valor: { semilla: 4294967295, modo: { tipo: 'practica', lado: 9 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
  });

  it('sin parámetros es una partida desde la ronda 1 con la semilla de la función inyectada; con ?lado=, modo práctica', () => {
    expect(LADO_POR_DEFECTO).toBe(3);
    expect(leer('')).toEqual({ ok: true, valor: { semilla: SEMILLA_INYECTADA, modo: { tipo: 'partida', ronda: 1 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
    expect(leer('?lado=5')).toEqual({ ok: true, valor: { semilla: SEMILLA_INYECTADA, modo: { tipo: 'practica', lado: 5 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
  });

  it('solo llama a la función de semilla cuando la URL no trae una', () => {
    let llamadas = 0;
    const contar = (): number => {
      llamadas++;
      return 1;
    };
    leerParametros('?semilla=5', contar);
    expect(llamadas).toBe(0);
    leerParametros('?lado=4', contar);
    expect(llamadas).toBe(1);
  });

  it('ignora los parámetros desconocidos', () => {
    expect(leer('?modo=rapido&semilla=9&x=&lado=2&debug')).toEqual({ ok: true, valor: { semilla: 9, modo: { tipo: 'practica', lado: 2 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
  });

  it.each(['0', '10', '3.5', 'tres', '', '-1', '+3', ' 3', '3e0'])('rechaza lado=%j con un mensaje claro', (lado) => {
    const r = leer(`?lado=${encodeURIComponent(lado)}&semilla=1`);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores).toHaveLength(1);
      expect(r.errores[0]?.campo).toBe('lado');
      expect(r.errores[0]?.recibido).toBe(lado);
      expect(r.errores[0]?.mensaje).toBe(`El lado debe ser un número entero de 1 a 9; se recibió «${lado}».`);
    }
  });

  it.each(['-1', '1.5', '4294967296', '99999999999999999999', 'abc', ''])('rechaza semilla=%j con un mensaje claro', (semilla) => {
    const r = leer(`?semilla=${encodeURIComponent(semilla)}`);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.map((e) => e.campo)).toEqual(['semilla']);
      expect(r.errores[0]?.mensaje).toBe(`La semilla debe ser un número entero de 0 a 4294967295; se recibió «${semilla}».`);
    }
  });

  it('informa de los dos errores a la vez', () => {
    const r = leer('?semilla=x&lado=0');
    expect(r.ok ? [] : r.errores.map((e) => e.campo)).toEqual(['lado', 'semilla']);
  });

  it('propiedad: cualquier par válido se lee tal cual', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), fc.integer({ min: 1, max: 9 }), (semilla, lado) => {
        expect(leer(`?lado=${lado}&semilla=${semilla}`)).toEqual({ ok: true, valor: { semilla, modo: { tipo: 'practica', lado }, ritmo: 1, jugador: null, temblor: true, guia: null } });
      }),
    );
  });
});

describe('parámetro ritmo', () => {
  it('lee ?ritmo=2 y, sin él, usa 1', () => {
    expect(leer('?semilla=1&ritmo=2')).toEqual({ ok: true, valor: { semilla: 1, modo: { tipo: 'partida', ronda: 1 }, ritmo: 2, jugador: null, temblor: true, guia: null } });
    expect(leer('?semilla=1')).toEqual({ ok: true, valor: { semilla: 1, modo: { tipo: 'partida', ronda: 1 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
  });

  it.each(RITMOS.map((r) => [r]))('acepta el ritmo permitido %d, con punto o con coma', (r) => {
    expect(leer(`?semilla=1&ritmo=${r}`)).toEqual({ ok: true, valor: { semilla: 1, modo: { tipo: 'partida', ronda: 1 }, ritmo: r, jugador: null, temblor: true, guia: null } });
    const conComa = String(r).replace('.', ',');
    expect(leer(`?semilla=1&ritmo=${encodeURIComponent(conComa)}`)).toEqual({ ok: true, valor: { semilla: 1, modo: { tipo: 'partida', ronda: 1 }, ritmo: r, jugador: null, temblor: true, guia: null } });
  });

  it.each(['0', '-1', '5', '1.2', '1,2', 'rapido', '', ' 1', '2e0', '0.30', '+2', '1.'])('rechaza ritmo=%j con un mensaje claro', (ritmo) => {
    const r = leer(`?semilla=1&ritmo=${encodeURIComponent(ritmo)}`);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.map((e) => e.campo)).toEqual(['ritmo']);
      expect(r.errores[0]?.recibido).toBe(ritmo);
      expect(r.errores[0]?.mensaje).toBe(
        `El ritmo debe ser uno de estos valores: 0,25; 0,5; 0,75; 1; 1,5; 2; 3; 4; se recibió «${ritmo}».`,
      );
    }
  });

  it('acepta valores equivalentes escritos con ceros de más, como 0.50', () => {
    expect(leer('?semilla=1&ritmo=0.50')).toEqual({ ok: true, valor: { semilla: 1, modo: { tipo: 'partida', ronda: 1 }, ritmo: 0.5, jugador: null, temblor: true, guia: null } });
  });
});

describe('urlConSemilla', () => {
  it('sustituye la semilla existente y conserva lado, ritmo y desconocidos en su orden', () => {
    expect(urlConSemilla('?lado=4&semilla=7&ritmo=2&modo=x', 99)).toBe('?lado=4&semilla=99&ritmo=2&modo=x');
    expect(urlConSemilla('?semilla=1&lado=5', 2)).toBe('?semilla=2&lado=5');
  });

  it('añade la semilla al final si no había, también sin «?» o con la consulta vacía', () => {
    expect(urlConSemilla('?lado=4&ritmo=0.5', 12)).toBe('?lado=4&ritmo=0.5&semilla=12');
    expect(urlConSemilla('lado=3', 0)).toBe('?lado=3&semilla=0');
    expect(urlConSemilla('', 4294967295)).toBe('?semilla=4294967295');
  });

  it('no duplica la semilla aunque la URL la repita', () => {
    const r = urlConSemilla('?semilla=1&lado=2&semilla=3', 5);
    expect(new URLSearchParams(r).getAll('semilla')).toEqual(['5']);
    expect(new URLSearchParams(r).get('lado')).toBe('2');
  });

  it('escapa los valores y conserva los desconocidos tal cual', () => {
    const r = urlConSemilla('?nota=a%20b%26c&lado=3', 8);
    const p = new URLSearchParams(r);
    expect(p.get('nota')).toBe('a b&c');
    expect(p.get('semilla')).toBe('8');
    expect(r).not.toContain(' ');
  });

  it('el resultado se lee de vuelta con leerParametros con la semilla nueva y el resto igual', () => {
    const r = leer(urlConSemilla('?lado=6&ritmo=3&semilla=1', 31337));
    expect(r).toEqual({ ok: true, valor: { semilla: 31337, modo: { tipo: 'practica', lado: 6 }, ritmo: 3, jugador: null, temblor: true, guia: null } });
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 4294967296])('con la semilla inválida %d no lanza y deja la consulta igual', (s) => {
    expect(() => urlConSemilla('?lado=4&semilla=7', s)).not.toThrow();
    expect(urlConSemilla('?lado=4&semilla=7', s)).toBe('?lado=4&semilla=7');
  });

  it('propiedad: con cualquier semilla válida, el lado y el ritmo se conservan', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), fc.integer({ min: 1, max: 9 }), (s, lado) => {
        const p = new URLSearchParams(urlConSemilla(`?lado=${lado}&ritmo=2`, s));
        expect([p.get('lado'), p.get('ritmo'), p.get('semilla')]).toEqual([String(lado), '2', String(s)]);
        expect([...p.keys()]).toEqual(['lado', 'ritmo', 'semilla']);
      }),
    );
  });
});

describe('semillaAleatoria', () => {
  it('da enteros de 32 bits sin signo', () => {
    for (let i = 0; i < 20; i++) {
      const s = semillaAleatoria();
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(0xffffffff);
    }
  });
});

describe('parámetro jugador', () => {
  it.each(['Ana', 'José', 'María-José', 'Ana Luz', 'p_07', 'Ñandú', 'Zoë 2', 'x', 'abcdefghijklmnopqrstuvwx'])(
    'acepta jugador=%j',
    (jugador) => {
      expect(leer(`?semilla=1&jugador=${encodeURIComponent(jugador)}`)).toEqual({
        ok: true,
        valor: { semilla: 1, modo: { tipo: 'partida', ronda: 1 }, ritmo: 1, jugador, temblor: true, guia: null },
      });
    },
  );

  it('normaliza los acentos escritos con marcas combinadas (NFC)', () => {
    const r = leer(`?semilla=1&jugador=${encodeURIComponent('Jose\u0301')}`);
    expect(r.ok && r.valor.jugador).toBe('José');
  });

  it('sin jugador es null', () => {
    expect(leer('?semilla=1')).toEqual({ ok: true, valor: { semilla: 1, modo: { tipo: 'partida', ronda: 1 }, ritmo: 1, jugador: null, temblor: true, guia: null } });
  });

  it.each(['', '   ', 'abcdefghijklmnopqrstuvwxy', 'Ana,Luz', 'Ana"', "O'Neil", 'a/b', '<b>x</b>', 'tab\tx', 'a;b', 'Ana\nLuz'])(
    'rechaza jugador=%j con un mensaje claro',
    (jugador) => {
      const r = leer(`?semilla=1&jugador=${encodeURIComponent(jugador)}`);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.errores.map((e) => e.campo)).toEqual(['jugador']);
        expect(r.errores[0]?.tipo).toBe('ParametroInvalido');
        expect(r.errores[0]?.mensaje).toBe(
          `El jugador debe tener de 1 a 24 caracteres entre letras, cifras, espacio, guion y guion bajo; se recibió «${jugador}».`,
        );
      }
    },
  );

  it('urlConSemilla conserva el jugador', () => {
    const r = urlConSemilla(`?jugador=${encodeURIComponent('María José')}&lado=4&semilla=1`, 9);
    expect(leer(r)).toEqual({ ok: true, valor: { semilla: 9, modo: { tipo: 'practica', lado: 4 }, ritmo: 1, jugador: 'María José', temblor: true, guia: null } });
  });
});

describe('leerParametros: partida (?ronda=) y modo práctica (?lado=)', () => {
  const leer = (busqueda: string) => leerParametros(busqueda, () => 77);
  const modo = (busqueda: string) => {
    const r = leer(busqueda);
    return r.ok ? r.valor.modo : null;
  };

  it('sin ?ronda= ni ?lado= es una partida desde la ronda 1', () => {
    expect(modo('')).toEqual({ tipo: 'partida', ronda: 1 });
    expect(modo('?semilla=5&ritmo=2&temblor=0&jugador=Ana')).toEqual({ tipo: 'partida', ronda: 1 });
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('?ronda=%i empieza la partida en esa ronda', (n) => {
    expect(modo(`?ronda=${n}&semilla=3`)).toEqual({ tipo: 'partida', ronda: n });
  });

  it('?lado= es el modo práctica, sin progresión', () => {
    expect(modo('?lado=6')).toEqual({ tipo: 'practica', lado: 6 });
  });

  it.each(['0', '9', '-1', '2.5', 'cuatro', '', ' 3', '+4', '04x'])('rechaza ronda=%j con un mensaje en español', (n) => {
    const r = leer(`?ronda=${encodeURIComponent(n)}`);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.map((e) => e.campo)).toEqual(['ronda']);
      expect(r.errores[0]?.recibido).toBe(n);
      expect(r.errores[0]?.mensaje).toBe(`La ronda debe ser un número entero de 1 a 8; se recibió «${n}».`);
    }
  });

  it('?ronda= y ?lado= juntos son un error que explica que no se combinan', () => {
    const r = leer('?ronda=4&lado=5');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.map((e) => e.campo)).toEqual(['ronda']);
      expect(r.errores[0]?.mensaje).toBe('La ronda (partida) y el lado (modo práctica) no se pueden usar juntos: quita uno de los dos.');
    }
  });

  it('con ?ronda= y ?lado= inválidos a la vez, informa de los dos y de la combinación', () => {
    const r = leer('?ronda=0&lado=0');
    expect(r.ok ? [] : r.errores.map((e) => e.campo)).toEqual(['lado', 'ronda', 'ronda']);
  });

  it('urlConSemilla conserva ?ronda= para la partida nueva', () => {
    expect(urlConSemilla('?ronda=4&semilla=1&ritmo=2', 9)).toBe('?ronda=4&semilla=9&ritmo=2');
    expect(modo(urlConSemilla('?ronda=4&semilla=1', 9))).toEqual({ tipo: 'partida', ronda: 4 });
  });
});
