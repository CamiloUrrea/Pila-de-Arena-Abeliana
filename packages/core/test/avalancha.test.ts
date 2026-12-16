import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ENEMIGOS, IDS_ENEMIGO, accionesLegales, aplicar, crearRonda, deserializar, serializar, validarConfig, validarEstado } from '../src/index.ts';
import { DANO_FIEBRE, pasoAvalancha } from '../src/avalancha.ts';
import type { Accion, Config, Estado, Evento, Horda, IdEnemigo } from '../src/index.ts';

const BASE: Config = {
  lado: 4,
  umbral: 4,
  tiradas: 60,
  tamanoMano: 4,
  siembra: { min: 0, max: 2 },
  mazo: { normal: 20, pesado: 6, explosivo: 4 },
  meta: 1_000_000,
  multiplicadorPorOleada: 50,
  topeOleadas: 1000,
  horda: { vidas: 2, llegadas: [['escarabajo']] },
};

const conHorda = (horda: Horda, extra: Partial<Config> = {}): Config => ({ ...BASE, ...extra, horda });

function crear(config: Config, semilla = 7): { estado: Estado; eventos: readonly Evento[] } {
  const r = crearRonda(config, semilla);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.valor;
}

/** Coloca toda la mano en `(x, y)` y confirma. */
function jugarEn(estado: Estado, x: number, y: number): { estado: Estado; eventos: readonly Evento[] } {
  let e = estado;
  const eventos: Evento[] = [];
  for (let i = 0; i < e.mano.length; i++) {
    const p = aplicar(e, { tipo: 'Colocar', indiceMano: i, x, y });
    if (!p.ok) throw new Error(JSON.stringify(p.error));
    e = p.valor.estado;
  }
  const c = aplicar(e, { tipo: 'Confirmar' });
  if (!c.ok) throw new Error(JSON.stringify(c.error));
  eventos.push(...c.valor.eventos);
  return { estado: c.valor.estado, eventos };
}

describe('Avalancha: configuración', () => {
  it('acepta una horda válida y rechaza las inválidas', () => {
    expect(validarConfig(BASE).ok).toBe(true);
    const error = (c: Config) => (validarConfig(c).ok ? null : (validarConfig(c) as { error: { campo: string } }).error.campo);
    expect(error(conHorda({ vidas: 0, llegadas: [['escarabajo']] }))).toBe('horda.vidas');
    expect(error(conHorda({ vidas: 1, llegadas: [] }))).toBe('horda.llegadas');
    expect(error(conHorda({ vidas: 1, llegadas: [[], []] }))).toBe('horda.llegadas');
    expect(error(conHorda({ vidas: 1, llegadas: [['dragon' as IdEnemigo]] }))).toBe('horda.llegadas[0][0]');
    expect(error(conHorda({ vidas: 1, llegadas: [['escarabajo']] }, { tiradas: 3 }))).toBe('tiradas');
  });

  it('los enemigos son datos con vida, ritmo y filas positivos', () => {
    for (const id of IDS_ENEMIGO) {
      const d = ENEMIGOS[id];
      expect(d.id).toBe(id);
      for (const v of [d.vida, d.avanzaCada, d.filas]) expect(Number.isInteger(v) && v >= 1).toBe(true);
    }
  });
});

describe('Avalancha: llegada', () => {
  it('los primeros enemigos llegan a la fila de arriba y aplanan su celda', () => {
    const { estado, eventos } = crear(conHorda({ vidas: 3, llegadas: [['escarabajo', 'avispa']] }));
    const a = estado.avalancha;
    expect(a?.vidas).toBe(3);
    expect(a?.enemigos.map((e) => [e.tipo, e.y, e.vida])).toEqual(
      expect.arrayContaining([
        ['escarabajo', 0, 2],
        ['avispa', 0, 1],
      ]),
    );
    for (const e of a?.enemigos ?? []) expect(estado.celdas[0]?.[e.x]).toBe(0);
    expect(eventos.filter((e) => e.tipo === 'EnemigoLlega')).toHaveLength(2);
    expect(eventos.at(-1)?.tipo).toBe('ManoRobada');
    expect(validarEstado(estado).ok).toBe(true);
  });

  it('sin horda, el estado no tiene avalancha (ronda clásica)', () => {
    const clasica: Config = { ...BASE, tiradas: 5, meta: 5000 };
    delete (clasica as { horda?: Horda }).horda;
    expect(crear(clasica).estado.avalancha).toBeUndefined();
  });

  it('los que no caben en la fila de arriba esperan', () => {
    const { estado } = crear(conHorda({ vidas: 1, llegadas: [Array<IdEnemigo>(6).fill('caparazon')] }));
    expect(estado.avalancha?.enemigos).toHaveLength(4);
    expect(estado.avalancha?.pendientes).toEqual(['caparazon', 'caparazon']);
  });
});

