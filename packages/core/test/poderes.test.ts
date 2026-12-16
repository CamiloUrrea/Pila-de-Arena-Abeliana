// Poderes de la partida: datos que modifican la configuración de la ronda (src/data/poderes.ts).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CONFIG_INICIAL, CURVA_PARTIDA, IDS_PODER, PODERES, aplicarPoderes, crearRonda, esIdPoder } from '../src/index.ts';
import type { IdPoder } from '../src/index.ts';

const aplicar = (ids: readonly IdPoder[], config = CONFIG_INICIAL) => {
  const r = aplicarPoderes(config, ids);
  if (!r.ok) throw new Error(r.error.motivo);
  return r.valor;
};

describe('poderes', () => {
  it('el catálogo tiene identificadores únicos y efectos con cantidades enteras positivas', () => {
    expect(new Set(IDS_PODER).size).toBe(PODERES.length);
    for (const p of PODERES) {
      expect(p.efectos.length).toBeGreaterThan(0);
      for (const e of p.efectos) expect(Number.isSafeInteger(e.cantidad) && e.cantidad > 0).toBe(true);
    }
  });

  it('sin poderes la configuración no cambia', () => {
    expect(aplicar([])).toEqual(CONFIG_INICIAL);
  });

  it('cada poder cambia exactamente lo que declara', () => {
    const c = CONFIG_INICIAL;
    expect(aplicar(['tiradaExtra'])).toEqual({ ...c, tiradas: c.tiradas + 1 });
    expect(aplicar(['manoGrande'])).toEqual({ ...c, tamanoMano: c.tamanoMano + 1 });
    expect(aplicar(['olaDorada'])).toEqual({ ...c, multiplicadorPorOleada: c.multiplicadorPorOleada + 25 });
    expect(aplicar(['polvora'])).toEqual({ ...c, mazo: { ...c.mazo, explosivo: c.mazo.explosivo + 3 } });
    expect(aplicar(['plomo'])).toEqual({ ...c, mazo: { ...c.mazo, pesado: c.mazo.pesado + 10 } });
  });

  it('el efecto de siembra no sube el mínimo por encima del máximo', () => {
    const catalogo = [{ id: 'tiradaExtra' as IdPoder, efectos: [{ tipo: 'sumarSiembraMin' as const, cantidad: 2 }] }];
    const r = aplicarPoderes(CONFIG_INICIAL, ['tiradaExtra', 'tiradaExtra'], catalogo);
    expect(r.ok && r.valor.siembra).toEqual({ min: 2, max: 2 });
  });

  it('un poder desconocido es un error tipado', () => {
    const r = aplicarPoderes(CONFIG_INICIAL, ['tiradaExtra', 'nada' as IdPoder]);
    expect(r).toEqual({ ok: false, error: { campo: 'poderes[1]', motivo: 'poder desconocido: nada' } });
  });

  it('esIdPoder reconoce solo los del catálogo', () => {
    for (const id of IDS_PODER) expect(esIdPoder(id)).toBe(true);
    for (const v of ['', 'Plomo', 3, null, undefined]) expect(esIdPoder(v)).toBe(false);
  });

  it('propiedad: con cualquier combinación de poderes, cada ronda de la curva sigue siendo válida y jugable', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...IDS_PODER), { maxLength: 8 }),
        fc.integer({ min: 0, max: CURVA_PARTIDA.rondas.length - 1 }),
        fc.nat(),
        (ids, i, semilla) => {
          const config = CURVA_PARTIDA.rondas[i] ?? CONFIG_INICIAL;
          const r = aplicarPoderes(config, ids);
          expect(r.ok).toBe(true);
          if (r.ok) expect(crearRonda(r.valor, semilla >>> 0).ok).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });
});
