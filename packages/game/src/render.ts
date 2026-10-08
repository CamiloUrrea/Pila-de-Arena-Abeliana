// Único módulo que usa PixiJS: dibuja lo que describen `disponer`, `disponerMano`, `describirCeldas` y los cuadros de
// la cascada, y traduce clics, toques y teclas a llamadas al controlador puro. No decide nada del juego.
import { Application, Container, Graphics, Text } from 'pixi.js';
import type { FederatedPointerEvent, Ticker } from 'pixi.js';
import type { Estado, Evento, Resultado } from '@pila/core';
import { MODO_NORMAL, construirCascada, cotaPuntosVivos, modoGuiado } from './cascada.ts';
import type { Cuadro, Etiqueta, Popup } from './cascada.ts';
import {
  ciclar,
  colocar,
  confirmar,
  deshacer,
  deshacerDesdeFicha,
  seleccionar,
} from './controlador.ts';
import type { ErrorControlador, EstadoInterfaz, PasoInterfaz } from './controlador.ts';
import {
  botonConfirmarEn,
  botonDeshacerEn,
  botonAyudaEn,
  botonContinuarEn,
  celdaEn,
  disponerAyuda,
  disponerFichasTiradas,
  disponerIndicadores,
  disponerNarracion,
  disponerPantalla,
  fichaEn,
  trayectoPunto,
} from './disposicion.ts';
import type {
  Disposicion,
  DisposicionAyuda,
  DisposicionFinDeRonda,
  DisposicionIndicadores,
  DisposicionMano,
  Punto,
  Rect,
} from './disposicion.ts';
import { accionDeTecla, sueltaAceleracion } from './entrada.ts';
import type { AccionTecla } from './entrada.ts';
import { accionContinuar, esFinDeRonda, faseDeFlujo, interpretarAceptar, interpretarAyuda, interpretarEspacio, permitida } from './flujo.ts';
import type { Continuacion, EscenaJuego, InfoSesion } from './juego.ts';
import type { AccionFlujo, FaseFlujo } from './flujo.ts';
import {
  colorMedidor,
  describirIndicadores,
  fichasTiradas,
  intensidadPulso,
  proporcionMedidor,
  puntosMostrados,
  suavizar,
} from './indicadores.ts';
import type { Indicadores } from './indicadores.ts';
import { CASCADA, LADO_MAXIMO } from './parametros.ts';
import { calcularPrevistasConCandidata } from './previsualizacion.ts';
import { avanzar, crearReproductor, cuadroActual, ritmoEfectivo, saltar, terminado } from './reproductor.ts';
import type { Reproductor } from './reproductor.ts';
import { RITMO_POR_DEFECTO, formatearRitmo, siguienteRitmo } from './ritmo.ts';
import { TEMA } from './tema.ts';
import type { AspectoBoton } from './tema.ts';
import type { EstadoPartida, ResumenPartida } from './partida.ts';
import type { ContextoFin, TextosAyuda, TextosFinDeRonda } from './textos.ts';
import {
  TEXTOS,
  describirAyuda,
  describirError,
  describirFinDeRonda,
  describirGrano,
  formatearPuntos,
  lineaInformacion,
  lineasMazo,
} from './textos.ts';
import { empezarRepeticion, repeticionDisponible, terminarRepeticion, ultimaCascada } from './repeticion.ts';
import type { UltimaCascada } from './repeticion.ts';
import { PATRONES_GRANOS, describirCeldas } from './vista.ts';
import type { CeldaDescrita } from './vista.ts';

/**
 * La escena de PixiJS cumple la interfaz mínima que usa el controlador del juego (`EscenaJuego`, en `juego.ts`):
 * `mostrarRonda` empieza a mostrar una ronda (borra cualquier cascada o mensaje pendiente, pone el medidor sin animación
 * y redibuja todo con el lado de la ronda), `mostrarMensaje` y `fijarSesion`.
 */
export type Escena = EscenaJuego;

/**
 * Opciones de la escena. Los avisos (`al…`) permiten a quien la crea llevar el registro de la ronda sin que la escena
 * sepa nada de él.
 */
export type OpcionesEscena = {
  /** Ritmo inicial de la animación; las teclas `+` y `-` lo cambian. */
  readonly ritmo?: number;
  /**
   * Si la pantalla tiembla tras las oleadas grandes; quien crea la escena lo decide con `temblorActivo` (la URL y
   * `prefers-reduced-motion`). Por defecto, no.
   */
  readonly temblor?: boolean;
  /**
   * Se llama cuando el jugador pulsa continuar en un fin (otra ronda en práctica, siguiente ronda o nueva partida);
   * quien crea la escena crea la ronda y la muestra con `mostrarRonda`.
   */
  readonly alContinuar: (continuacion: Continuacion) => void;
  /** Se llama con los eventos de cada `Confirmar` aceptado. */
  readonly alConfirmar?: (eventos: readonly Evento[]) => void;
  /** Se llama con cada Deshacer aceptado, también el de una ficha. */
  readonly alDeshacer?: () => void;
  /** Se llama una vez por ronda, con el estado final, cuando se llega al fin de ronda (tras su última cascada). */
  readonly alFinDeRonda?: (estado: Estado) => void;
  /** Se llama al pedir copiar el registro (tecla C). */
  readonly alCopiar?: () => void;
  /** Si la cascada que va a empezar va guiada (más lenta y narrada); sin esta opción, nunca. */
  readonly guiaActiva?: () => boolean;
  /** Se llama al terminar cada cascada, entera o saltada, diciendo si tuvo alguna oleada (las repeticiones, no). */
  readonly alTerminarCascada?: (conOleadas: boolean) => void;
  /** Se llama al empezar a ver otra vez la última cascada (tecla R) y al terminar o cancelar esa repetición. */
  readonly alRepetir?: () => void;
  readonly alFinRepeticion?: () => void;
  /** Se llama cuando la persona abre la ayuda (tecla o botón); la apertura automática no la avisa. */
  readonly alAbrirAyuda?: () => void;
};

/** Resumen de una partida sin registros, por si el fin se dibuja antes de que llegue el de verdad. */
const RESUMEN_VACIO: ResumenPartida = { rondasSuperadas: 0, rondaAlcanzada: 0, puntosAcumulados: 0, avalanchaMax: 0 };

/** Cascada en curso: el reproductor y el estado de interfaz que se muestra al terminar. */
type Animacion = {
  readonly rep: Reproductor;
  /** El estado de interfaz que se muestra al terminar: el nuevo tras confirmar, o el real de antes en una repetición. */
  readonly final: EstadoInterfaz;
  /** Si es una repetición de la última cascada (solo visual). */
  readonly repeticion: boolean;
  /** La cascada de esta tirada como «última cascada», para poder repetirla cuando termine (`null` si no explotó nada). */
  readonly candidata: UltimaCascada | null;
};

const manoCompleta = (estado: Estado): boolean => estado.mano.length > 0 && estado.mano.every((g) => g.celda !== null);

/**
 * Máximo de puntos viajeros a la vez: la cota calculada `cotaPuntosVivos` para el lado máximo (un grupo por celda del
 * perímetro y oleada, de las oleadas que pueden coincidir). Una prueba comprueba la cota con muchas partidas. La reserva
 * de textos nunca pasa de aquí.
 */
