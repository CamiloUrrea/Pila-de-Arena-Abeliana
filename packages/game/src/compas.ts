// El compás del modo Avalancha, puro: un pulso con su tempo, los saltos de los bichos al pulso, la nota de cada ficha
// soltada según lo cerca que cae del pulso y la barra de fiebre que llenan los aciertos. Todo se calcula con el reloj
// de la escena (milisegundos desde que arrancó), sin azar.

export const COMPAS = {
  /** Tempo de la ronda 1, en pulsos por minuto, y lo que sube cada ronda: más rondas, más prisa. */
  bpmBase: 96,
  bpmPorRonda: 8,
  /** Distancia al pulso más cercano para «¡Perfecto!» y para «Bien», en milisegundos. */
  ventanaPerfectoMs: 80,
  ventanaBienMs: 160,
  /** Parte del pulso que dura el salto de los bichos, justo tras cada pulso. */
  duracionSalto: 0.38,
} as const;

/** La barra de fiebre: lo que suma cada nota y lo que hace falta para llenarla. */
export const FIEBRE = { perfecto: 2, bien: 1, llena: 10 } as const;

export type Nota = 'perfecto' | 'bien';

/** Tempo de la ronda `ronda` (desde 1). */
export function bpmDeRonda(ronda: number): number {
  return COMPAS.bpmBase + COMPAS.bpmPorRonda * Math.max(0, ronda - 1);
}

/** Milisegundos entre pulsos. */
export function periodoMs(bpm: number): number {
  return 60000 / bpm;
}

/** El pulso en el instante `relojMs`: su número (desde 0) y la fase dentro de él, de 0 (en el pulso) a 1. */
export function pulso(relojMs: number, bpm: number): { readonly indice: number; readonly fase: number } {
  const p = periodoMs(bpm);
  const t = Math.max(0, relojMs) / p;
  const indice = Math.floor(t);
  return { indice, fase: t - indice };
}

/** Altura del salto de los bichos (de 0 a 1) con la fase del pulso: sube y baja justo después de cada pulso. */
export function salto(fase: number): number {
  if (fase < 0 || fase >= COMPAS.duracionSalto) return 0;
  return Math.sin((Math.PI * fase) / COMPAS.duracionSalto);
}

/** La nota de una ficha soltada en `relojMs`: según su distancia al pulso más cercano, o `null` si cae lejos. */
export function notaDe(relojMs: number, bpm: number): Nota | null {
  const p = periodoMs(bpm);
  const { fase } = pulso(relojMs, bpm);
  const distancia = Math.min(fase, 1 - fase) * p;
  if (distancia <= COMPAS.ventanaPerfectoMs) return 'perfecto';
  if (distancia <= COMPAS.ventanaBienMs) return 'bien';
  return null;
}

/** La carga de la fiebre tras una nota (o un fallo, que no resta), sin pasar de llena. */
export function sumarFiebre(carga: number, nota: Nota | null): number {
  const suma = nota === null ? 0 : FIEBRE[nota];
  return Math.min(FIEBRE.llena, carga + suma);
}

/** Si la fiebre está llena: la próxima tirada va en fiebre. */
export function fiebreLlena(carga: number): boolean {
  return carga >= FIEBRE.llena;
}
