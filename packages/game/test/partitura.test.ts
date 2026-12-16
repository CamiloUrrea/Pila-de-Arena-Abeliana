import { describe, expect, it } from 'vitest';
import { construirCascada } from '../src/cascada.ts';
import type { Cascada } from '../src/cascada.ts';
import { SEPARACION_DERRUMBES_MS, partitura, senalesEntre, vibracionDe } from '../src/partitura.ts';
import { jugar } from './bot.ts';

/** Cascadas reales con al menos dos oleadas. */
function cascadas(): Cascada[] {
  const lista: Cascada[] = [];
  for (let semilla = 1; semilla < 40 && lista.length < 6; semilla++) {
    for (const t of jugar(4, semilla, semilla, 8)) {
      const { lado, umbral, multiplicadorPorOleada } = t.antes.config;
      const c = construirCascada(t.antes.celdas, t.eventos, lado, umbral, multiplicadorPorOleada);
      if (c.ok && c.valor.pasos.filter((p) => p.tipo === 'oleada').length >= 2) lista.push(c.valor);
    }
  }
  return lista;
}

describe('partitura de una cascada', () => {
  it('suena en los derrumbes, ordenada, con la oleada y sin amontonarse', () => {
    const lista = cascadas();
    expect(lista.length).toBeGreaterThan(2);
    for (const c of lista) {
      const p = partitura(c);
      const derrumbes = p.filter((s) => s.tipo === 'derrumbe');
      expect(derrumbes.length).toBeGreaterThan(0);
      for (let i = 1; i < p.length; i++) expect(p[i]?.t).toBeGreaterThanOrEqual(p[i - 1]?.t ?? 0);
      for (let i = 1; i < derrumbes.length; i++) expect((derrumbes[i]?.t ?? 0) - (derrumbes[i - 1]?.t ?? 0)).toBeGreaterThanOrEqual(SEPARACION_DERRUMBES_MS);
      // La nota sube con la cadena: la oleada de cada derrumbe que suena es la de su paso.
      expect(Math.max(...derrumbes.map((s) => s.k))).toBeGreaterThanOrEqual(2);
      // Recorrerla a trozos da exactamente la partitura entera, una vez.
      const trozos = [-1, ...Array.from({ length: 20 }, (_, i) => ((i + 1) / 20) * c.duracionTotal)];
      const sonadas = trozos.slice(1).flatMap((t, i) => senalesEntre(p, trozos[i] ?? 0, t));
      expect(sonadas).toEqual(p);
    }
  });

  it('un bicho en una celda que se derrumba suena a golpe, y a caída con el último', () => {
    const [c] = cascadas();
    if (c === undefined) throw new Error('sin cascadas');
    const primera = c.pasos.find((p) => p.tipo === 'oleada');
    if (primera?.tipo !== 'oleada') throw new Error('sin oleadas');
    const celda = primera.derrumbes[0]?.celda;
    if (celda === undefined) throw new Error('sin derrumbes');
    const veces = c.pasos.flatMap((p) => (p.tipo === 'oleada' ? p.derrumbes : [])).filter((d) => d.celda.x === celda.x && d.celda.y === celda.y).length;
    const conVida = (vida: number) => partitura(c, [{ ...celda, vida }]).filter((s) => s.tipo === 'golpe' || s.tipo === 'caida');
    expect(conVida(veces + 5).map((s) => s.tipo)).toEqual(Array(veces).fill('golpe'));
    expect(conVida(1).map((s) => s.tipo)).toEqual(['caida']);
  });

  it('vibra en golpes, caídas, escapes y cadenas largas, no en cada derrumbe', () => {
    expect(vibracionDe({ t: 0, tipo: 'derrumbe', k: 1 })).toBeNull();
    expect(vibracionDe({ t: 0, tipo: 'derrumbe', k: 3 })).not.toBeNull();
    for (const tipo of ['golpe', 'caida', 'escape'] as const) expect(vibracionDe({ t: 0, tipo, k: 1 })).not.toBeNull();
  });
});
