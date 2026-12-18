// Modo Duelo (`?modo=duelo`): tú contra un rival por la arena. Tocas una casilla vacía o tuya y pones un grano; con 4
// granos se derrumba, reparte arena a sus vecinas y las conquista para ti, y la cadena sigue. Gana quien deja al otro
// sin casillas. Las reglas y el rival son del núcleo (`jugarDuelo`, `mejorJugada`); aquí solo se anima y se dibuja.
import { Application, Container, Graphics, Text } from 'pixi.js';
import type { Ticker } from 'pixi.js';
import { RIVALES_DUELO, azarDuelo, bombaLista, iniciarDuelo, jugadaValida, jugarDuelo, mejorJugada, recuento } from '@pila/core';
import type { CasillaDuelo, EstadoDuelo, Jugada, RivalDuelo } from '@pila/core';
import type { Almacen } from './almacenamiento.ts';
import { disponer } from './disposicion.ts';
import type { Disposicion, Punto } from './disposicion.ts';
import type { Coordenada } from './dueloVista.ts';
import { casillaEn, duracionOleada, guardarVictoria, leerRivalDesbloqueado, partePropia } from './dueloVista.ts';
import { GOLPE_INICIAL, pasarTiempo, registrarGolpes, zoomActual } from './golpeSeco.ts';
import type { EstadoGolpe } from './golpeSeco.ts';
import type { Sonido } from './sonido.ts';
import { TEMA } from './tema.ts';

const COLOR = {
  tuyo: 0x37c3ff,
  tuyoClaro: 0x9be6ff,
  rival: 0xff5d73,
  rivalClaro: 0xffb3be,
  barril: 0xc9a14a,
  vacia: 0x2a2350,
  bomba: 0xffb02e,
} as const;
/** Pausa antes de que el rival juegue, y cuánto antes se marca la casilla que va a tocar. */
const PIENSA_MS = 650;
const MARCA_MS = 300;
const PONER_MS = 130;

type Cuadro = { readonly casillas: EstadoDuelo['casillas']; readonly derrumbes: readonly Coordenada[]; readonly dura: number; readonly k: number };
type Efecto = { readonly x: number; readonly y: number; readonly nacio: number; readonly color: number };
type Fase = 'presenta' | 'elige' | 'anima' | 'piensa' | 'fin';