const MAXIMO_POPUPS = cotaPuntosVivos(LADO_MAXIMO);

/**
 * Crea la aplicación de PixiJS dentro de `contenedor`, ajustada a la ventana y a la densidad de píxeles, y atiende
 * los gestos del jugador. Qué entrada se acepta lo decide solo la fase del flujo (`faseDeFlujo` y `permitida`).
 */
export async function crearEscena(contenedor: HTMLElement, opciones: OpcionesEscena): Promise<Escena> {
  const app = new Application();
  await app.init({
    background: TEMA.colores.fondo,
    resizeTo: window,
    resolution: window.devicePixelRatio,
    autoDensity: true,
    antialias: true,
  });
  contenedor.appendChild(app.canvas);

  // Capas: el tablero se redibuja en cada cuadro de una cascada; la mano, el mazo, el contorno de las celdas
  // cargadas y el final de ronda, solo al cambiar el estado; los puntos flotantes y la banda superior (con el
  // medidor y las tiradas) son objetos persistentes que se actualizan en cada cuadro.
  const capaTablero = new Container();
  const capaCargadas = new Container();
  const capaMano = new Container();
  const capaPopups = new Container();
  const capaFin = new Container();
  // El botón «?» y el panel de ayuda van por encima de todo; la narración, junto a la mano.
  const capaAyuda = new Container();
  const narracion = crearNarracion();
  const bandaSuperior = crearBandaSuperior();
  app.stage.addChild(capaTablero, capaCargadas, capaMano, capaPopups, capaFin, bandaSuperior.contenedor, narracion.texto, capaAyuda);
  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  const mostrarPopups = crearReservaPopups(capaPopups, MAXIMO_POPUPS);

  let ui: EstadoInterfaz | undefined;
  let tablero: Disposicion | undefined;
  let mano: DisposicionMano | undefined;
  /** Celda bajo el ratón, para la vista previa de la candidata; `null` fuera del tablero y con puntero táctil. */
  let celdaRaton: Punto | null = null;
  /** Mensaje de la última acción imposible; se borra con la siguiente acción. */
  let mensaje: string | null = null;
  /** Si el mensaje es un error (rojo claro) o un aviso (color normal). */
  let mensajeEsError = true;
  let sesion: InfoSesion = { banda: '', linea: '', resumen: null };
  /** Partida en la que se juega la ronda mostrada; `null` en modo práctica. */
  let partida: EstadoPartida | null = null;
  /** Si ya se avisó del fin de la ronda en curso. */
  let finAvisado = false;
  /** Cascada que se está reproduciendo; mientras exista, la interacción está bloqueada. */
  let animacion: Animacion | null = null;
  let ritmo = opciones.ritmo ?? RITMO_POR_DEFECTO;
  /** Si el jugador mantiene Espacio durante la cascada: el reloj va `CASCADA.factorAcelerar` veces más rápido. */
  let acelerando = false;
  const temblor = opciones.temblor ?? false;
  /** Si el panel «Cómo se juega» está abierto: tapa todo y detiene la cascada. */
  let ayudaAbierta = false;
  /** La última cascada con alguna explosión, para verla otra vez con R; solo en memoria y solo de la ronda en curso. */
  let ultima: UltimaCascada | null = null;
  let fin: DisposicionFinDeRonda | undefined;
  /** Puntos que muestra el relleno del medidor, suavizados hacia `puntosMostrados`. */
  let medidor = 0;
  /** Tiempo de reloj acumulado por el ticker, para el pulso de las celdas cargadas. */
  let reloj = 0;
  let indicadores: DisposicionIndicadores | undefined;

  const vaciar = (capa: Container): void => {
    for (const hijo of capa.removeChildren()) hijo.destroy({ children: true });
  };

  /** La fase del flujo: la única fuente de verdad de qué entrada se acepta. */
  const fase = (): FaseFlujo | undefined =>
    ui === undefined ? undefined : faseDeFlujo({
          animando: animacion !== null,
          estado: ui.estado,
          partida,
          ayuda: ayudaAbierta,
          repeticion: animacion?.repeticion ?? false,
        });

  /** Puntos que debe mostrar el medidor: durante una cascada suben al terminar cada oleada. */
  const objetivoMedidor = (): number => {
    if (ui === undefined) return 0;
    const cuadro = animacion === null ? null : cuadroActual(animacion.rep);
    return puntosMostrados(ui.estado.puntos, cuadro, ui.estado.puntos);
  };

  /**
   * Indicadores que se muestran. Durante una cascada, las tiradas ya vienen descontadas del estado nuevo; el mazo es el
   * del estado de antes, coherente con la mano confirmada que sigue a la vista.
   */
  const indicadoresActuales = (): Indicadores | undefined => {
    if (ui === undefined) return undefined;
    const base = describirIndicadores(ui.estado, objetivoMedidor());
    if (animacion === null) return base;
    return { ...base, tiradas: describirIndicadores(animacion.final.estado).tiradas };
  };

  /** Actualiza la banda superior y, durante una cascada, el tablero y los puntos flotantes con el cuadro actual. */
  const dibujarCuadroActual = (): void => {
    const info = indicadoresActuales();
    if (ui === undefined || tablero === undefined || indicadores === undefined || info === undefined) return;
    const cuadro = animacion === null ? null : cuadroActual(animacion.rep);
    const textoRitmo =
      cuadro !== null && acelerando
        ? TEXTOS.ritmoAcelerado(formatearRitmo(ritmo), formatearRitmo(CASCADA.factorAcelerar))
        : TEXTOS.ritmo(formatearRitmo(ritmo));
    // Mientras se repite la última cascada, la banda lo dice en el sitio del texto de la partida.
    const banda = animacion?.repeticion === true ? TEXTOS.repeticion : sesion.banda;
    bandaSuperior.actualizar(indicadores, banda, textoRitmo, cuadro, info, medidor);
    // El temblor mueve el tablero; los puntos viajeros, que van al medidor, no.
    const paso = tablero.celda + tablero.hueco;
    const desplazamiento = temblor && cuadro !== null ? cuadro.temblor : { x: 0, y: 0 };
    capaTablero.position.set(desplazamiento.x * paso, desplazamiento.y * paso);
    const zonaNarracion = disponerNarracion({ ancho: app.screen.width, alto: app.screen.height });
    narracion.mostrar(cuadro?.narracion ?? null, zonaNarracion);
    if (cuadro === null) {
      mostrarPopups([], tablero, indicadores);
      return;
    }
    vaciar(capaTablero);
    capaTablero.addChild(dibujarCuadro(tablero, cuadro));
    mostrarPopups(cuadro.popups, tablero, indicadores);
  };

  const dibujar = (): void => {
    vaciar(capaTablero);
    vaciar(capaMano);
    vaciar(capaFin);
    vaciar(capaAyuda);
    if (ui === undefined) return;
    dibujarAyuda();
    const { estado } = ui;
    const ventana = { ancho: app.screen.width, alto: app.screen.height };
    // Toda la disposición sale del estado mostrado: al pasar a una ronda con otro lado, el tablero se rehace con él.
    const pantalla = disponerPantalla(ventana, estado.config.lado, estado.mano.length);
    tablero = pantalla.tablero;
    mano = pantalla.mano;
    indicadores = pantalla.indicadores;
    fin = pantalla.fin;
    const jugando = fase() === 'jugando';
    vaciar(capaCargadas);
    capaMano.addChild(dibujarMazo(pantalla.mazo, describirIndicadores(estado).mazo));

    if (animacion !== null) {
      // Durante la cascada se ve la mano que se confirmó, atenuada y sin botones activos.
      capaMano.addChild(
        dibujarMano(mano, ui, {
          // En una cascada guiada, esta línea es la de la narración (que se dibuja en cada cuadro).
          linea: lineaInformacion({
            mensaje: null,
            descripcion: '',
            animando: true,
            narrada: animacion.rep.cascada.narrada,
            repetible: false,
            factorAcelerar: formatearRitmo(CASCADA.factorAcelerar),
          }),
          error: false,
          bloqueada: true,
          confirmar: false,
          deshacer: false,
        }),
      );
      dibujarCuadroActual();
      return;
    }

    capaTablero.addChild(dibujarTablero(tablero, ui, jugando ? celdaRaton : null));
    // Las celdas a un grano de caer, solo mientras se coloca: su contorno pulsa con el ticker.
    if (jugando) capaCargadas.addChild(dibujarCargadas(tablero, describirCeldas(estado.celdas, estado.config.umbral)));
    const seleccionado = ui.seleccionado === null ? undefined : estado.mano[ui.seleccionado];
    const f = fase();
    const linea = lineaInformacion({
      mensaje,
      descripcion: seleccionado === undefined ? TEXTOS.manoCompleta : describirGrano(seleccionado.tipo),
      animando: false,
      narrada: false,
      repetible: f !== undefined && repeticionDisponible(f, ultima),
      factorAcelerar: formatearRitmo(CASCADA.factorAcelerar),
    });
    capaMano.addChild(
      dibujarMano(mano, ui, {
        linea,
        error: mensaje !== null && mensajeEsError,
        bloqueada: !jugando,
        confirmar: manoCompleta(estado),
        deshacer: estado.ordenColocacion.length > 0,
      }),
    );
    const contexto: ContextoFin =
      partida === null
        ? { modo: 'practica', sesion: sesion.linea }
        : { modo: 'partida', partida, resumen: sesion.resumen ?? RESUMEN_VACIO, sesion: sesion.linea };
    const resultado = describirFinDeRonda(estado, contexto);
    if (resultado !== null) capaFin.addChild(dibujarFinDeRonda(fin, resultado));
    dibujarCuadroActual();
  };

  /** El botón «?» en la esquina y, si está abierto, el panel «Cómo se juega» con la configuración de la ronda mostrada. */
  const dibujarAyuda = (): void => {
    if (ui === undefined) return;
    const ventana = { ancho: app.screen.width, alto: app.screen.height };
    capaAyuda.addChild(dibujarBoton(disponerIndicadores(ventana).ayuda, TEXTOS.botonAyuda, TEMA.ayuda.boton));
    if (!ayudaAbierta) return;
    const textos = describirAyuda(ui.estado.config);
    capaAyuda.addChild(dibujarPanelAyuda(disponerAyuda(ventana, textos.lineas.length), textos));
  };

  const abrirAyuda = (): void => {
    ayudaAbierta = true;
    acelerando = false;
    dibujar();
  };

  /** La persona abre la ayuda (tecla o botón): se cuenta en el registro de la ronda. */
  const abrirAyudaPorLaPersona = (): void => {
    opciones.alAbrirAyuda?.();
    abrirAyuda();
  };

  const cerrarAyuda = (): void => {
    ayudaAbierta = false;
    dibujar();
  };

  /** Aplica un paso del controlador: un error se muestra como mensaje; si no, cambia el estado. Siempre redibuja. */
  const ejecutar = (paso: Resultado<PasoInterfaz, ErrorControlador>): void => {
    if (paso.ok) {
      ui = paso.valor.ui;
      mensaje = null;
    } else {
      mensaje = describirError(paso.error);
      mensajeEsError = true;
    }
    dibujar();
  };

  /** Como `ejecutar`, avisando de cada Deshacer aceptado. */
  const ejecutarDeshacer = (paso: Resultado<PasoInterfaz, ErrorControlador>): void => {
    if (paso.ok) opciones.alDeshacer?.();
    ejecutar(paso);
  };

  /** Avisa una sola vez por ronda de que se llegó al fin, antes de dibujarlo, para que las estadísticas ya cuenten. */
  const avisarSiTermino = (): void => {
    // En todos los fines, también los de una partida (rondaGanada, partidaPerdida y partidaGanada): `esFinDeRonda`.
    const f = fase();
    if (ui === undefined || finAvisado || f === undefined || !esFinDeRonda(f)) return;
    finAvisado = true;
    opciones.alFinDeRonda?.(ui.estado);
  };

  /** Termina la cascada en curso y muestra el estado nuevo, con la mano nueva y sin vista previa. */
  const terminarAnimacion = (): void => {
    if (animacion === null) return;
    const { repeticion, candidata } = animacion;
    if (repeticion) {
      // Una repetición es solo visual: se vuelve exactamente al estado real, sin avisar de nada más.
      opciones.alFinRepeticion?.();
    } else {
      opciones.alTerminarCascada?.(animacion.rep.cascada.pasos.some((p) => p.tipo === 'oleada'));
      ultima = candidata;
    }
    ui = animacion.final;
    animacion = null;
    celdaRaton = null;
    mensaje = null;
    acelerando = false;
    if (!repeticion) avisarSiTermino();
    dibujar();
  };

  /** Empieza a ver otra vez la última cascada, a cámara lenta y narrada, desde lo que se veía antes de confirmar. */
  const repetir = (actual: EstadoInterfaz): void => {
    if (ultima === null) return;
    const r = empezarRepeticion(ultima, actual);
    if (!r.ok) {
      mensaje = describirError(r.error);
      mensajeEsError = true;
      dibujar();
      return;
    }
    opciones.alRepetir?.();
    // Mientras dura se muestra lo de antes de confirmar; al acabar, `final` devuelve el estado real tal cual.
    ui = r.valor.antes;
    animacion = { rep: r.valor.rep, final: terminarRepeticion(r.valor), repeticion: true, candidata: null };
    mensaje = null;
    celdaRaton = null;
    acelerando = false;
    dibujar();
  };

  /** Confirma la tirada y empieza su cascada; un error del controlador o de la cascada se muestra como mensaje. */
  const intentarConfirmar = (actual: EstadoInterfaz): void => {
    const paso = confirmar(actual);
    if (!paso.ok) {
      ejecutar(paso);
      return;
    }
    const { estadoAntes, eventos } = paso.valor;
    opciones.alConfirmar?.(eventos);
    // Desde que se confirma, la cascada anterior ya no se puede repetir; esta, si explota algo, cuando termine.
    ultima = null;
    const { lado, umbral, multiplicadorPorOleada } = estadoAntes.config;
    const modo = (opciones.guiaActiva?.() ?? false) ? modoGuiado() : MODO_NORMAL;
    const cascada = construirCascada(estadoAntes.celdas, eventos, lado, umbral, multiplicadorPorOleada, TEMA, CASCADA, modo);
    if (!cascada.ok) {
      // La tirada ya está resuelta en el núcleo: se muestra el estado nuevo sin animación y se avisa del fallo.
      ui = paso.valor.ui;
      mensaje = describirError(cascada.error);
      mensajeEsError = true;
      avisarSiTermino();
      dibujar();
      return;
    }
    animacion = { rep: crearReproductor(cascada.valor), final: paso.valor.ui, repeticion: false, candidata: ultimaCascada(actual, eventos) };
    mensaje = null;
    celdaRaton = null;
    if (terminado(animacion.rep)) terminarAnimacion();
    else dibujar();
  };

  /** Salta al final de la cascada en curso. */
  const saltarAnimacion = (): void => {
    if (animacion === null) return;
    animacion = { ...animacion, rep: saltar(animacion.rep) };
    terminarAnimacion();
  };

  app.ticker.add((ticker: Ticker) => {
    reloj += ticker.deltaMS;
    const { cargada, medidor: estiloMedidor } = TEMA.indicadores;
    capaCargadas.alpha = cargada.alfaMinima + (cargada.alfaMaxima - cargada.alfaMinima) * intensidadPulso(reloj, cargada.periodoMs);
    // Mantener Espacio acelera el reloj de la cascada (y el del medidor, para que la siga).
    const ritmoReloj = ritmoEfectivo(ritmo, animacion !== null && acelerando);
    if (animacion !== null && !ayudaAbierta) {
      animacion = { ...animacion, rep: avanzar(animacion.rep, ticker.deltaMS, ritmoReloj) };
      if (terminado(animacion.rep)) terminarAnimacion();
    }
    // El relleno del medidor se acerca a su objetivo al ritmo de la animación.
    medidor = suavizar(medidor, objetivoMedidor(), ticker.deltaMS * ritmoReloj, estiloMedidor.constanteMs);
    dibujarCuadroActual();
  });

  /** Ejecuta una acción de entrada si la fase la permite; si no, no hace nada. */
  const intentar = (accion: AccionFlujo, ejecutarAccion: (actual: EstadoInterfaz) => void): void => {
    const f = fase();
    if (ui === undefined || f === undefined || !permitida(f, accion)) return;
    ejecutarAccion(ui);
  };

  /** Acción de flujo de un clic o toque en `p`, con lo que hay que hacer; `null` si no cae sobre nada. */
  const accionEnPunto = (p: Punto): [AccionFlujo, (actual: EstadoInterfaz) => void] | null => {
    const f = fase();
    if (ui === undefined || f === undefined) return null;
    // Con la ayuda abierta, cualquier clic o toque la cierra; el botón «?» la abre en cualquier otra fase.
    if (f === 'ayuda') return ['cerrarAyuda', cerrarAyuda];
    // Durante una repetición, cualquier clic o toque la cancela.
    if (f === 'repeticion') return ['cancelarRepeticion', saltarAnimacion];
    if (indicadores !== undefined && botonAyudaEn(p, indicadores)) return ['abrirAyuda', abrirAyudaPorLaPersona];
    // Mientras se anima, cualquier clic o toque salta al final.
    if (f === 'animando') return ['saltar', saltarAnimacion];
    const continuar = accionContinuar(f);
    if (continuar !== null) return fin !== undefined && botonContinuarEn(p, fin) ? aceptarComo(continuar) : null;
    const celda = tablero === undefined ? null : celdaEn(p, tablero);
    if (celda !== null) return ['colocar', (u) => ejecutar(colocar(u, celda.x, celda.y))];
    const ficha = mano === undefined ? null : fichaEn(p, mano);
    if (ficha !== null) {
      // Una ficha sin colocar se elige; una colocada se deshace si es la última (si no, el error explica por qué).
      if (ui.estado.mano[ficha]?.celda === null) return ['seleccionar', (u) => ejecutar(seleccionar(u, ficha))];
      return ['deshacer', (u) => ejecutarDeshacer(deshacerDesdeFicha(u, ficha))];
    }
    if (mano !== undefined && botonConfirmarEn(p, mano)) return ['confirmar', intentarConfirmar];
    if (mano !== undefined && botonDeshacerEn(p, mano)) return ['deshacer', (u) => ejecutarDeshacer(deshacer(u))];
    return null;
  };

  /** Si el punto cae sobre algo que responde a un clic, para el cursor de mano. */
  const accionable = (p: Punto): boolean => {
    const f = fase();
    if (ui === undefined || f === undefined) return false;
    if (f === 'ayuda' || (indicadores !== undefined && botonAyudaEn(p, indicadores))) return true;
    if (f === 'animando') return false;
    const accion = accionEnPunto(p);
    if (accion === null || !permitida(f, accion[0])) return false;
    const { estado, seleccionado } = ui;
    switch (accion[0]) {
      case 'colocar':
        return seleccionado !== null;
      case 'deshacer': {
        // En una ficha colocada, solo si es la última; en el botón, si hay algo que deshacer.
        const ficha = mano === undefined ? null : fichaEn(p, mano);
        return ficha === null ? estado.ordenColocacion.length > 0 : estado.ordenColocacion.at(-1) === ficha;
      }
      case 'confirmar':
        return manoCompleta(estado);
      default:
        return true;
    }
  };

  app.stage.on('pointertap', (e: FederatedPointerEvent) => {
    const accion = accionEnPunto({ x: e.global.x, y: e.global.y });
    if (accion !== null) intentar(...accion);
  });

  const moverRaton = (celda: Punto | null): void => {
    if (celda?.x === celdaRaton?.x && celda?.y === celdaRaton?.y) return;
    celdaRaton = celda;
    if (animacion === null) dibujar();
  };
  app.stage.on('pointermove', (e: FederatedPointerEvent) => {
    const p = { x: e.global.x, y: e.global.y };
    app.canvas.style.cursor = accionable(p) ? 'pointer' : 'default';
    // Solo el ratón tiene vista previa al pasar, y solo mientras se juega: con un dedo no hay «pasar por encima».
    const conVista = e.pointerType === 'mouse' && fase() === 'jugando' && tablero !== undefined;
    moverRaton(conVista && tablero !== undefined ? celdaEn(p, tablero) : null);
  });
  app.canvas.addEventListener('pointerleave', () => moverRaton(null));

  /** Lo que hace cada significado de Intro o Espacio. */
  const aceptarComo = (significado: AccionFlujo): [AccionFlujo, (actual: EstadoInterfaz) => void] => {
    if (significado === 'saltar') return ['saltar', saltarAnimacion];
    if (significado === 'otraRonda' || significado === 'siguienteRonda' || significado === 'nuevaPartida') {
      return [significado, () => opciones.alContinuar(significado)];
    }
    if (significado === 'cerrarAyuda') return ['cerrarAyuda', cerrarAyuda];
    if (significado === 'cancelarRepeticion') return ['cancelarRepeticion', saltarAnimacion];
    if (significado === 'acelerar') {
      return [
        'acelerar',
        () => {
          acelerando = true;
        },
      ];
    }
    return ['confirmar', intentarConfirmar];
  };

  /** Acción de flujo de una tecla, con lo que hay que hacer, o `null`. Intro y Espacio dependen de la fase. */
  const accionDeTeclaEnFase = (accion: AccionTecla, f: FaseFlujo): [AccionFlujo, (actual: EstadoInterfaz) => void] | null => {
    switch (accion.tipo) {
      case 'seleccionar':
        return ['seleccionar', (u) => ejecutar(seleccionar(u, accion.indice))];
      case 'ciclar':
        return ['ciclar', (u) => ejecutar(ciclar(u, accion.direccion))];
      case 'deshacer':
        return ['deshacer', (u) => ejecutarDeshacer(deshacer(u))];
      case 'ritmo':
        return [
          'ritmo',
          () => {
            ritmo = siguienteRitmo(ritmo, accion.direccion);
            dibujarCuadroActual();
          },
        ];
      case 'repetir':
        return repeticionDisponible(f, ultima) ? ['repetir', repetir] : null;
      case 'copiar':
        return ['copiar', () => opciones.alCopiar?.()];
      case 'ayuda':
      case 'escape': {
        const significado = interpretarAyuda(f, accion.tipo);
        if (significado === 'abrirAyuda') return ['abrirAyuda', abrirAyudaPorLaPersona];
        if (significado === 'cancelarRepeticion') return ['cancelarRepeticion', saltarAnimacion];
        return significado === null ? null : ['cerrarAyuda', cerrarAyuda];
      }
      case 'aceptar':
        return aceptarComo(interpretarAceptar(f));
      case 'espacio': {
        const significado = interpretarEspacio(f, accion.repetida);
        return significado === null ? null : aceptarComo(significado);
      }
    }
  };

  window.addEventListener('keydown', (e) => {
    const f = fase();
    if (f === undefined) return;
    const accion = accionDeTecla({ tecla: e.key, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, repetida: e.repeat });
    if (accion === null) return;
    e.preventDefault();
    const enFase = accionDeTeclaEnFase(accion, f);
    if (enFase !== null) intentar(...enFase);
  });
  // Soltar Espacio, o perder el foco (la tecla puede soltarse fuera de la ventana), deja de acelerar.
  window.addEventListener('keyup', (e) => {
    if (sueltaAceleracion(e.key)) acelerando = false;
  });
  window.addEventListener('blur', () => {
    acelerando = false;
  });

  app.renderer.on('resize', dibujar);
  return {
    mostrarRonda: (ronda) => {
      ui = ronda.ui;
      partida = ronda.partida;
      animacion = null;
      ultima = null;
      mensaje = null;
      celdaRaton = null;
      finAvisado = false;
      // El medidor arranca en los puntos de la ronda (0 en una nueva), sin animación.
      medidor = ronda.ui.estado.puntos;
      dibujar();
    },
    mostrarMensaje: (texto, error = true) => {
      mensaje = texto;
      mensajeEsError = error;
      dibujar();
    },
    fijarSesion: (info) => {
      sesion = info;
      dibujar();
    },
    abrirAyuda,
  };
}

