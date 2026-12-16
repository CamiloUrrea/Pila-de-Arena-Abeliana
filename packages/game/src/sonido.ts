// Sonido y vibración del navegador. Los sonidos se sintetizan con Web Audio (sin archivos): notas cortas de una escala
// pentatónica que sube con la cadena, golpes graves, un barrido al caer un bicho y una alarma al escapar. El contexto
// de audio solo arranca tras un gesto del jugador, como piden los navegadores. Nada de aquí lo usan las pruebas: lo
// que suena y cuándo lo decide `partitura.ts`, que es pura.
import type { Senal } from './partitura.ts';
import { vibracionDe } from './partitura.ts';

/** Semitonos de la escala pentatónica mayor, dos octavas y media: la oleada `k` toca el escalón `k − 1`. */
const ESCALA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

export type Sonido = {
  /** Toca una señal de la partitura (y vibra, si toca). */
  tocar(s: Senal): void;
  /** Fin de ronda: arpegio que sube al ganar, que baja al perder. */
  fin(ganada: boolean): void;
  /** Un grano colocado: un clic suave. */
  colocar(): void;
  /** Un pulso del compás: bombo en el primero de cada 4, platillo cerrado en los demás; con la fiebre llena, más agudo. */
  pulso(fuerte: boolean, fiebre: boolean): void;
  /** La nota de una ficha soltada con el compás: una campanita, más brillante en un perfecto. */
  nota(nota: 'perfecto' | 'bien' | null): void;
  /** Activa o silencia el sonido (la vibración sigue). */
  silenciar(silencio: boolean): void;
  readonly silenciado: () => boolean;
};

export function crearSonido(ventana: Window & typeof globalThis): Sonido {
  let ctx: AudioContext | null = null;
  let silencio = false;
  const arrancar = (): void => {
    if (ctx === null && typeof ventana.AudioContext === 'function') ctx = new ventana.AudioContext();
    if (ctx !== null && ctx.state === 'suspended') void ctx.resume();
  };
  // Los navegadores solo dejan sonar tras un gesto del jugador.
  for (const evento of ['pointerdown', 'keydown'] as const) ventana.addEventListener(evento, arrancar, { passive: true });

  const vibrar = (patron: number | readonly number[] | null): void => {
    if (patron === null || typeof ventana.navigator.vibrate !== 'function') return;
    ventana.navigator.vibrate(typeof patron === 'number' ? patron : [...patron]);
  };

  /** Una nota con envolvente rápida: `frecuencia` puede deslizarse hasta `hasta` en `duracion` segundos. */
  const nota = (tipo: OscillatorType, frecuencia: number, duracion: number, volumen: number, hasta = frecuencia, retraso = 0): void => {
    if (ctx === null || silencio || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + retraso;
    const osc = ctx.createOscillator();
    const gan = ctx.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(frecuencia, t0);
    if (hasta !== frecuencia) osc.frequency.exponentialRampToValueAtTime(Math.max(20, hasta), t0 + duracion);
    gan.gain.setValueAtTime(0.0001, t0);
    gan.gain.exponentialRampToValueAtTime(volumen, t0 + 0.006);
    gan.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion);
    osc.connect(gan).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duracion + 0.02);
  };

  /** Un golpe de ruido filtrado: el crujido de la arena. */
  const ruido = (duracion: number, volumen: number, corte: number): void => {
    if (ctx === null || silencio || ctx.state !== 'running') return;
    const n = Math.floor(ctx.sampleRate * duracion);
    const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
    const datos = buffer.getChannelData(0);
    // Ruido determinista (no hace falta azar de verdad para un crujido).
    let x = 12345;
    for (let i = 0; i < n; i++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
      datos[i] = ((x / 0xffffffff) * 2 - 1) * (1 - i / n) ** 2;
    }
    const fuente = ctx.createBufferSource();
    fuente.buffer = buffer;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = corte;
    const gan = ctx.createGain();
    gan.gain.value = volumen;
    fuente.connect(filtro).connect(gan).connect(ctx.destination);
    fuente.start();
  };

  const semitono = (base: number, s: number): number => base * 2 ** (s / 12);

  return {
    pulso: (fuerte, fiebre) => {
      if (fuerte) nota('sine', fiebre ? 110 : 82, 0.16, 0.22, 40);
      else ruido(0.035, fiebre ? 0.09 : 0.05, fiebre ? 9000 : 6000);
    },
    nota: (n) => {
      if (n === null) return;
      const base = n === 'perfecto' ? 1046.5 : 784;
      nota('triangle', base, 0.12, 0.12);
      if (n === 'perfecto') nota('triangle', base * 1.5, 0.16, 0.09, base * 1.5, 0.05);
      vibrar(n === 'perfecto' ? 18 : null);
    },
    tocar(s) {
      vibrar(vibracionDe(s));
      switch (s.tipo) {
        case 'derrumbe': {
          const paso = ESCALA[Math.min(ESCALA.length - 1, Math.max(0, s.k - 1))] ?? 0;
          nota('triangle', semitono(330, paso), 0.16, 0.16);
          ruido(0.06, 0.12, 1800 + 300 * s.k);
          break;
        }
        case 'golpe':
          nota('square', 160, 0.12, 0.12, 70);
          ruido(0.08, 0.2, 900);
          break;
        case 'caida':
          nota('sawtooth', 700, 0.32, 0.12, 110);
          nota('triangle', 990, 0.12, 0.1, 1320, 0.05);
          ruido(0.18, 0.22, 2500);
          break;
        case 'marcha':
          nota('sine', 85, 0.14, 0.3, 55);
          break;
        case 'llegada':
          nota('sine', 300, 0.12, 0.1, 160);
          break;
        case 'escape':
          nota('square', 330, 0.14, 0.12);
          nota('square', 247, 0.18, 0.12, 247, 0.15);
          break;
      }
    },
    fin(ganada) {
      const notas = ganada ? [0, 4, 7, 12, 16] : [7, 3, 0, -5];
      notas.forEach((n, i) => nota('triangle', semitono(ganada ? 392 : 262, n), 0.22, 0.15, semitono(ganada ? 392 : 262, n), i * 0.11));
      vibrar(ganada ? [30, 40, 30, 40, 80] : [200]);
    },
    colocar() {
      nota('sine', 880, 0.05, 0.06, 1100);
      vibrar(8);
    },
    silenciar(valor) {
      silencio = valor;
    },
    silenciado: () => silencio,
  };
}