describe('Avalancha: daño, avance y fin', () => {
  const a0 = (enemigos: Estado['avalancha'] extends infer A ? (A extends { enemigos: infer E } ? E : never) : never) => ({
    vidas: 2,
    turno: 0,
    enemigos,
    pendientes: [],
    siguienteId: 10,
    derrotados: 0,
    escapados: 0,
    flujo: [1, 2, 3, 4] as const,
  });
  const vacia = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const sinDerrumbes = vacia;
  const horda: Horda = { vidas: 2, llegadas: [[]] };

  it('cada derrumbe de su celda quita uno de vida; sin vida, cae', () => {
    const derrumbes = [
      [0, 0, 0],
      [0, 2, 0],
      [0, 0, 0],
    ];
    const p = pasoAvalancha(horda, a0([{ id: 1, tipo: 'escarabajo', x: 1, y: 1, vida: 2, espera: 0 }]), vacia, derrumbes);
    expect(p.eventos).toEqual([
      { tipo: 'EnemigoDanado', id: 1, x: 1, y: 1, dano: 2, vida: 0 },
      { tipo: 'EnemigoDerrotado', id: 1, x: 1, y: 1 },
    ]);
    expect(p.avalancha.enemigos).toEqual([]);
    expect(p.avalancha.derrotados).toBe(1);
  });

  it('en fiebre, cada derrumbe quita DANO_FIEBRE vidas', () => {
    const derrumbes = [
      [0, 0, 0],
      [0, 1, 0],
      [0, 0, 0],
    ];
    const caparazon = a0([{ id: 1, tipo: 'caparazon', x: 1, y: 1, vida: 5, espera: 1 }]);
    expect(pasoAvalancha(horda, caparazon, vacia, derrumbes, DANO_FIEBRE).eventos[0]).toEqual({ tipo: 'EnemigoDanado', id: 1, x: 1, y: 1, dano: DANO_FIEBRE, vida: 5 - DANO_FIEBRE });
    expect(pasoAvalancha(horda, caparazon, vacia, derrumbes).eventos[0]).toMatchObject({ dano: 1 });
  });

  it('Confirmar con fiebre solo cambia el daño: sin derrumbes sobre bichos, el resultado es el mismo', () => {
    const { estado } = crear(conHorda({ vidas: 3, llegadas: [['escarabajo'], [], ['escarabajo']] }));
    let e = estado;
    for (let i = 0; i < e.mano.length; i++) {
      const p = aplicar(e, { tipo: 'Colocar', indiceMano: i, x: 0, y: BASE.lado - 1 });
      if (!p.ok) throw new Error('no');
      e = p.valor.estado;
    }
    const normal = aplicar(e, { tipo: 'Confirmar' });
    const fiebre = aplicar(e, { tipo: 'Confirmar', fiebre: true });
    if (!normal.ok || !fiebre.ok) throw new Error('no');
    const danados = normal.valor.eventos.filter((ev) => ev.tipo === 'EnemigoDanado');
    if (danados.length === 0) expect(fiebre.valor.estado).toEqual(normal.valor.estado);
    for (const ev of fiebre.valor.eventos) if (ev.tipo === 'EnemigoDanado') expect(ev.dano % DANO_FIEBRE).toBe(0);
  });

  it('avanza aplanando su celda nueva; el caparazón espera una tirada entre pasos', () => {
    const celdas = [
      [0, 0, 0],
      [3, 2, 0],
      [0, 0, 0],
    ];
    const p = pasoAvalancha(
      horda,
      a0([
        { id: 1, tipo: 'escarabajo', x: 0, y: 0, vida: 2, espera: 0 },
        { id: 2, tipo: 'caparazon', x: 1, y: 0, vida: 5, espera: 1 },
      ]),
      celdas,
      sinDerrumbes,
    );
    expect(p.celdas[1]).toEqual([0, 2, 0]);
    expect(p.eventos).toEqual([{ tipo: 'EnemigoAvanza', id: 1, desde: { x: 0, y: 0 }, hacia: { x: 0, y: 1 }, aplanados: 3 }]);
    expect(p.avalancha.enemigos.find((e) => e.id === 2)).toMatchObject({ y: 0, espera: 0 });
    expect(p.avalancha.turno).toBe(1);
  });

  it('no atraviesa a otro enemigo y la avispa baja dos filas', () => {
    const p = pasoAvalancha(
      horda,
      a0([
        { id: 1, tipo: 'avispa', x: 0, y: 0, vida: 1, espera: 0 },
        { id: 2, tipo: 'caparazon', x: 0, y: 2, vida: 5, espera: 1 },
        { id: 3, tipo: 'avispa', x: 2, y: 0, vida: 1, espera: 0 },
      ]),
      vacia,
      sinDerrumbes,
    );
    expect(p.avalancha.enemigos.map((e) => [e.id, e.x, e.y])).toEqual([
      [1, 0, 1],
      [2, 0, 2],
      [3, 2, 2],
    ]);
  });

  it('el que sale por abajo quita una vida', () => {
    const p = pasoAvalancha(horda, a0([{ id: 1, tipo: 'escarabajo', x: 2, y: 2, vida: 1, espera: 0 }]), vacia, sinDerrumbes);
    expect(p.eventos).toEqual([{ tipo: 'EnemigoEscapa', id: 1, x: 2, y: 2, vidas: 1 }]);
    expect(p.avalancha).toMatchObject({ vidas: 1, escapados: 1, enemigos: [] });
  });

  it('apilar todo en una celda deja pasar a la horda y se pierde', () => {
    let { estado } = crear(conHorda({ vidas: 2, llegadas: [['escarabajo'], [], ['escarabajo'], [], ['escarabajo'], [], ['escarabajo']] }), 3);
    const eventos: Evento[] = [];
    while (estado.fase === 'colocando') {
      const r = jugarEn(estado, 1, 2);
      estado = r.estado;
      eventos.push(...r.eventos);
    }
    expect(eventos.some((e) => e.tipo === 'EnemigoEscapa')).toBe(true);
    expect(estado.fase).toBe('perdida');
    expect(eventos.at(-1)?.tipo).toBe('RondaPerdida');
    expect(validarEstado(estado).ok).toBe(true);
  });

  it('al acabar con toda la horda se gana', () => {
    // Un solo escarabajo: se carga su celda con la mano hasta derrumbarla dos veces.
    let { estado } = crear(conHorda({ vidas: 3, llegadas: [['escarabajo']] }, { mazo: { normal: 0, pesado: 30, explosivo: 0 } }), 11);
    let ultimo: readonly Evento[] = [];
    for (let i = 0; i < 20 && estado.fase === 'colocando'; i++) {
      const objetivo = estado.avalancha?.enemigos[0];
      if (objetivo === undefined) break;
      const r = jugarEn(estado, objetivo.x, objetivo.y);
      estado = r.estado;
      ultimo = r.eventos;
    }
    expect(estado.fase).toBe('ganada');
    expect(ultimo.at(-1)).toEqual({ tipo: 'RondaGanada', puntos: estado.puntos });
    expect(estado.avalancha?.derrotados).toBe(1);
    expect(validarEstado(estado).ok).toBe(true);
  });
});