/** Línea de la narración guiada: un texto persistente que se actualiza en cada cuadro, oculto sin narración. */
function crearNarracion() {
  const { tipografia, ayuda } = TEMA;
  const texto = new Text({ text: '', style: { fontFamily: tipografia.familia, fontWeight: 'bold', fontSize: 12, fill: ayuda.narracion } });
  texto.anchor.set(0.5);
  texto.visible = false;
  const mostrar = (frase: string | null, r: Rect): void => {
    if (frase === null || r.ancho <= 0 || r.alto <= 0) {
      texto.visible = false;
      return;
    }
    fijar(texto, 'text', frase);
    fijar(texto.style, 'fontSize', tamanoQueCabe(frase, r.ancho, r.alto * 0.6));
    texto.position.set(r.x + r.ancho / 2, r.y + r.alto / 2);
    texto.visible = true;
  };
  return { texto, mostrar };
}

/** Panel «Cómo se juega»: el velo del fin sobre la banda central, el título, una fila por frase y la pista de cierre. */
function dibujarPanelAyuda(d: DisposicionAyuda, textos: TextosAyuda): Container {
  const { tipografia, finDeRonda, ayuda } = TEMA;
  const contenedor = new Container();
  const v = d.velo;
  if (v.ancho <= 0 || v.alto <= 0) return contenedor;
  contenedor.addChild(new Graphics().rect(v.x, v.y, v.ancho, v.alto).fill({ color: finDeRonda.velo.color, alpha: finDeRonda.velo.opacidad }));
  const linea = (texto: string, r: Rect | undefined, color: number, peso: 'normal' | 'bold', fraccion: number): void => {
    if (r === undefined || r.ancho <= 0 || r.alto <= 0) return;
    const t = new Text({
      text: texto,
      style: { fontFamily: tipografia.familia, fontWeight: peso, fontSize: tamanoQueCabe(texto, r.ancho, r.alto * fraccion), fill: color },
    });
    t.anchor.set(0.5);
    t.position.set(r.x + r.ancho / 2, r.y + r.alto / 2);
    contenedor.addChild(t);
  };
  linea(textos.titulo, d.titulo, ayuda.titulo, 'bold', 0.8);
  for (const [i, frase] of textos.lineas.entries()) linea(frase, d.lineas[i], ayuda.texto, 'normal', 0.75);
  linea(textos.cierre, d.cierre, ayuda.cierre, 'normal', 0.8);
  return contenedor;
}

