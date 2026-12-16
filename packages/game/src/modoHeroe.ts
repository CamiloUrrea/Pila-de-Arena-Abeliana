// Prototipo del modo Héroe (`?modo=heroe`): una escena aparte, sin tocar el modo Avalancha. Las reglas son las del
// núcleo (`pulsoHeroe`); aquí solo se mide el compás, se leen los gestos y se dibuja. Deslizar (o flechas / WASD)
// mueve al héroe en el próximo pulso; el héroe deja arena en la casilla que abandona, y los derrumbes dañan a los bichos.
import { Application, Container, Graphics, Text } from 'pixi.js';
import type { Ticker } from 'pixi.js';
import { NIVELES_HEROE, iniciarHeroe, pulsoHeroe } from '@pila/core';
import type { EstadoHeroe, EventoHeroe, Movimiento } from '@pila/core';
import { FIEBRE, fiebreLlena, notaDe, periodoMs, pulso, salto, sumarFiebre } from './compas.ts';
import type { Nota } from './compas.ts';
import { disponer } from './disposicion.ts';
import type { Disposicion, Punto } from './disposicion.ts';
import { GOLPE_INICIAL, pasarTiempo, registrarGolpes, zoomActual } from './golpeSeco.ts';
import type { EstadoGolpe } from './golpeSeco.ts';
import { bpmHeroe, describirBichosHeroe, instanteDePulso, movimientoDeGesto, movimientoDeTecla } from './heroeVista.ts';
import { dibujarCaida, dibujarEnemigos } from './render.ts';
import type { Sonido } from './sonido.ts';
import { TEMA } from './tema.ts';

/** Pulsos de cuenta atrás antes de que empiecen a resolverse los pulsos del nivel. */
const CUENTA_ATRAS = 4;
/** Movimientos que deja dobles una fiebre. */
const PASOS_DE_FIEBRE = 4;
const COLOR_HEROE = 0xffd54a;

type Efecto = { readonly x: number; readonly y: number; readonly nacio: number; readonly tipo: 'destello' | 'caida'; readonly color: number };