const arbHorda: fc.Arbitrary<Horda> = fc.record({
  vidas: fc.integer({ min: 1, max: 4 }),
  llegadas: fc
    .array(fc.array(fc.constantFrom(...IDS_ENEMIGO), { maxLength: 3 }), { minLength: 1, maxLength: 8 })
    .filter((l) => l.some((x) => x.length > 0)),
});

describe('Avalancha: propiedades', () => {
  it('partidas al azar: estados válidos, serializables, sin enemigos en la misma celda, y siempre terminan', () => {
    fc.assert(
      fc.property(arbHorda, fc.integer({ min: 2, max: 6 }), fc.nat(2 ** 32 - 1), fc.nat(1000), (horda, lado, semilla, eleccion) => {
        const total = horda.llegadas.reduce((s, l) => s + l.length, 0);
        const config = conHorda(horda, { lado, tiradas: horda.llegadas.length + total + (lado + 1) * 2 });
        let { estado } = crear(config, semilla);
        let paso = eleccion;
        for (let i = 0; i < 2000 && estado.fase === 'colocando'; i++) {
          const legales = accionesLegales(estado).filter((a): a is Extract<Accion, { tipo: 'Colocar' | 'Confirmar' }> => a.tipo !== 'Deshacer');
          paso = (paso * 1103515245 + 12345) % 2147483648;
          const confirmar = legales.find((a) => a.tipo === 'Confirmar');
          const accion = confirmar ?? legales[paso % legales.length];
          if (accion === undefined) throw new Error('sin acciones');
          const r = aplicar(estado, accion);
          if (!r.ok) throw new Error(JSON.stringify(r.error));
          estado = r.valor.estado;
          if (accion.tipo === 'Confirmar') {
            expect(validarEstado(estado)).toEqual({ ok: true, valor: estado });
            const celdasOcupadas = new Set((estado.avalancha?.enemigos ?? []).map((e) => `${e.x},${e.y}`));
            expect(celdasOcupadas.size).toBe(estado.avalancha?.enemigos.length);
            expect(deserializar(serializar(estado))).toEqual({ ok: true, valor: estado });
          }
        }
        expect(estado.fase).not.toBe('colocando');
      }),
      { numRuns: 60 },
    );
  });

  it('es determinista: la misma semilla da la misma llegada', () => {
    const c = conHorda({ vidas: 2, llegadas: [['escarabajo', 'avispa', 'caparazon']] });
    expect(crear(c, 99)).toEqual(crear(c, 99));
  });
});