/** Asigna una propiedad solo si cambia, para no regenerar la textura de un texto sin necesidad. */
function fijar<T, K extends keyof T>(objeto: T, clave: K, valor: T[K]): void {
  if (objeto[clave] !== valor) objeto[clave] = valor;
}

/** Tamaño de letra que cabe en `ancho` para `texto` (aproximando el ancho medio de un carácter), sin pasar de `maximo`. */
function tamanoQueCabe(texto: string, ancho: number, maximo: number): number {
  return Math.max(1, Math.min(maximo, ancho / (Math.max(1, texto.length) * 0.58)));
}

/** Coloca un texto con el tamaño que cabe en `r` (sin pasar de `fraccion` de su alto) y lo devuelve. */
function encajar(t: Text, valor: string, r: Rect, fraccion: number): void {
  fijar(t, 'text', valor);
  fijar(t.style, 'fontSize', tamanoQueCabe(valor, r.ancho, r.alto * fraccion));
}

/**
 * Banda superior con objetos persistentes. Arriba: la semilla y el lado a la izquierda, la etiqueta de cadena
 * «Oleada k · ×m · +P» centrada (solo durante una cascada, con el multiplicador resaltado) y el ritmo a la derecha.
 * Abajo: la barra del medidor con su relleno, su texto «P / M» a la derecha y las fichas de tiradas.
 */