export async function arrancarDuelo(contenedor: HTMLElement, sonido: Sonido, almacen: Almacen, semillaInicial: number): Promise<void> {
  const app = new Application();
  await app.init({ background: TEMA.colores.fondo, resizeTo: contenedor, resolution: window.devicePixelRatio, autoDensity: true, antialias: true });
  contenedor.appendChild(app.canvas);

  const mundo = new Container();
  const capaCeldas = new Graphics();
  const capaEfectos = new Graphics();
  mundo.addChild(capaCeldas, capaEfectos);
  const hud = new Graphics();
  const estilo = (tamano: number, color: number = TEMA.colores.texto) => ({
    fontFamily: TEMA.tipografia.familia,
    fontWeight: 'bold' as const,
    fontSize: tamano,
    fill: color,
    stroke: { color: 0x000000, width: 4 },
  });
  const textoRival = new Text({ text: '', style: estilo(20) });
  textoRival.anchor.set(0.5, 0);
  const textoLema = new Text({ text: '', style: { ...estilo(13), fontWeight: 'normal' as const, wordWrap: true, wordWrapWidth: 300, align: 'center' as const } });
  textoLema.anchor.set(0.5, 0);
  const textoTurnos = new Text({ text: '', style: estilo(14) });
  textoTurnos.anchor.set(0.5, 0);
  const textoBomba = new Text({ text: 'BOMBA', style: estilo(14) });
  textoBomba.anchor.set(0.5);
  const textoAyuda = new Text({ text: '', style: { ...estilo(13), fontWeight: 'normal' as const, wordWrap: true, wordWrapWidth: 300, align: 'center' as const } });
  textoAyuda.anchor.set(0.5, 0);
  const capaNotas = new Container();
  const velo = new Graphics();
  const textoCentro = new Text({ text: '', style: { ...estilo(34), align: 'center' as const } });
  textoCentro.anchor.set(0.5);
  const textoSub = new Text({ text: '', style: { ...estilo(16), fontWeight: 'normal' as const, align: 'center' as const, wordWrap: true, wordWrapWidth: 300 } });
  textoSub.anchor.set(0.5, 0);
  app.stage.addChild(mundo, hud, textoRival, textoLema, textoTurnos, textoBomba, textoAyuda, capaNotas, velo, textoCentro, textoSub);

  const primero = RIVALES_DUELO[0];
  if (primero === undefined) return;
  let indice = leerRivalDesbloqueado(almacen);
  let rival: RivalDuelo = RIVALES_DUELO[indice] ?? primero;
  let semilla = semillaInicial >>> 0;
  let azar = azarDuelo(semilla);
  let estado: EstadoDuelo = iniciarDuelo(rival.config);
  let vista: EstadoDuelo['casillas'] = estado.casillas;
  let fase: Fase = 'presenta';
  let reloj = 0;
  let cuadros: Cuadro[] = [];
  let cuadroDesde = 0;
  let tras: { estado: EstadoDuelo; conquistadas: number; quien: 1 | 2; oleadas: number } | null = null;
  let piensaDesde = 0;
  let jugadaRival: Jugada | null = null;
  let ultimaRival: { c: Coordenada; t: number } | null = null;
  let bombaArmada = false;
  let efectos: Efecto[] = [];
  let golpe: EstadoGolpe = GOLPE_INICIAL;
  let temblor = 0;
  let sacudida = 0;
  let notas: { readonly t: Text; readonly nacio: number; readonly y: number }[] = [];
  let disp: Disposicion = disponer(app.screen.width, app.screen.height, estado.config.lado);
  let botonBomba = { x: 0, y: 0, r: 0 };

  const centro = (c: Coordenada): Punto => {
    const r = disp.celdas[c.y]?.[c.x];
    return r === undefined ? { x: 0, y: 0 } : { x: r.x + r.ancho / 2, y: r.y + r.alto / 2 };
  };
  const soltarNota = (texto: string, p: Punto, color: number, tamano: number): void => {
    const t = new Text({ text: texto, style: estilo(tamano, color) });
    t.anchor.set(0.5);
    t.position.set(p.x, p.y);
    capaNotas.addChild(t);
    notas.push({ t, nacio: reloj, y: p.y });
  };
  const medioTablero = (): Punto => ({ x: disp.tablero.x + disp.tablero.ancho / 2, y: disp.tablero.y + disp.tablero.alto / 2 });

  const presentar = (i: number): void => {
    indice = i;
    rival = RIVALES_DUELO[i] ?? rival;
    semilla = (semilla + 1) >>> 0;
    azar = azarDuelo(semilla);
    estado = iniciarDuelo(rival.config);
    vista = estado.casillas;
    cuadros = [];
    tras = null;
    jugadaRival = null;
    ultimaRival = null;
    bombaArmada = false;
    efectos = [];
    fase = 'presenta';
    textoCentro.text = `Rival ${i + 1}/${RIVALES_DUELO.length}\n${rival.nombre.toUpperCase()}`;
    textoSub.text = `${rival.lema}\n\nToca para empezar`;
  };

  /** Juega `j` con quien tenga el turno y prepara la animación: el grano puesto y luego cada oleada de la cadena. */
  const jugar = (j: Jugada): void => {
    const quien = estado.turno;
    const r = jugarDuelo(estado, j);
    if (r === null) return;
    if (j.bomba === true) {
      soltarNota('¡BOMBA!', centro(j), COLOR.bomba, 28);
      temblor = Math.max(temblor, 0.6);
      sonido.tocar({ t: 0, tipo: 'golpe', k: 2 });
    } else {
      sonido.colocar();
    }
    cuadros = [{ casillas: r.trasPoner, derrumbes: [], dura: PONER_MS, k: 0 }];
    r.oleadas.forEach((o, i) => cuadros.push({ casillas: o.casillas, derrumbes: o.derrumbes, dura: duracionOleada(i + 1), k: i + 1 }));
    cuadroDesde = reloj;
    vista = r.trasPoner;
    tras = { estado: r.estado, conquistadas: r.conquistadas, quien, oleadas: r.oleadas.length };
    fase = 'anima';
    if (quien === 2) ultimaRival = { c: j, t: reloj };
  };

  /** Lo que se ve y se oye al empezar cada oleada. */
  const mostrarOleada = (c: Cuadro, quien: 1 | 2): void => {
    const color = quien === 1 ? COLOR.tuyoClaro : COLOR.rivalClaro;
    for (const d of c.derrumbes) efectos.push({ x: d.x, y: d.y, nacio: reloj, color });
    if (c.k === 0) return;
    sonido.tocar({ t: 0, tipo: 'derrumbe', k: Math.min(8, c.k) });
    temblor = Math.max(temblor, Math.min(1, 0.25 + c.k * 0.12));
    if (c.k >= 2) soltarNota(`CADENA ×${c.k}`, medioTablero(), 0xffe14d, Math.min(44, 24 + c.k * 2));
  };

  const terminarAnimacion = (): void => {
    if (tras === null) return;
    const { estado: nuevo, conquistadas, quien, oleadas } = tras;
    const bombaAntes = bombaLista(estado, 1);
    tras = null;
    estado = nuevo;
    vista = nuevo.casillas;
    if (conquistadas > 0) {
      golpe = registrarGolpes({ ...golpe, vistos: { dano: 0, caidos: 0 } }, { dano: conquistadas, caidos: conquistadas >= 3 ? 1 : 0 });
      sonido.tocar({ t: 0, tipo: conquistadas >= 3 ? 'caida' : 'golpe', k: 1 });
      const texto = quien === 1 ? `+${conquistadas} conquistada${conquistadas === 1 ? '' : 's'}` : `−${conquistadas} perdida${conquistadas === 1 ? '' : 's'}`;
      soltarNota(texto, { x: medioTablero().x, y: medioTablero().y + 40 }, quien === 1 ? COLOR.tuyoClaro : COLOR.rivalClaro, 22);
    }
    if (quien === 1 && oleadas >= 2 && bombaLista(nuevo, 1) && !bombaAntes) {
      soltarNota('¡BOMBA LISTA!', { x: botonBomba.x, y: botonBomba.y - botonBomba.r - 14 }, COLOR.bomba, 20);
    }
    if (estado.fase === 'terminada') {
      fase = 'fin';
      const gano = estado.ganador === 1;
      sonido.fin(gano);
      if (gano) {
        const siguiente = guardarVictoria(almacen, indice);
        const ultimo = indice === RIVALES_DUELO.length - 1;
        textoCentro.text = ultimo ? '¡CAMPEÓN DE LA ARENA!' : '¡VICTORIA!';
        textoSub.text = ultimo ? 'Has vencido a los cinco rivales.\nToca para volver a empezar' : `Siguiente rival: ${RIVALES_DUELO[siguiente]?.nombre ?? ''}\nToca para seguir`;
      } else {
        textoCentro.text = estado.ganador === 0 ? 'EMPATE' : 'DERROTA';
        textoSub.text = `${rival.nombre} se queda la arena.\nToca para reintentar`;
      }
      return;
    }
    if (estado.turno === 2) {
      fase = 'piensa';
      piensaDesde = reloj;
      jugadaRival = mejorJugada(estado, rival.profundidad, azar, rival.ruido);
    } else {
      fase = 'elige';
    }
  };

  const tocarCasilla = (c: Coordenada): void => {
    const j: Jugada = bombaArmada ? { ...c, bomba: true } : c;
    if (!jugadaValida(estado, j)) {
      sacudida = 1;
      soltarNota('Solo en casillas vacías o tuyas', { x: centro(c).x, y: centro(c).y - 20 }, 0xffffff, 14);
      return;
    }
    bombaArmada = false;
    jugar(j);
  };

  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  app.stage.on('pointerdown', (e) => {
    const p = { x: e.global.x, y: e.global.y };
    if (fase === 'presenta') {
      fase = 'elige';
      textoCentro.text = '';
      textoSub.text = '';
      return;
    }
    if (fase === 'fin') {
      const gano = estado.ganador === 1;
      presentar(gano ? (indice + 1) % RIVALES_DUELO.length : indice);
      return;
    }
    if (fase !== 'elige') return;
    if (Math.hypot(p.x - botonBomba.x, p.y - botonBomba.y) <= botonBomba.r * 1.2) {
      if (bombaLista(estado, 1)) bombaArmada = !bombaArmada;
      else soltarNota('Haz cadenas para cargarla', { x: botonBomba.x, y: botonBomba.y - botonBomba.r - 12 }, COLOR.bomba, 14);
      return;
    }
    const c = casillaEn(disp, p.x, p.y);
    if (c !== null) tocarCasilla(c);
  });
  app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const dibujarCasilla = (g: Graphics, c: CasillaDuelo, x: number, y: number, umbral: number): void => {
    const r = disp.celdas[y]?.[x];
    if (r === undefined) return;
    const { celda } = disp;
    const radio = celda * TEMA.proporciones.radioCelda;
    const aPunto = c.granos >= umbral - 1 && c.dueno !== 0;
    const latido = aPunto ? 0.5 + 0.5 * Math.sin(reloj / 110 + x + y) : 0;
    let color: number = COLOR.vacia;
    if (c.dueno === 1) color = COLOR.tuyo;
    else if (c.dueno === 2) color = COLOR.rival;
    else if (c.granos > 0) color = COLOR.barril;
    const alfa = c.dueno === 0 ? 1 : 0.45 + 0.18 * Math.min(c.granos, 3);
    g.roundRect(r.x, r.y, r.ancho, r.alto, radio).fill(COLOR.vacia);
    g.roundRect(r.x, r.y, r.ancho, r.alto, radio).fill({ color, alpha: alfa });
    if (aPunto) g.roundRect(r.x, r.y, r.ancho, r.alto, radio).stroke({ width: Math.max(2, celda * 0.06), color: 0xffffff, alpha: 0.35 + 0.5 * latido });
    if (c.dueno === 0 && c.granos > 0) g.roundRect(r.x + celda * 0.1, r.y + celda * 0.1, r.ancho - celda * 0.2, r.alto - celda * 0.2, radio).stroke({ width: Math.max(2, celda * 0.05), color: 0x5a4210 });
    const n = Math.min(c.granos, 6);
    for (let i = 0; i < n; i++) {
      const ang = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
      const d = n === 1 ? 0 : celda * 0.2;
      const rg = celda * (0.075 + 0.02 * latido);
      g.circle(r.x + celda / 2 + Math.cos(ang) * d, r.y + celda / 2 + Math.sin(ang) * d, rg).fill(TEMA.colores.grano);
    }
  };

  const dibujar = (): void => {
    const w = app.screen.width;
    const h = app.screen.height;
    disp = disponer(w, h, estado.config.lado);
    const { celda } = disp;
    const umbral = estado.config.umbral;
    capaCeldas.clear();
    vista.forEach((fila, y) => fila.forEach((c, x) => dibujarCasilla(capaCeldas, c, x, y, umbral)));
    // Dónde puedes jugar (en tu turno): un borde tenue.
    if (fase === 'elige') {
      vista.forEach((fila, y) =>
        fila.forEach((_, x) => {
          const r = disp.celdas[y]?.[x];
          if (r === undefined || !jugadaValida(estado, bombaArmada ? { x, y, bomba: true } : { x, y })) return;
          capaCeldas.roundRect(r.x + 2, r.y + 2, r.ancho - 4, r.alto - 4, celda * 0.12).stroke({ width: 1.5, color: bombaArmada ? COLOR.bomba : COLOR.tuyoClaro, alpha: bombaArmada ? 0.5 : 0.25 });
        }),
      );
    }
    // La casilla que el rival está a punto de tocar, y la última que tocó.
    if (fase === 'piensa' && jugadaRival !== null && reloj - piensaDesde > PIENSA_MS - MARCA_MS) {
      const p = centro(jugadaRival);
      const u = (reloj - piensaDesde - (PIENSA_MS - MARCA_MS)) / MARCA_MS;
      capaCeldas.circle(p.x, p.y, celda * (0.75 - 0.3 * u)).stroke({ width: 3, color: jugadaRival.bomba === true ? COLOR.bomba : COLOR.rivalClaro, alpha: 0.4 + 0.6 * u });
    }
    if (ultimaRival !== null && reloj - ultimaRival.t < 1200) {
      const p = centro(ultimaRival.c);
      capaCeldas.circle(p.x, p.y, celda * 0.45).stroke({ width: 2, color: COLOR.rivalClaro, alpha: 1 - (reloj - ultimaRival.t) / 1200 });
    }
    // Destellos y chispas de cada derrumbe.
    capaEfectos.clear();
    efectos = efectos.filter((ef) => reloj - ef.nacio < 420);
    const radio = celda * TEMA.proporciones.radioCelda;
    for (const ef of efectos) {
      const u = (reloj - ef.nacio) / 420;
      const c = centro(ef);
      const r = disp.celdas[ef.y]?.[ef.x];
      if (r !== undefined) capaEfectos.roundRect(r.x, r.y, r.ancho, r.alto, radio).fill({ color: ef.color, alpha: 0.9 * (1 - u) });
      capaEfectos.circle(c.x, c.y, celda * (0.3 + 0.9 * u)).stroke({ width: Math.max(1, celda * 0.08 * (1 - u)), color: 0xffffff, alpha: 1 - u });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + ef.x * 0.7 + ef.y;
        capaEfectos.circle(c.x + Math.cos(a) * celda * 1.1 * u, c.y + Math.sin(a) * celda * 1.1 * u, celda * 0.06 * (1 - u)).fill(TEMA.animacion.estallido.chispas.colores[i % 5] ?? 0xffffff);
      }
    }
    // Zoom del golpe seco, temblor de la cadena y sacudida de una jugada no válida.
    const zoom = zoomActual(golpe);
    const m = medioTablero();
    const tx = temblor * celda * 0.08 * Math.sin(reloj / 23) + sacudida * celda * 0.12 * Math.sin(reloj / 12);
    const ty = temblor * celda * 0.08 * Math.cos(reloj / 29);
    mundo.scale.set(1 + zoom);
    mundo.position.set(tx - m.x * zoom, ty - m.y * zoom);

    // HUD: arriba el rival y la barra del territorio; abajo la bomba y los turnos.
    hud.clear();
    textoRival.text = `${rival.nombre}  ·  rival ${indice + 1}/${RIVALES_DUELO.length}`;
    textoRival.position.set(w / 2, 10);
    textoLema.text = rival.lema;
    textoLema.style.wordWrapWidth = Math.min(w - 24, 360);
    textoLema.position.set(w / 2, 36);
    const barraY = disp.tablero.y - 22;
    const ancho = disp.tablero.ancho;
    const parte = partePropia(estado.fase === 'jugando' && fase === 'anima' ? { ...estado, casillas: vista } : estado);
    hud.roundRect(disp.tablero.x, barraY, ancho, 12, 6).fill(COLOR.rival);
    hud.roundRect(disp.tablero.x, barraY, Math.max(0, ancho * parte), 12, 6).fill(COLOR.tuyo);
    hud.rect(disp.tablero.x + ancho / 2 - 1, barraY - 3, 2, 18).fill(0xffffff);
    const r = recuento(vista);
    const debajo = disp.tablero.y + disp.tablero.alto;
    const libre = h - debajo;
    botonBomba = { x: w / 2, y: debajo + Math.min(64, libre * 0.38), r: Math.max(22, Math.min(34, libre * 0.16)) };
    const lista = bombaLista(estado, 1);
    const cargaRival = estado.carga[1];
    const brillo = lista ? 0.6 + 0.4 * Math.sin(reloj / 140) : 0.35;
    hud.circle(botonBomba.x, botonBomba.y, botonBomba.r).fill({ color: lista ? COLOR.bomba : 0x3a3168, alpha: bombaArmada ? 1 : brillo });
    if (bombaArmada) hud.circle(botonBomba.x, botonBomba.y, botonBomba.r + 6).stroke({ width: 3, color: 0xffffff });
    for (let i = 0; i < estado.config.cargaBomba; i++) {
      const a = -Math.PI / 2 + ((i - (estado.config.cargaBomba - 1) / 2) * 0.5);
      const px = botonBomba.x + Math.cos(a) * (botonBomba.r + 12);
      const py = botonBomba.y + Math.sin(a) * (botonBomba.r + 12);
      hud.circle(px, py, 5).fill(i < estado.carga[0] ? COLOR.bomba : 0x3a3168);
    }
    textoBomba.text = bombaArmada ? 'ELIGE' : 'BOMBA';
    textoBomba.position.set(botonBomba.x, botonBomba.y);
    const quedan = Math.max(0, estado.config.turnos - estado.jugadas[0]);
    textoTurnos.text = `Tú ${r.casillas[0]} casillas  ·  ${rival.nombre} ${r.casillas[1]}${cargaRival >= estado.config.cargaBomba ? ' (¡con bomba!)' : ''}  ·  te quedan ${quedan} jugadas`;
    textoTurnos.style.fontSize = Math.max(11, Math.min(14, w / 34));
    textoTurnos.position.set(w / 2, botonBomba.y + botonBomba.r + 14);
    textoAyuda.text =
      fase === 'piensa'
        ? `${rival.nombre} piensa…`
        : bombaArmada
          ? 'La bomba pone un grano en la casilla y en sus 4 vecinas, aunque sean del rival'
          : estado.jugadas[0] < 3
            ? 'Toca una casilla vacía o tuya. Con 4 granos estalla, conquista a sus vecinas y puede encadenar. Deja al rival sin casillas'
            : '';
    textoAyuda.style.wordWrapWidth = Math.min(w - 24, 360);
    textoAyuda.position.set(w / 2, textoTurnos.y + 22);
    // Velo de la presentación y del final.
    velo.clear();
    if (fase === 'presenta' || fase === 'fin') {
      velo.rect(0, 0, w, h).fill({ color: 0x000000, alpha: 0.6 });
      textoCentro.position.set(w / 2, h * 0.4);
      textoSub.style.wordWrapWidth = Math.min(w - 32, 360);
      textoSub.position.set(w / 2, h * 0.4 + 52);
    }
    notas = notas.filter((n) => {
      const v = (reloj - n.nacio) / 800;
      if (v >= 1) {
        n.t.destroy();
        return false;
      }
      n.t.y = n.y - v * 40;
      n.t.alpha = 1 - v * v;
      return true;
    });
  };

  presentar(indice);
  app.ticker.add((ticker: Ticker) => {
    const paso = pasarTiempo(golpe, ticker.deltaMS);
    golpe = paso.golpe;
    reloj += ticker.deltaMS;
    temblor = Math.max(0, temblor - ticker.deltaMS / 350);
    sacudida = Math.max(0, sacudida - ticker.deltaMS / 250);
    // La cadena avanza con el reloj del golpe seco: durante el parón del impacto no corre.
    if (fase === 'anima') {
      cuadroDesde += ticker.deltaMS - paso.avanceMs;
      for (;;) {
        const c = cuadros[0];
        if (c === undefined || reloj - cuadroDesde < c.dura) break;
        cuadros.shift();
        cuadroDesde += c.dura;
        const siguiente = cuadros[0];
        if (siguiente === undefined) {
          terminarAnimacion();
          break;
        }
        vista = siguiente.casillas;
        mostrarOleada(siguiente, tras?.quien ?? 1);
      }
    } else if (fase === 'piensa' && reloj - piensaDesde >= PIENSA_MS) {
      if (jugadaRival === null) fase = 'elige';
      else jugar(jugadaRival);
    }
    dibujar();
  });
}