export async function arrancarHeroe(contenedor: HTMLElement, sonido: Sonido, semillaInicial: number): Promise<void> {
  const app = new Application();
  await app.init({ background: TEMA.colores.fondo, resizeTo: contenedor, resolution: window.devicePixelRatio, autoDensity: true, antialias: true });
  contenedor.appendChild(app.canvas);

  const mundo = new Container();
  const capaCeldas = new Graphics();
  const capaEfectos = new Container();
  const capaBichos = new Container();
  const capaHeroe = new Graphics();
  mundo.addChild(capaCeldas, capaEfectos, capaBichos, capaHeroe);
  const hud = new Graphics();
  const estilo = (tamano: number, color: number = TEMA.colores.texto) => ({ fontFamily: TEMA.tipografia.familia, fontWeight: 'bold' as const, fontSize: tamano, fill: color, stroke: { color: 0x000000, width: 4 } });
  const textoArriba = new Text({ text: '', style: estilo(16) });
  const textoAyuda = new Text({ text: '', style: { ...estilo(14), fontWeight: 'normal' as const, wordWrap: true, wordWrapWidth: 300, align: 'center' as const } });
  textoAyuda.anchor.set(0.5, 0);
  const textoCentro = new Text({ text: '', style: estilo(34) });
  textoCentro.anchor.set(0.5);
  const textoSub = new Text({ text: '', style: estilo(16) });
  textoSub.anchor.set(0.5);
  const capaNotas = new Container();
  app.stage.addChild(mundo, hud, textoArriba, textoAyuda, capaNotas, textoCentro, textoSub);

  let nivel = 1;
  let semilla = semillaInicial;
  const primero = NIVELES_HEROE[0];
  if (primero === undefined) return;
  let estado: EstadoHeroe = iniciarHeroe(primero, semilla);
  let reloj = 0;
  let inicio = 0;
  let resueltos = CUENTA_ATRAS - 1;
  let ultimoPulsoSonado = -1;
  let cola: Movimiento | null = null;
  let fiebre = 0;
  let pasosFiebre = 0;
  let previos = new Map<number, Punto>();
  let heroePrevio: Punto = estado.heroe;
  let instanteTick = 0;
  let golpesBicho = new Map<number, number>();
  let efectos: Efecto[] = [];
  let golpe: EstadoGolpe = GOLPE_INICIAL;
  let temblor = 0;
  let notas: { readonly t: Text; readonly nacio: number; readonly y: number }[] = [];
  let disp: Disposicion = disponer(app.screen.width, app.screen.height, estado.config.lado);

  const bpm = (): number => bpmHeroe(nivel);
  const rel = (): number => reloj - inicio;
  const centroCelda = (x: number, y: number): Punto => {
    const paso = disp.celda + disp.hueco;
    return { x: disp.tablero.x + disp.celda / 2 + x * paso, y: disp.tablero.y + disp.celda / 2 + y * paso };
  };
  const soltarNota = (texto: string, p: Punto, color: number, tamano: number): void => {
    const t = new Text({ text: texto, style: estilo(tamano, color) });
    t.anchor.set(0.5);
    t.position.set(p.x, p.y);
    capaNotas.addChild(t);
    notas.push({ t, nacio: reloj, y: p.y });
  };

  const empezarNivel = (n: number): void => {
    nivel = n;
    const config = NIVELES_HEROE[n - 1] ?? NIVELES_HEROE[0];
    if (config === undefined) return;
    estado = iniciarHeroe(config, semilla);
    inicio = reloj;
    resueltos = CUENTA_ATRAS - 1;
    cola = null;
    pasosFiebre = 0;
    previos = new Map();
    heroePrevio = estado.heroe;
    golpesBicho = new Map();
    efectos = [];
    textoCentro.text = '';
    textoSub.text = '';
    disp = disponer(app.screen.width, app.screen.height, config.lado);
  };

  /** Lo que pasa en un pulso resuelto: efectos, sonidos y vibración de sus eventos. */
  const mostrarEventos = (eventos: readonly EventoHeroe[], antes: EstadoHeroe): void => {
    for (const ev of eventos) {
      switch (ev.tipo) {
        case 'Derrumbes':
          ev.porCelda.forEach((fila, y) =>
            fila.forEach((veces, x) => {
              if (veces > 0) efectos.push({ x, y, nacio: reloj, tipo: 'destello', color: 0xffffff });
            }),
          );
          sonido.tocar({ t: 0, tipo: 'derrumbe', k: Math.min(8, ev.oleadas) });
          temblor = Math.max(temblor, Math.min(1, ev.total / 6));
          if (ev.oleadas >= 2) soltarNota(`¡CADENA ×${ev.oleadas}!`, { x: app.screen.width / 2, y: disp.tablero.y + disp.tablero.alto / 2 }, 0xffe14d, 30);
          break;
        case 'EnemigoDanado':
          golpesBicho.set(ev.id, reloj);
          sonido.tocar({ t: 0, tipo: 'golpe', k: 1 });
          break;
        case 'EnemigoDerrotado': {
          const bicho = antes.enemigos.find((b) => b.id === ev.id);
          const color = bicho === undefined ? 0xffffff : TEMA.enemigos.tipos[bicho.tipo].cuerpo;
          efectos.push({ x: ev.x, y: ev.y, nacio: reloj, tipo: 'caida', color });
          sonido.tocar({ t: 0, tipo: 'caida', k: 1 });
          break;
        }
        case 'HeroeGolpeado':
        case 'EnemigoEscapa':
          temblor = 1;
          sonido.tocar({ t: 0, tipo: 'escape', k: 1 });
          soltarNota(ev.tipo === 'HeroeGolpeado' ? '¡AY!' : '¡SE ESCAPA!', centroCelda(ev.x, ev.y), TEMA.enemigos.peligro, 22);
          break;
        case 'EnemigoLlega':
          sonido.tocar({ t: 0, tipo: 'llegada', k: 1 });
          break;
        default:
          break;
      }
    }
  };

  /** Resuelve el pulso siguiente: aplica el movimiento en cola (con granos dobles en fiebre) y prepara la animación. */
  const resolverPulso = (): void => {
    const mov = cola;
    cola = null;
    const enFiebre = mov !== null && pasosFiebre > 0;
    if (enFiebre) pasosFiebre--;
    const antes = estado;
    previos = new Map(antes.enemigos.map((b) => [b.id, { x: b.x, y: b.y }]));
    heroePrevio = antes.heroe;
    instanteTick = reloj;
    const r = pulsoHeroe(antes, mov, enFiebre ? 2 : 1);
    estado = r.estado;
    const caidos = r.eventos.flatMap((e) => (e.tipo === 'EnemigoDerrotado' ? [e.id] : []));
    const danoTotal = r.eventos.reduce((s, e) => s + (e.tipo === 'EnemigoDanado' ? e.dano : 0), 0);
    golpe = registrarGolpes({ ...golpe, vistos: { dano: 0, caidos: 0 } }, { dano: danoTotal, caidos: caidos.length });
    mostrarEventos(r.eventos, antes);
    if (estado.fase === 'ganada') {
      textoCentro.text = nivel < NIVELES_HEROE.length ? '¡NIVEL SUPERADO!' : '¡HAS GANADO!';
      textoSub.text = 'Toca para seguir';
      sonido.fin(true);
    } else if (estado.fase === 'perdida') {
      textoCentro.text = 'TE ALCANZARON';
      textoSub.text = 'Toca para reintentar';
      sonido.fin(false);
    }
  };

  const entrada = (mov: Movimiento): void => {
    if (estado.fase !== 'jugando') return;
    const k = Math.floor(rel() / periodoMs(bpm()));
    if (k < CUENTA_ATRAS - 1) return;
    if (cola !== null) return;
    cola = mov;
    const nota: Nota | null = notaDe(rel(), bpm());
    const antes = fiebreLlena(fiebre);
    fiebre = sumarFiebre(fiebre, nota);
    sonido.nota(nota);
    const p = centroCelda(estado.heroe.x, estado.heroe.y);
    if (nota !== null) soltarNota(nota === 'perfecto' ? '¡PERFECTO!' : 'BIEN', { x: p.x, y: p.y - disp.celda * 0.6 }, nota === 'perfecto' ? TEMA.ritmo.perfecto : TEMA.ritmo.bien, nota === 'perfecto' ? 20 : 16);
    if (!antes && fiebreLlena(fiebre)) {
      fiebre = 0;
      pasosFiebre = PASOS_DE_FIEBRE;
      soltarNota('¡FIEBRE! ARENA DOBLE', { x: app.screen.width / 2, y: disp.tablero.y - 10 }, TEMA.ritmo.fiebre, 24);
    }
  };

  const continuar = (): void => {
    if (estado.fase === 'ganada') {
      semilla = (semilla + 1) >>> 0;
      empezarNivel(nivel < NIVELES_HEROE.length ? nivel + 1 : 1);
    } else if (estado.fase === 'perdida') {
      empezarNivel(nivel);
    }
  };

  // Entrada: deslizar (dispara en cuanto el dedo recorre lo bastante, sin esperar a soltar), tocar para continuar y teclas.
  let origen: Punto | null = null;
  let disparado = false;
  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  app.stage.on('pointerdown', (e) => {
    origen = { x: e.global.x, y: e.global.y };
    disparado = false;
    if (estado.fase !== 'jugando') continuar();
  });
  app.stage.on('pointermove', (e) => {
    if (origen === null || disparado) return;
    const mov = movimientoDeGesto(e.global.x - origen.x, e.global.y - origen.y, Math.max(18, disp.celda * 0.25));
    if (mov === null) return;
    disparado = true;
    entrada(mov);
  });
  const soltar = (): void => {
    origen = null;
  };
  app.stage.on('pointerup', soltar);
  app.stage.on('pointerupoutside', soltar);
  window.addEventListener('keydown', (e) => {
    const mov = movimientoDeTecla(e.key);
    if (mov !== null) {
      e.preventDefault();
      if (!e.repeat) entrada(mov);
    } else if ((e.key === 'Enter' || e.key === ' ') && estado.fase !== 'jugando') continuar();
  });
  app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const dibujar = (): void => {
    const w = app.screen.width;
    const h = app.screen.height;
    disp = disponer(w, h, estado.config.lado);
    const { celda } = disp;
    const fase = pulso(rel(), bpm());
    // Celdas: color por carga y un punto por grano.
    capaCeldas.clear();
    const radio = celda * TEMA.proporciones.radioCelda;
    estado.celdas.forEach((fila, y) =>
      fila.forEach((v, x) => {
        const r = disp.celdas[y]?.[x];
        if (r === undefined) return;
        const color = TEMA.colores.carga[Math.min(v, TEMA.colores.carga.length - 1)] ?? TEMA.colores.carga[0] ?? 0;
        capaCeldas.roundRect(r.x, r.y, r.ancho, r.alto, radio).fill(color);
        const n = Math.min(v, 6);
        for (let i = 0; i < n; i++) {
          const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
          const d = n === 1 ? 0 : celda * 0.2;
          capaCeldas.circle(r.x + celda / 2 + Math.cos(a) * d, r.y + celda / 2 + Math.sin(a) * d, celda * 0.07).fill(TEMA.colores.grano);
        }
      }),
    );
    // Efectos: destellos de derrumbe (con chispas) y bichos que caen.
    for (const hijo of capaEfectos.removeChildren()) hijo.destroy();
    efectos = efectos.filter((ef) => reloj - ef.nacio < 420);
    const g = new Graphics();
    for (const ef of efectos) {
      const u = (reloj - ef.nacio) / 420;
      const c = centroCelda(ef.x, ef.y);
      if (ef.tipo === 'destello') {
        const r = disp.celdas[ef.y]?.[ef.x];
        if (r !== undefined) g.roundRect(r.x, r.y, r.ancho, r.alto, radio).fill({ color: ef.color, alpha: 0.9 * (1 - u) });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + ef.x;
          g.circle(c.x + Math.cos(a) * celda * 0.9 * u, c.y + Math.sin(a) * celda * 0.9 * u, celda * 0.06 * (1 - u)).fill(TEMA.animacion.estallido.chispas.colores[i % 5] ?? 0xffffff);
        }
      } else {
        capaEfectos.addChild(dibujarCaida(c, (celda * TEMA.enemigos.escala) / 2, u, ef.color));
      }
    }
    capaEfectos.addChild(g);
    // Bichos: van de su casilla anterior a la nueva y saltan con el pulso.
    for (const hijo of capaBichos.removeChildren()) hijo.destroy();
    const u = (reloj - instanteTick) / 140;
    const golpes = new Map([...golpesBicho].map(([id, t]) => [id, Math.max(0, 1 - (reloj - t) / 260)]));
    const bichos = describirBichosHeroe(estado.enemigos, previos, u, golpes, estado.config.lado);
    if (bichos.length > 0) capaBichos.addChild(dibujarEnemigos(disp, bichos, reloj, salto(fase.fase)));
    // El héroe: salta de su casilla anterior a la nueva.
    capaHeroe.clear();
    const t = Math.min(1, (reloj - instanteTick) / 120);
    const hx = heroePrevio.x + (estado.heroe.x - heroePrevio.x) * t;
    const hy = heroePrevio.y + (estado.heroe.y - heroePrevio.y) * t;
    const p = centroCelda(hx, hy);
    const alto = Math.sin(Math.PI * t) * celda * 0.25 + salto(fase.fase) * celda * 0.06;
    const rh = celda * 0.34;
    const enFiebre = pasosFiebre > 0;
    if (enFiebre) capaHeroe.circle(p.x, p.y - alto, rh * 1.35).fill({ color: TEMA.ritmo.fiebre, alpha: 0.35 + 0.3 * (1 - fase.fase) });
    capaHeroe.circle(p.x, p.y - alto, rh).fill(COLOR_HEROE).stroke({ width: Math.max(2, rh * 0.18), color: 0xffffff });
    for (const lado of [-1, 1]) capaHeroe.circle(p.x + lado * rh * 0.35, p.y - alto - rh * 0.15, rh * 0.14).fill(0x1a1030);
    // La sonrisa: un arco que empieza en su propio extremo (sin moveTo, Pixi lo uniría con el último punto dibujado).
    const boca = { x: p.x, y: p.y - alto + rh * 0.12, r: rh * 0.38 };
    capaHeroe.moveTo(boca.x + Math.cos(0.2) * boca.r, boca.y + Math.sin(0.2) * boca.r);
    capaHeroe.arc(boca.x, boca.y, boca.r, 0.2, Math.PI - 0.2).stroke({ width: Math.max(2, rh * 0.1), color: 0x1a1030 });
    // Zoom y temblor del mundo.
    const zoom = zoomActual(golpe);
    const cx = disp.tablero.x + disp.tablero.ancho / 2;
    const cy = disp.tablero.y + disp.tablero.alto / 2;
    const tx = temblor * celda * 0.08 * Math.sin(reloj / 23);
    const ty = temblor * celda * 0.08 * Math.cos(reloj / 29);
    mundo.scale.set(1 + zoom);
    mundo.position.set(tx - cx * zoom, ty - cy * zoom);

    // HUD: arriba, el nivel, los corazones y los bichos; la barra de fiebre sobre el tablero; abajo, la barra del pulso.
    hud.clear();
    const total = estado.config.llegadas.reduce((s, gr) => s + gr.length, 0);
    textoArriba.text = `Nivel ${nivel}/${NIVELES_HEROE.length}  ·  Bichos ${estado.derrotados}/${total}  ·  ${'♥'.repeat(estado.vidas)}${'♡'.repeat(Math.max(0, estado.config.vidas - estado.vidas))}`;
    textoArriba.position.set(12, 12);
    const barraY = disp.tablero.y - 18;
    hud.roundRect(disp.tablero.x, barraY, disp.tablero.ancho, 8, 4).fill(TEMA.ritmo.fondoBarra);
    const carga = enFiebre ? pasosFiebre / PASOS_DE_FIEBRE : fiebre / FIEBRE.llena;
    hud.roundRect(disp.tablero.x, barraY, disp.tablero.ancho * carga, 8, 4).fill(enFiebre ? TEMA.ritmo.fiebre : TEMA.ritmo.carga);
    // Barra del pulso: marcas que llegan al centro desde los dos lados en cada pulso.
    const by = disp.tablero.y + disp.tablero.alto + Math.min(70, (h - disp.tablero.y - disp.tablero.alto) * 0.35);
    const mitad = Math.min(w * 0.42, 180);
    const latido = 1 - fase.fase;
    hud.moveTo(w / 2 - mitad, by).lineTo(w / 2 + mitad, by).stroke({ width: 2, color: 0x4a3f80 });
    for (let i = 0; i < 4; i++) {
      const d = ((i + 1 - fase.fase) / 4) * mitad;
      const alfa = 1 - (i + 1 - fase.fase) / 4;
      for (const s of [-1, 1]) hud.roundRect(w / 2 + s * d - 3, by - 12, 6, 24, 3).fill({ color: TEMA.ritmo.bien, alpha: alfa });
    }
    hud.circle(w / 2, by, 14 + 6 * latido * latido).stroke({ width: 3, color: TEMA.ritmo.perfecto, alpha: 0.6 + 0.4 * latido });
    const k = Math.floor(rel() / periodoMs(bpm()));
    textoAyuda.text =
      k < CUENTA_ATRAS - 1
        ? `${CUENTA_ATRAS - 1 - k}…`
        : 'Desliza al ritmo: el héroe deja arena al moverse. Con 4 granos la casilla estalla y daña a los bichos de al lado';
    textoAyuda.style.wordWrapWidth = Math.min(w - 24, 360);
    textoAyuda.position.set(w / 2, by + 26);
    textoCentro.position.set(w / 2, disp.tablero.y + disp.tablero.alto / 2);
    textoSub.position.set(w / 2, disp.tablero.y + disp.tablero.alto / 2 + 40);
    // Notas flotantes.
    notas = notas.filter((n) => {
      const v = (reloj - n.nacio) / 700;
      if (v >= 1) {
        n.t.destroy();
        return false;
      }
      n.t.y = n.y - v * 36;
      n.t.alpha = 1 - v * v;
      return true;
    });
  };

  app.ticker.add((ticker: Ticker) => {
    reloj += ticker.deltaMS;
    golpe = pasarTiempo(golpe, ticker.deltaMS).golpe;
    temblor = Math.max(0, temblor - ticker.deltaMS / 300);
    const r = rel();
    const p = pulso(r, bpm());
    if (p.indice !== ultimoPulsoSonado) {
      ultimoPulsoSonado = p.indice;
      if (estado.fase === 'jugando') sonido.pulso(p.indice % 4 === 0, pasosFiebre > 0);
    }
    while (estado.fase === 'jugando' && r >= instanteDePulso(resueltos + 1, bpm())) {
      resueltos++;
      resolverPulso();
    }
    dibujar();
  });
}