function crearBandaSuperior() {
  const { colores, tipografia, bandaSuperior: estilo, indicadores: estiloIndicadores } = TEMA;
  const contenedor = new Container();
  const texto = (color: number, peso: 'normal' | 'bold'): Text =>
    new Text({ text: '', style: { fontFamily: tipografia.familia, fontWeight: peso, fontSize: 12, fill: color } });
  const informacion = texto(colores.texto, tipografia.pesoInformacion);
  const oleada = texto(estilo.etiqueta.color, 'bold');
  const multiplicador = texto(estilo.etiqueta.resaltado, 'bold');
  const puntos = texto(estilo.etiqueta.color, 'bold');
  const ritmo = texto(estilo.ritmo.color, 'normal');
  const textoMedidor = texto(estiloIndicadores.medidor.texto, 'bold');
  const barra = new Graphics();
  const relleno = new Graphics();
  const tiradas = new Graphics();
  informacion.anchor.set(0, 0.5);
  for (const t of [oleada, multiplicador, puntos, textoMedidor]) t.anchor.set(0, 0.5);
  ritmo.anchor.set(1, 0.5);
  contenedor.addChild(barra, relleno, tiradas, informacion, oleada, multiplicador, puntos, ritmo, textoMedidor);

  const actualizar = (
    d: DisposicionIndicadores,
    textoInformacion: string,
    textoRitmo: string,
    cuadro: Cuadro | null,
    info: Indicadores,
    puntosRelleno: number,
  ): void => {
    const centro = (r: Rect): number => r.y + r.alto / 2;

    encajar(informacion, textoInformacion, d.semilla, 0.62);
    informacion.position.set(d.semilla.x, centro(d.semilla));
    encajar(ritmo, textoRitmo, d.ritmo, estilo.ritmo.tamano);
    ritmo.position.set(d.ritmo.x + d.ritmo.ancho, centro(d.ritmo));

    // Medidor: fondo de la barra, relleno según los puntos suavizados y texto «P / M» fuera de la barra.
    const b = d.barra;
    const radio = b.alto / 2;
    barra.clear();
    relleno.clear();
    if (b.ancho > 0 && b.alto > 0) {
      barra.roundRect(b.x, b.y, b.ancho, b.alto, radio).fill(estiloIndicadores.medidor.barra);
      const proporcion = proporcionMedidor(puntosRelleno, info.medidor.meta);
      const ancho = b.ancho * proporcion;
      if (ancho > 0) relleno.roundRect(b.x, b.y, ancho, b.alto, Math.min(radio, ancho / 2)).fill(colorMedidor(proporcion));
    }
    encajar(textoMedidor, info.medidor.texto, d.textoMedidor, 0.8);
    textoMedidor.position.set(d.textoMedidor.x, centro(d.textoMedidor));

    // Tiradas: llenas las que quedan; las gastadas, solo el contorno.
    tiradas.clear();
    const llenas = fichasTiradas(info.tiradas);
    const { llena, vacia, grosorVacia } = estiloIndicadores.tiradas;
    for (const [i, f] of disponerFichasTiradas(d.tiradas, llenas.length).entries()) {
      if (f.radio <= 0) continue;
      if (llenas[i] === true) tiradas.circle(f.x, f.y, f.radio).fill(llena);
      else {
        const w = f.radio * grosorVacia;
        tiradas.circle(f.x, f.y, f.radio - w / 2).stroke({ width: w, color: vacia });
      }
    }

    const etiqueta: Etiqueta | null = cuadro?.etiqueta ?? null;
    for (const t of [oleada, multiplicador, puntos]) t.visible = etiqueta !== null;
    if (etiqueta === null || cuadro === null) return;
    const partes: [Text, string][] = [
      [oleada, TEXTOS.oleada(etiqueta.oleada)],
      [multiplicador, etiqueta.multiplicador],
      [puntos, TEXTOS.puntosDeTirada(formatearPuntos(cuadro.puntosTirada))],
    ];
    const completo = partes.map(([, t]) => t).join('');
    const tamano = tamanoQueCabe(completo, d.etiqueta.ancho, d.etiqueta.alto * estilo.etiqueta.tamano);
    for (const [t, valor] of partes) {
      fijar(t, 'text', valor);
      fijar(t.style, 'fontSize', tamano);
    }
    // Las tres partes, una detrás de otra, centradas en conjunto en su rectángulo.
    let x = d.etiqueta.x + d.etiqueta.ancho / 2 - partes.reduce((suma, [t]) => suma + t.width, 0) / 2;
    for (const [t] of partes) {
      t.position.set(x, centro(d.etiqueta));
      x += t.width;
    }
  };
  return { contenedor, actualizar };
}

/** Texto del mazo en su rectángulo, una línea por recuento («Mazo 17», «Normal 12»…). */
function dibujarMazo(r: Rect, mazo: Indicadores['mazo']): Container {
  const { tipografia, indicadores } = TEMA;
  const contenedor = new Container();
  if (r.ancho <= 0 || r.alto <= 0) return contenedor;
  const lineas = lineasMazo(mazo);
  const larga = lineas.reduce((a, l) => (l.length > a.length ? l : a), '');
  const t = new Text({
    text: lineas.join('\n'),
    style: {
      fontFamily: tipografia.familia,
      fontSize: tamanoQueCabe(larga, r.ancho, r.alto / (lineas.length * 1.3)),
      fill: indicadores.mazo.texto,
      lineHeight: (r.alto / lineas.length) * 0.95,
    },
  });
  t.anchor.set(0, 0.5);
  t.position.set(r.x, r.y + r.alto / 2);
  contenedor.addChild(t);
  return contenedor;
}

/**
 * Contorno de las celdas cargadas (a un grano de caer), por fuera de la celda, en el hueco: así se distingue sobre
 * el fondo y no tapa los puntos. La opacidad de la capa pulsa con el ticker.
 */
function dibujarCargadas(d: Disposicion, celdas: readonly CeldaDescrita[]): Graphics {
  const { proporciones, indicadores } = TEMA;
  const g = new Graphics();
  if (d.celda <= 0) return g;
  const w = d.hueco * indicadores.cargada.grosor;
  for (const c of celdas) {
    const r = d.celdas[c.y]?.[c.x];
    if (!c.cargada || r === undefined || w <= 0) continue;
    g.roundRect(r.x - w / 2, r.y - w / 2, r.ancho + w, r.alto + w, r.ancho * proporciones.radioCelda + w / 2).stroke({
      width: w,
      color: indicadores.cargada.color,
    });
  }
  return g;
}

/**
 * Reserva de textos para los puntos viajeros: crea como mucho `maximo` objetos de texto, la primera vez que hacen
 * falta, y los reutiliza en cada cuadro (cambiando texto, posición y escala, según `trayectoPunto`); los que sobran se
 * ocultan. El tamaño de letra es fijo por tablero y el del trayecto se consigue con la escala, para no regenerar la
 * textura en cada cuadro.
 */
function crearReservaPopups(capa: Container, maximo: number) {
  const { tipografia, animacion } = TEMA;
  const estilo = animacion.popups;
  const textos: Text[] = [];
  return (popups: readonly Popup[], d: Disposicion, indicadores: DisposicionIndicadores): void => {
    const tamano = Math.max(1, d.celda * estilo.tamano);
    for (let i = 0; i < maximo; i++) {
      const p = popups[i];
      let t = textos[i];
      if (p === undefined || d.celda <= 0) {
        if (t !== undefined) t.visible = false;
        continue;
      }
      if (t === undefined) {
        t = new Text({
          text: '',
          style: {
            fontFamily: tipografia.familia,
            fontWeight: 'bold',
            fontSize: tamano,
            fill: estilo.relleno,
            stroke: { color: estilo.contorno, width: tamano * estilo.grosorContorno },
          },
        });
        t.anchor.set(0.5);
        textos.push(t);
        capa.addChild(t);
      }
      fijar(t, 'text', p.texto);
      if (t.style.fontSize !== tamano) {
        t.style.fontSize = tamano;
        t.style.stroke = { color: estilo.contorno, width: tamano * estilo.grosorContorno };
      }
      const posicion = trayectoPunto(d, indicadores, p, p.escala, p.avance);
      t.position.set(posicion.x, posicion.y);
      t.scale.set(posicion.tamano / tamano);
      t.visible = true;
    }
  };
}

function dibujarTablero(d: Disposicion, ui: EstadoInterfaz, celdaRaton: Punto | null): Container {
  const contenedor = new Container();
  if (d.celda <= 0) return contenedor;
  const { estado } = ui;
  const { previstas, candidata } = calcularPrevistasConCandidata(estado, ui.seleccionado, celdaRaton);
  for (const c of describirCeldas(estado.celdas, estado.config.umbral, previstas, candidata)) {
    const r = d.celdas[c.y]?.[c.x];
    if (r !== undefined) contenedor.addChild(dibujarCelda(r, c));
  }
  return contenedor;
}

/** Centro en píxeles de una posición en unidades de celda (el centro de la celda `(x, y)` es `(x, y)`). */
function aPixeles(d: Disposicion, x: number, y: number): Punto {
  const paso = d.celda + d.hueco;
  return { x: d.tablero.x + d.celda / 2 + x * paso, y: d.tablero.y + d.celda / 2 + y * paso };
}

/**
 * Dibuja un cuadro de la cascada: la carga mostrada, la anticipación, los impactos, el pulso de las celdas que
 * alcanzan el umbral, las apariciones y los granos en vuelo.
 */
function dibujarCuadro(d: Disposicion, cuadro: Cuadro): Container {
  const { animacion } = TEMA;
  const contenedor = new Container();
  if (d.celda <= 0) return contenedor;
  const clave = (x: number, y: number): string => `${x},${y}`;
  const alertas = new Map(cuadro.alertas.map((a) => [clave(a.x, a.y), a.intensidad]));
  const inestables = new Map(cuadro.inestables.map((a) => [clave(a.x, a.y), a.intensidad]));
  const impactos = new Map(cuadro.impactos.map((a) => [clave(a.x, a.y), a.progreso]));
  const apariciones = new Map(cuadro.adiciones.map((a) => [clave(a.x, a.y), a.progreso]));
  // Las celdas que crecen se dibujan al final, por encima de sus vecinas.
  const encima: Container[] = [];
  // Con umbral infinito, el color de cada celda es el de su carga: lo inestable se ve con el parpadeo.
  for (const c of describirCeldas(cuadro.celdas, Number.POSITIVE_INFINITY)) {
    const r = d.celdas[c.y]?.[c.x];
    if (r === undefined) continue;
    const k = clave(c.x, c.y);
    const alerta = alertas.get(k) ?? 0;
    const impacto = impactos.get(k);
    const parpadeo = Math.max(alerta, inestables.get(k) ?? 0);
    const destello = impacto === undefined ? 0 : animacion.destelloImpacto.opacidad * (1 - impacto);
    const celda = dibujarCelda(r, c, parpadeo, destello);
    let escala = 1;
    const progreso = apariciones.get(k);
    // Aparición: la celda crece un poco y vuelve a su tamaño a lo largo del paso.
    if (progreso !== undefined) escala *= 1 + animacion.escalaAparicion * Math.sin(Math.PI * progreso);
    if (alerta > 0) escala *= 1 + CASCADA.escalaAnticipacion * alerta;
    if (impacto !== undefined) escala *= 1 + CASCADA.escalaImpacto * Math.sin(Math.PI * impacto);
    if (escala === 1) {
      contenedor.addChild(celda);
      continue;
    }
    const cx = r.x + r.ancho / 2;
    const cy = r.y + r.alto / 2;
    celda.pivot.set(cx, cy);
    celda.position.set(cx, cy);
    celda.scale.set(escala);
    encima.push(celda);
  }
  for (const celda of encima) contenedor.addChild(celda);

  const { radio, relleno, contorno, grosorContorno } = animacion.granoVuelo;
  const r = d.celda * radio;
  const granos = new Graphics();
  for (const g of cuadro.granosEnVuelo) {
    const p = aPixeles(d, g.x, g.y);
    const w = r * grosorContorno;
    granos
      .circle(p.x, p.y, r - w / 2)
      .fill({ color: relleno, alpha: g.opacidad })
      .stroke({ width: w, color: contorno, alpha: g.opacidad });
  }
  contenedor.addChild(granos);
  return contenedor;
}

/**
 * Dibuja una celda; `alerta` (0 a 1) superpone el parpadeo en el color de inestable y `destello` (0 a 1), el del
 * impacto de un derrumbe, con esa opacidad.
 */
function dibujarCelda(r: Rect, c: CeldaDescrita, alerta = 0, destello = 0): Container {
  const { proporciones, tipografia, colores, granos, contornoPrevisto, animacion } = TEMA;
  const contenedor = new Container();
  const radioEsquina = r.ancho * proporciones.radioCelda;
  const g = new Graphics().roundRect(r.x, r.y, r.ancho, r.alto, radioEsquina).fill(c.color);
  if (alerta > 0) {
    g.roundRect(r.x, r.y, r.ancho, r.alto, radioEsquina).fill({
      color: colores.inestable,
      alpha: alerta * animacion.opacidadAlerta,
    });
  }
  if (destello > 0) {
    g.roundRect(r.x, r.y, r.ancho, r.alto, radioEsquina).fill({ color: animacion.destelloImpacto.color, alpha: destello });
  }

  if (c.inestablePrevista) {
    // Trazo exterior en el borde y filete interior justo dentro, ambos dentro de la celda.
    const w = r.ancho * contornoPrevisto.grosor;
    const trazo = (inset: number, color: number) =>
      g
        .roundRect(r.x + inset, r.y + inset, r.ancho - 2 * inset, r.alto - 2 * inset, Math.max(0, radioEsquina - inset))
        .stroke({ width: w, color });
    trazo(w / 2, contornoPrevisto.exterior);
    trazo((3 * w) / 2, contornoPrevisto.interior);
  }

  const cx = r.x + r.ancho / 2;
  const cy = r.y + r.alto / 2;
  const radio = c.radioGrano * r.ancho;
  for (const p of c.granos) {
    const x = cx + p.x * r.ancho;
    const y = cy + p.y * r.alto;
    if (p.fantasma) {
      // Solo el contorno, trazado hacia dentro para que el punto no crezca; el de la candidata, más fino y tenue.
      const w = radio * (p.candidata ? granos.candidata.grosor : granos.grosorFantasma);
      const alpha = p.candidata ? granos.candidata.alfa : 1;
      g.circle(x, y, radio - w / 2).stroke({ width: w, color: c.colorTinta, alpha });
    } else {
      g.circle(x, y, radio).fill(colores.grano);
    }
  }
  contenedor.addChild(g);

  if (c.texto !== undefined) {
    const numero = new Text({
      text: c.texto,
      style: {
        fontFamily: tipografia.familia,
        fontWeight: tipografia.pesoCarga,
        fontSize: Math.max(1, r.ancho * proporciones.textoCelda),
        fill: c.colorTinta,
      },
    });
    numero.anchor.set(0.5);
    numero.position.set(cx, cy);
    contenedor.addChild(numero);
  }
  return contenedor;
}

/** Qué muestra la banda inferior: la línea de información y qué está activo. */
type OpcionesMano = {
  readonly linea: string;
  /** La línea es un mensaje de error. */
  readonly error: boolean;
  /** Fichas y botones atenuados: hay una cascada en curso o la ronda terminó. */
  readonly bloqueada: boolean;
  readonly confirmar: boolean;
  readonly deshacer: boolean;
};

function dibujarBoton(r: Rect, texto: string, estilo: AspectoBoton): Container {
  const { tipografia, mano: proporciones } = TEMA;
  const contenedor = new Container();
  if (r.ancho <= 0 || r.alto <= 0) return contenedor;
  contenedor.addChild(new Graphics().roundRect(r.x, r.y, r.ancho, r.alto, r.alto * proporciones.radioBoton).fill(estilo.fondo));
  const etiqueta = new Text({
    text: texto,
    style: {
      fontFamily: tipografia.familia,
      fontWeight: tipografia.pesoInformacion,
      // Limitado también por el ancho, para que la palabra quepa en el botón.
      fontSize: Math.max(1, Math.min(r.alto * proporciones.textoBoton, (r.ancho * 1.3) / Math.max(1, texto.length))),
      fill: estilo.texto,
    },
  });
  etiqueta.anchor.set(0.5);
  etiqueta.position.set(r.x + r.ancho / 2, r.y + r.alto / 2);
  contenedor.addChild(etiqueta);
  return contenedor;
}

function dibujarMano(d: DisposicionMano, ui: EstadoInterfaz, opciones: OpcionesMano): Container {
  const { fichas: aspecto, colores, granos, tipografia, mano: proporciones, boton, botonPrimario } = TEMA;
  const contenedor = new Container();
  const controles = new Container();
  if (opciones.bloqueada) controles.alpha = proporciones.alfaBloqueada;
  contenedor.addChild(controles);

  for (const [i, f] of d.fichas.entries()) {
    const grano = ui.estado.mano[i];
    if (grano === undefined || f.radio <= 0) continue;
    const a = aspecto.tipos[grano.tipo];
    const ficha = new Graphics();
    const radio = f.radio * a.escala;
    if (a.forma === 'estrella') {
      ficha.star(f.x, f.y, aspecto.estrella.puntas, radio, radio * aspecto.estrella.radioInterior).fill(a.color);
    } else {
      ficha.circle(f.x, f.y, radio).fill(a.color);
    }
    // Los puntos de la ficha usan la disposición de los granos, tomando su diámetro como el lado de una celda.
    const lado = 2 * radio;
    for (const [px, py] of PATRONES_GRANOS[a.puntos] ?? []) {
      ficha.circle(f.x + px * granos.desplazamiento * lado, f.y + py * granos.desplazamiento * lado, granos.radio * lado);
    }
    if (a.puntos > 0) ficha.fill(colores.grano);
    if (grano.celda !== null) ficha.alpha = aspecto.alfaColocada;
    controles.addChild(ficha);

    if (i === ui.seleccionado && !opciones.bloqueada) {
      const w = f.radio * aspecto.anillo.grosor;
      controles.addChild(new Graphics().circle(f.x, f.y, f.radio - w / 2).stroke({ width: w, color: aspecto.anillo.color }));
    }
  }

  controles.addChild(dibujarBoton(d.confirmar, TEXTOS.confirmar, opciones.confirmar ? botonPrimario.activo : botonPrimario.desactivado));
  controles.addChild(dibujarBoton(d.deshacer, TEXTOS.deshacer, opciones.deshacer ? boton.activo : boton.desactivado));

  const rd = d.descripcion;
  if (rd.ancho > 0 && rd.alto > 0) {
    // El tamaño se limita también por el ancho, para que la línea quepa en ventanas estrechas.
    const descripcion = new Text({
      text: opciones.linea,
      style: {
        fontFamily: tipografia.familia,
        fontSize: Math.max(
          1,
          Math.min(rd.alto * proporciones.textoDescripcion, (rd.ancho / Math.max(1, opciones.linea.length)) * 1.8),
        ),
        fill: opciones.error ? colores.error : colores.texto,
      },
    });
    descripcion.anchor.set(0.5);
    descripcion.position.set(rd.x + rd.ancho / 2, rd.y + rd.alto / 2);
    contenedor.addChild(descripcion);
  }
  return contenedor;
}

/**
 * Fin de ronda o de partida: un velo sobre el tablero con el título (en el color de ganada si es un éxito y en el de
 * perdida si no), las cuatro líneas (la primera en negrita, la última con el texto secundario si es la de la sesión),
 * el botón primario de continuar y la pista de copiar.
 */
function dibujarFinDeRonda(d: DisposicionFinDeRonda, textos: TextosFinDeRonda): Container {
  const { tipografia, finDeRonda, botonPrimario } = TEMA;
  const contenedor = new Container();
  const v = d.velo;
  if (v.ancho <= 0 || v.alto <= 0) return contenedor;
  contenedor.addChild(new Graphics().rect(v.x, v.y, v.ancho, v.alto).fill({ color: finDeRonda.velo.color, alpha: finDeRonda.velo.opacidad }));
  const linea = (texto: string, r: Rect, color: number, peso: 'normal' | 'bold', fraccion: number): void => {
    if (r.ancho <= 0 || r.alto <= 0 || texto === '') return;
    const t = new Text({
      text: texto,
      style: { fontFamily: tipografia.familia, fontWeight: peso, fontSize: tamanoQueCabe(texto, r.ancho, r.alto * fraccion), fill: color },
    });
    t.anchor.set(0.5);
    t.position.set(r.x + r.ancho / 2, r.y + r.alto / 2);
    contenedor.addChild(t);
  };
  linea(textos.titulo, d.titulo, textos.exito ? finDeRonda.titulo.ganada : finDeRonda.titulo.perdida, 'bold', 0.85);
  // La línea de la sesión, que empieza por «Sesión:», va con el texto secundario.
  for (const [i, texto] of textos.lineas.entries()) {
    const r = d.lineas[i];
    if (r === undefined) continue;
    const secundaria = texto.startsWith('Sesión');
    linea(texto, r, secundaria ? finDeRonda.secundario : finDeRonda.texto, i === 0 ? 'bold' : 'normal', 0.8);
  }
  contenedor.addChild(dibujarBoton(d.boton, textos.boton, botonPrimario.activo));
  linea(TEXTOS.pistaCopiar, d.pista, finDeRonda.secundario, 'normal', 0.85);
  return contenedor;
}
