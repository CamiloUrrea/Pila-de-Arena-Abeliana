// Único módulo que usa PixiJS: dibuja lo que describen `disponer`, `disponerMano`, `describirCeldas` y los cuadros de
// la cascada, y traduce clics, toques y teclas a llamadas al controlador puro. No decide nada del juego.
import { Application, Container, Graphics, Text } from 'pixi.js';
import type { FederatedPointerEvent, Ticker } from 'pixi.js';
import { DANO_FIEBRE } from '@pila/core';
import type { Estado, Evento, IdPoder, Resultado, TipoGrano } from '@pila/core';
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
  ESCALA_TITULO,
  botonConfirmarEn,
  botonDeshacerEn,
  botonAyudaEn,
  botonSonidoEn,
  botonContinuarEn,
  botonReanudarEn,
  botonRepetirEn,
  botonPoderEn,
  botonRepetirFinEn,
  botonRitmoEn,
  celdaCercanaEn,
  celdaEn,
  disponerAyuda,
  disponerFichasTiradas,
  disponerFinDeRonda,
  disponerIndicadores,
  disponerPantalla,
  disponerReanudar,
  fichaEn,
  tamanoLinea,
  tamanoTexto,
  trayectoPunto,
} from './disposicion.ts';
import type {
  Disposicion,
  DisposicionAyuda,
  DisposicionFinDeRonda,
  DisposicionIndicadores,
  DisposicionMano,
  DisposicionReanudar,
  Punto,
  Rect,
} from './disposicion.ts';
import { accionDeTecla, sueltaAceleracion } from './entrada.ts';
import { avanzarAutoconfirmacion, programarAutoconfirmacion, progresoAutoconfirmacion } from './autoconfirmar.ts';
import type { Autoconfirmacion } from './autoconfirmar.ts';
import { SIN_GESTO, acelera, avanzarGesto, celdaDeGesto, empezarGesto, fichaArrastrada, moverFicha, moverGesto, soltarGesto } from './gestos.ts';
import type { Gesto } from './gestos.ts';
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
import { cadenaDe, estallidoDe } from './estallido.ts';
import { describirEnemigos, describirMarcha } from './enemigos.ts';
import { partitura, senalesEntre } from './partitura.ts';
import type { Senal } from './partitura.ts';
import type { EnemigoDescrito } from './enemigos.ts';
import { calcularPrevistasConCandidata, preverDano } from './previsualizacion.ts';
import type { DanoPrevisto } from './previsualizacion.ts';
import { avanzar, crearReproductor, cuadroActual, ritmoEfectivo, saltar, terminado } from './reproductor.ts';
import type { Reproductor } from './reproductor.ts';
import { RITMO_POR_DEFECTO, formatearRitmo, siguienteRitmo, siguienteRitmoBoton } from './ritmo.ts';
import { TEMA } from './tema.ts';
import type { AspectoBoton } from './tema.ts';
import { GOLPE_INICIAL, pasarTiempo, registrarGolpes, zoomActual } from './golpeSeco.ts';
import type { EstadoGolpe } from './golpeSeco.ts';
import { bpmDeRonda, FIEBRE, fiebreLlena, notaDe, pulso, salto, sumarFiebre } from './compas.ts';
import type { Nota } from './compas.ts';
import { opcionesFin } from './opcionesFin.ts';
import type { OpcionFin } from './opcionesFin.ts';
import type { EstadoPartida, ResumenPartida } from './partida.ts';
import type { ContextoFin, Entrada, OfertaReanudar, TextosAyuda, TextosFinDeRonda, TextosReanudar } from './textos.ts';
import {
  TEXTOS,
  describirAyuda,
  describirError,
  describirFinDeRonda,
  describirGrano,
  describirReanudar,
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
   * Si se empieza con las pistas de una pantalla táctil (por ejemplo, con `(pointer: coarse)`). Después cambian con el
   * último puntero usado: un ratón vuelve a las de teclado y un dedo o un lápiz, a las táctiles.
   */
  readonly tactil?: boolean;
  /**
   * Se llama cuando el jugador pulsa continuar en un fin (otra ronda en práctica, siguiente ronda o nueva partida);
   * quien crea la escena crea la ronda y la muestra con `mostrarRonda`.
   */
  readonly alContinuar: (continuacion: Continuacion, poder?: IdPoder | null) => void;
  /** Se llama con los eventos de cada `Confirmar` aceptado y el estado del núcleo tras él. */
  readonly alConfirmar?: (eventos: readonly Evento[], estado: Estado) => void;
  /** Se llama cuando la persona contesta al panel de la partida guardada (`ofrecerReanudar`). */
  readonly alRetomar?: (eleccion: 'continuar' | 'nueva') => void;
  /** Se llama con cada Deshacer aceptado, también el de una ficha. */
  readonly alDeshacer?: () => void;
  /** Se llama una vez por ronda, con el estado final, cuando se llega al fin de ronda (tras su última cascada). */
  readonly alFinDeRonda?: (estado: Estado) => void;
  /** Se llama al pedir copiar el registro (tecla C). */
  readonly alCopiar?: () => void;
  /** Si la cascada que va a empezar va guiada (más lenta y narrada); sin esta opción, nunca. */
  readonly guiaActiva?: () => boolean;
  /** La pista en contexto de las primeras tiradas para la línea de información mientras se coloca, o `null`. */
  readonly pistaInicio?: (entrada: Entrada) => string | null;
  /** Se llama al terminar cada cascada, entera o saltada, diciendo si tuvo alguna oleada (las repeticiones, no). */
  readonly alTerminarCascada?: (conOleadas: boolean) => void;
  /** Se llama al empezar a ver otra vez la última cascada (tecla R) y al terminar o cancelar esa repetición. */
  readonly alRepetir?: () => void;
  readonly alFinRepeticion?: () => void;
  /** Se llama cuando la persona abre la ayuda (tecla o botón); la apertura automática no la avisa. */
  readonly alAbrirAyuda?: () => void;
  /** Cada señal de la partitura de la cascada en curso, en su instante (para el sonido y la vibración). */
  readonly alSenal?: (s: Senal) => void;
  /** Se llama al colocar un grano. */
  readonly alColocar?: () => void;
  /** Cada pulso del compás (modo Avalancha), con si es el primero del compás de 4 y si la fiebre está llena. */
  readonly alPulso?: (fuerte: boolean, fiebre: boolean) => void;
  /** La nota de una ficha soltada con el compás: `perfecto`, `bien` o `null` si cayó lejos del pulso. */
  readonly alNota?: (nota: Nota | null) => void;
  /** El sonido: si está silenciado y cómo alternarlo (botón del sonido). Sin esta opción no hay botón. */
  readonly sonido?: { readonly silenciado: () => boolean; readonly alternar: () => void };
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
  /** Sonidos y vibraciones de la cascada, y el instante de la cascada hasta el que ya sonaron. */
  readonly partitura: readonly Senal[];
  readonly sonadoHasta: number;
  /** Vidas que quita cada derrumbe a un bicho en esta cascada: `DANO_FIEBRE` si la tirada fue en fiebre, si no 1. */
  readonly danoPorGolpe?: number;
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
    // El contenedor ya descuenta las zonas seguras de la pantalla (muescas y barras del sistema; ver index.html).
    resizeTo: contenedor,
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
  const capaEnemigos = new Container();
  const capaMano = new Container();
  const capaPopups = new Container();
  const capaFin = new Container();
  /** El compás: la barra de fiebre sobre el tablero y las notas («¡Perfecto!») que flotan sobre las fichas soltadas. */
  const capaRitmo = new Container();
  const barraFiebre = new Graphics();
  const textoFiebre = new Text({ text: TEXTOS.fiebre, style: { fontFamily: TEMA.tipografia.familia, fontWeight: 'bold', fontSize: 14, fill: TEMA.ritmo.fiebre } });
  textoFiebre.anchor.set(1, 1);
  capaRitmo.addChild(barraFiebre, textoFiebre);
  /** La ficha que se arrastra desde la mano, por encima del tablero y de la mano. */
  const capaArrastre = new Container();
  /** El relleno del botón Confirmar durante la cuenta atrás de la confirmación automática (se actualiza en cada cuadro). */
  const barraAutoconfirmar = new Graphics();
  // El botón «?» y el panel de ayuda van por encima de todo; la narración, junto a la mano.
  const capaAyuda = new Container();
  const narracion = crearNarracion();
  const bandaSuperior = crearBandaSuperior();
  app.stage.addChild(capaTablero, capaCargadas, capaEnemigos, capaMano, barraAutoconfirmar, capaArrastre, capaPopups, capaRitmo, capaFin, bandaSuperior.contenedor, narracion.texto, capaAyuda);
  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  const mostrarPopups = crearReservaPopups(capaPopups, MAXIMO_POPUPS);

  let ui: EstadoInterfaz | undefined;
  let tablero: Disposicion | undefined;
  let mano: DisposicionMano | undefined;
  /** El lado de un toque en la disposición actual: la ficha arrastrada se dibuja esa altura por encima del dedo. */
  let toqueActual = 0;
  /** La cuenta atrás de la confirmación automática (`autoconfirmar.ts`): empieza al completar la mano. */
  let autoconfirmacion: Autoconfirmacion = null;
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
  /** La partida guardada que se ofrece retomar; mientras no sea `null`, su panel tapa todo lo demás. */
  let reanudar: OfertaReanudar | null = null;
  let fin: DisposicionFinDeRonda | undefined;
  /** Los poderes que se ofrecen en el fin de una ronda ganada de una partida (vacío en cualquier otro caso). */
  let oferta: readonly OpcionFin[] = [];
  /** Puntos que muestra el relleno del medidor, suavizados hacia `puntosMostrados`. */
  let medidor = 0;
  /** Tiempo de reloj acumulado por el ticker, para el pulso de las celdas cargadas. */
  let reloj = 0;
  let indicadores: DisposicionIndicadores | undefined;
  /** Las pistas que se muestran: de teclado y ratón, o de toques. Cambian con el último puntero usado. */
  let entrada: Entrada = opciones.tactil === true ? 'tactil' : 'teclado';
  /** El gesto de puntero en curso (`gestos.ts`): mantener para acelerar, o arrastrar la vista previa con el dedo. */
  let gesto: Gesto = SIN_GESTO;
  /** Si el último `pointerup` ya hizo algo: el `pointertap` que lo sigue se ignora. */
  let toqueConsumido = false;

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
          reanudar: reanudar !== null,
        });

  /** Si la cascada va acelerada: con Espacio mantenido o con el dedo (o el botón del ratón) pulsado sobre ella. */
  const acelerandoAhora = (): boolean => acelerando || acelera(gesto);

  /**
   * Lo que debe mostrar el medidor: los puntos, que durante una cascada suben al terminar cada oleada; en el modo
   * Avalancha, los enemigos derrotados, que suben en cuanto cae cada uno.
   */
  const objetivoMedidor = (): number => {
    if (ui === undefined) return 0;
    const cuadro = animacion === null ? null : cuadroActual(animacion.rep);
    const derrotados = ui.estado.avalancha?.derrotados;
    if (derrotados !== undefined) return derrotados + describirEnemigos(ui.estado, cuadro, new Map(), animacion?.danoPorGolpe ?? 1).filter((e) => e.caido).length;
    return puntosMostrados(ui.estado.puntos, cuadro, ui.estado.puntos);
  };

  /** Vista previa del daño, recalculada solo cuando cambian las colocaciones o la candidata. */
  let prevision: { readonly clave: string; readonly dano: ReadonlyMap<number, DanoPrevisto> } | null = null;
  const danoPrevisto = (u: EstadoInterfaz): ReadonlyMap<number, DanoPrevisto> => {
    const candidata = fase() === 'jugando' ? celdaRaton : null;
    const clave = JSON.stringify([u.estado.mano, u.seleccionado, candidata, u.estado.tiradasRestantes]);
    if (prevision?.clave !== clave) prevision = { clave, dano: preverDano(u.estado, u.seleccionado, candidata) };
    return prevision.dano;
  };

  /** Carga de la fiebre (de 0 a `FIEBRE.llena`), el último pulso que sonó y las notas que flotan. */
  let fiebre = 0;
  let ultimoPulso = -1;
  let notas: { readonly texto: Text; readonly nacio: number; readonly y: number }[] = [];
  /** Si el compás corre: en el modo Avalancha. */
  const conCompas = (): boolean => ui?.estado.avalancha !== undefined;
  const bpm = (): number => bpmDeRonda(partida?.ronda ?? 1);
  /** Una nota que flota sobre `centro` y se desvanece. */
  const soltarNota = (texto: string, centro: Punto, color: number, tamano: number): void => {
    const t = new Text({ text: texto, style: { fontFamily: TEMA.tipografia.familia, fontWeight: 'bold', fontSize: tamano, fill: color, stroke: { color: 0x000000, width: 4 } } });
    t.anchor.set(0.5);
    t.position.set(centro.x, centro.y);
    capaRitmo.addChild(t);
    notas.push({ texto: t, nacio: reloj, y: centro.y });
  };
  /** Mueve y apaga las notas y dibuja la barra de fiebre (latiendo con el pulso cuando está llena). */
  const dibujarRitmo = (fase: number): void => {
    const vida = TEMA.ritmo.notaMs;
    notas = notas.filter((n) => {
      const u = (reloj - n.nacio) / vida;
      if (u >= 1) {
        n.texto.destroy();
        return false;
      }
      n.texto.y = n.y - u * 40;
      n.texto.alpha = 1 - u * u;
      n.texto.scale.set(1 + 0.4 * (1 - u) ** 4);
      return true;
    });
    barraFiebre.clear();
    textoFiebre.visible = false;
    if (!conCompas() || tablero === undefined) return;
    const r = tablero.tablero;
    const alto = Math.max(5, tablero.celda * 0.08);
    const y = r.y - alto - Math.max(4, tablero.hueco);
    const llena = fiebreLlena(fiebre);
    const latido = llena ? 1 - fase : 0;
    barraFiebre.roundRect(r.x, y, r.ancho, alto, alto / 2).fill({ color: TEMA.ritmo.fondoBarra });
    barraFiebre.roundRect(r.x, y, (r.ancho * fiebre) / FIEBRE.llena, alto, alto / 2).fill({ color: llena ? TEMA.ritmo.fiebre : TEMA.ritmo.carga, alpha: 0.75 + 0.25 * latido });
    if (llena) {
      textoFiebre.visible = true;
      textoFiebre.position.set(r.x + r.ancho, y - 2);
      textoFiebre.scale.set(1 + 0.15 * latido);
    }
  };

  /** Congelado y zoom de los golpes a los bichos durante la cascada en curso. */
  let golpe: EstadoGolpe = GOLPE_INICIAL;
  /** Vida total de los bichos del estado a la vista, para medir el daño de la cascada. */
  const vidaTotal = (): number => ui?.estado.avalancha?.enemigos.reduce((s, e) => s + e.vida, 0) ?? 0;

  /** Dibuja los enemigos del modo Avalancha del estado a la vista, con la cascada en curso; se mueven con el tablero. */
  const dibujarEnemigosActuales = (): void => {
    vaciar(capaEnemigos);
    if (ui === undefined || tablero === undefined) return;
    const cuadro = animacion === null ? null : cuadroActual(animacion.rep);
    const marcha = animacion === null || animacion.repeticion ? null : animacion.rep.cascada.marcha;
    // Durante la marcha (no en las repeticiones), los bichos van de su celda de antes a la del estado nuevo.
    let lista = describirEnemigos(ui.estado, cuadro, animacion === null ? danoPrevisto(ui) : new Map(), animacion?.danoPorGolpe ?? 1);
    if (animacion !== null && marcha !== null && cuadro !== null) {
      if (cuadro.marcha !== null) lista = describirMarcha(ui.estado, animacion.final.estado, marcha, cuadro.marcha);
      else if (cuadro.tMs >= marcha.inicio + marcha.duracion) lista = describirEnemigos(animacion.final.estado);
    }
    // Fuera de la marcha y de las repeticiones, cada golpe nuevo congela un instante y empuja el tablero.
    if (animacion !== null && !animacion.repeticion && cuadro !== null && cuadro.marcha === null && (marcha === null || cuadro.tMs < marcha.inicio)) {
      golpe = registrarGolpes(golpe, { dano: vidaTotal() - lista.reduce((s, e) => s + e.vida, 0), caidos: lista.filter((e) => e.caido).length });
    }
    // Mientras se coloca, los bichos saltan al compás.
    const altura = animacion === null && conCompas() ? salto(pulso(reloj, bpm()).fase) : 0;
    if (lista.length > 0) capaEnemigos.addChild(dibujarEnemigos(tablero, lista, reloj, altura));
    capaEnemigos.position.copyFrom(capaTablero.position);
    capaEnemigos.scale.copyFrom(capaTablero.scale);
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
      cuadro !== null && acelerandoAhora()
        ? TEXTOS.ritmoAcelerado(formatearRitmo(ritmo), formatearRitmo(CASCADA.factorAcelerar), entrada)
        : TEXTOS.ritmo(formatearRitmo(ritmo));
    // Mientras se repite la última cascada, la banda lo dice en el sitio del texto de la partida.
    const aviso = entrada === 'tactil' ? TEXTOS.repeticionTactil : TEXTOS.repeticion;
    const banda = animacion?.repeticion === true ? aviso : sesion.banda;
    bandaSuperior.actualizar(indicadores, banda, textoRitmo, cuadro, info, medidor);
    // El temblor mueve el tablero; los puntos viajeros, que van al medidor, no.
    const paso = tablero.celda + tablero.hueco;
    const desplazamiento = temblor && cuadro !== null ? cuadro.temblor : { x: 0, y: 0 };
    // El empujón de zoom de los golpes crece desde el centro del tablero.
    const zoom = temblor && cuadro !== null ? zoomActual(golpe) : 0;
    const centroX = tablero.tablero.x + tablero.tablero.ancho / 2;
    const centroY = tablero.tablero.y + tablero.tablero.alto / 2;
    capaTablero.scale.set(1 + zoom);
    capaTablero.position.set(desplazamiento.x * paso - centroX * zoom, desplazamiento.y * paso - centroY * zoom);
    if (mano !== undefined) narracion.mostrar(cuadro?.narracion ?? null, mano.descripcion, mano.texto);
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
    const f = fase();
    const repetible = f !== undefined && repeticionDisponible(f, ultima);
    // Toda la disposición sale del estado mostrado: al pasar a una ronda con otro lado, el tablero se rehace con él.
    const pantalla = disponerPantalla(ventana, estado.config.lado, estado.mano.length, repetible);
    tablero = pantalla.tablero;
    mano = pantalla.mano;
    toqueActual = pantalla.medidas.toque;
    indicadores = pantalla.indicadores;
    fin = pantalla.fin;
    const jugando = f === 'jugando';
    // Con la mano completa mientras se juega, la tirada se confirma sola al vencer la cuenta; deshacer la cancela.
    autoconfirmacion = programarAutoconfirmacion(jugando && manoCompleta(estado), autoconfirmacion);
    vaciar(capaCargadas);
    capaMano.addChild(dibujarMazo(pantalla.mazo, describirIndicadores(estado).mazo, mano.texto));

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
            entrada,
          }),
          error: false,
          bloqueada: true,
          confirmar: false,
          deshacer: false,
          repetir: false,
        }),
      );
      dibujarCuadroActual();
      return;
    }

    capaTablero.addChild(dibujarTablero(tablero, ui, jugando ? celdaRaton : null));
    // Las celdas a un grano de caer, solo mientras se coloca: su contorno pulsa con el ticker.
    if (jugando) capaCargadas.addChild(dibujarCargadas(tablero, describirCeldas(estado.celdas, estado.config.umbral)));
    const seleccionado = ui.seleccionado === null ? undefined : estado.mano[ui.seleccionado];
    const pista = jugando ? (opciones.pistaInicio?.(entrada) ?? null) : null;
    const linea = lineaInformacion({
      mensaje,
      descripcion: pista ?? (seleccionado === undefined ? TEXTOS.manoCompleta : describirGrano(seleccionado.tipo)),
      animando: false,
      narrada: false,
      repetible,
      factorAcelerar: formatearRitmo(CASCADA.factorAcelerar),
      entrada,
    });
    capaMano.addChild(
      dibujarMano(mano, ui, {
        linea,
        error: mensaje !== null && mensajeEsError,
        bloqueada: !jugando,
        confirmar: manoCompleta(estado),
        deshacer: estado.ordenColocacion.length > 0,
        repetir: jugando && repetible,
      }),
    );
    const contexto: ContextoFin =
      partida === null
        ? { modo: 'practica', sesion: sesion.linea }
        : { modo: 'partida', partida, resumen: sesion.resumen ?? RESUMEN_VACIO, sesion: sesion.linea };
    const resultado = describirFinDeRonda(estado, contexto, entrada);
    if (resultado !== null) {
      // Con sus textos, cada línea del fin ocupa lo que necesita; los botones del dibujo son los que se pulsan.
      // Tras ganar una ronda que no es la última, la partida ofrece poderes (la de la escena puede no estar aún en
      // `rondaGanada`: la oferta no depende de la fase).
      oferta = opcionesFin(estado, partida);
      fin = disponerFinDeRonda(ventana, { conRepetir: repetible, conPista: entrada === 'teclado', lineas: resultado.lineas, poderes: oferta.length });
      capaFin.addChild(dibujarFinDeRonda(fin, resultado, entrada === 'teclado', oferta));
    }
    if (reanudar !== null) capaAyuda.addChild(dibujarPanelReanudar(disponerReanudar(ventana), describirReanudar(reanudar)));
    dibujarCuadroActual();
  };

  /** El botón «?» en la esquina y, si está abierto, el panel «Cómo se juega» con la configuración de la ronda mostrada. */
  const dibujarAyuda = (): void => {
    if (ui === undefined) return;
    const ventana = { ancho: app.screen.width, alto: app.screen.height };
    const disp = disponerIndicadores(ventana);
    capaAyuda.addChild(dibujarBoton(disp.ayuda, TEXTOS.botonAyuda, TEMA.ayuda.boton));
    if (opciones.sonido !== undefined) capaAyuda.addChild(dibujarBotonSonido(disp.sonido, opciones.sonido.silenciado()));
    if (!ayudaAbierta) return;
    const textos = describirAyuda(ui.estado.config, entrada);
    capaAyuda.addChild(dibujarPanelAyuda(disponerAyuda(ventana, textos), textos));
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
      if (ui !== undefined && paso.valor.ui.estado.ordenColocacion.length > ui.estado.ordenColocacion.length) {
        opciones.alColocar?.();
        // Con el compás, la ficha soltada cerca del pulso suma a la fiebre y lo dice sobre su celda.
        const indice = paso.valor.ui.estado.ordenColocacion.at(-1);
        const celda = indice === undefined ? null : (paso.valor.ui.estado.mano[indice]?.celda ?? null);
        if (conCompas() && celda !== null && tablero !== undefined) {
          const nota = notaDe(reloj, bpm());
          const antes = fiebreLlena(fiebre);
          fiebre = sumarFiebre(fiebre, nota);
          const centro = aPixeles(tablero, celda.x, celda.y);
          if (nota !== null) soltarNota(nota === 'perfecto' ? TEXTOS.perfecto : TEXTOS.bien, centro, nota === 'perfecto' ? TEMA.ritmo.perfecto : TEMA.ritmo.bien, nota === 'perfecto' ? 22 : 17);
          opciones.alNota?.(nota);
          if (!antes && fiebreLlena(fiebre)) soltarNota(TEXTOS.fiebreLista, { x: tablero.tablero.x + tablero.tablero.ancho / 2, y: tablero.tablero.y + tablero.tablero.alto / 2 }, TEMA.ritmo.fiebre, 30);
        }
      }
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
    golpe = GOLPE_INICIAL;
    animacion = { rep: r.valor.rep, final: terminarRepeticion(r.valor), repeticion: true, candidata: null, partitura: partitura(r.valor.rep.cascada), sonadoHasta: -1 };
    mensaje = null;
    celdaRaton = null;
    acelerando = false;
    dibujar();
  };

  /** Confirma la tirada y empieza su cascada; un error del controlador o de la cascada se muestra como mensaje. */
  const intentarConfirmar = (actual: EstadoInterfaz): void => {
    // Con la fiebre llena, esta tirada va en fiebre (doble daño a los bichos) y la barra se vacía.
    const enFiebre = conCompas() && fiebreLlena(fiebre);
    const paso = confirmar(actual, enFiebre);
    if (paso.ok && enFiebre) {
      fiebre = 0;
      if (tablero !== undefined) soltarNota(TEXTOS.fiebre, { x: tablero.tablero.x + tablero.tablero.ancho / 2, y: tablero.tablero.y + tablero.tablero.alto / 2 }, TEMA.ritmo.fiebre, 36);
    }
    if (!paso.ok) {
      ejecutar(paso);
      return;
    }
    const { estadoAntes, eventos } = paso.valor;
    opciones.alConfirmar?.(eventos, paso.valor.ui.estado);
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
    const bichos = (estadoAntes.avalancha?.enemigos ?? []).map((e) => ({ x: e.x, y: e.y, vida: e.vida }));
    golpe = GOLPE_INICIAL;
    animacion = {
      rep: crearReproductor(cascada.valor),
      final: paso.valor.ui,
      repeticion: false,
      candidata: ultimaCascada(actual, eventos),
      partitura: partitura(cascada.valor, bichos),
      sonadoHasta: -1,
      danoPorGolpe: enFiebre ? DANO_FIEBRE : 1,
    };
    mensaje = null;
    celdaRaton = null;
    if (terminado(animacion.rep)) terminarAnimacion();
    else dibujar();
  };

  /** Cierra el panel de la partida guardada y avisa de la elección; con «nueva», el controlador muestra otra ronda. */
  const contestarReanudar = (eleccion: 'continuar' | 'nueva'): void => {
    reanudar = null;
    dibujar();
    opciones.alRetomar?.(eleccion);
  };

  /** Salta al final de la cascada en curso. */
  const saltarAnimacion = (): void => {
    if (animacion === null) return;
    animacion = { ...animacion, rep: saltar(animacion.rep) };
    terminarAnimacion();
  };

  app.ticker.add((ticker: Ticker) => {
    reloj += ticker.deltaMS;
    // El compás: suena cada pulso mientras se juega o se anima (no con la ayuda ni en el fin).
    const compas = pulso(reloj, bpm());
    if (compas.indice !== ultimoPulso) {
      ultimoPulso = compas.indice;
      const f = fase();
      if (conCompas() && !ayudaAbierta && (f === 'jugando' || f === 'animando')) opciones.alPulso?.(compas.indice % 4 === 0, fiebreLlena(fiebre));
    }
    dibujarRitmo(compas.fase);
    dibujarEnemigosActuales();
    const { cargada, medidor: estiloMedidor } = TEMA.indicadores;
    capaCargadas.alpha = cargada.alfaMinima + (cargada.alfaMaxima - cargada.alfaMinima) * intensidadPulso(reloj, cargada.periodoMs);
    // Mantener Espacio, o el dedo sobre la cascada, acelera su reloj (y el del medidor, para que la siga).
    gesto = avanzarGesto(gesto, reloj);
    const ritmoReloj = ritmoEfectivo(ritmo, animacion !== null && acelerandoAhora());
    if (animacion !== null && !ayudaAbierta) {
      // El golpe seco congela la cascada unos milisegundos tras cada golpe a un bicho.
      const paso = pasarTiempo(golpe, ticker.deltaMS);
      golpe = paso.golpe;
      animacion = { ...animacion, rep: avanzar(animacion.rep, paso.avanceMs, ritmoReloj) };
      // Suena lo que tocaba entre el cuadro anterior y este.
      const ahora = cuadroActual(animacion.rep).tMs;
      for (const senal of senalesEntre(animacion.partitura, animacion.sonadoHasta, ahora)) opciones.alSenal?.(senal);
      animacion = { ...animacion, sonadoHasta: ahora };
      if (terminado(animacion.rep)) terminarAnimacion();
    }
    // El relleno del medidor se acerca a su objetivo al ritmo de la animación.
    medidor = suavizar(medidor, objetivoMedidor(), ticker.deltaMS * ritmoReloj, estiloMedidor.constanteMs);
    // La cuenta atrás solo corre mientras se juega (no con la ayuda ni el panel de la partida guardada abiertos).
    const auto = avanzarAutoconfirmacion(autoconfirmacion, ticker.deltaMS, fase() === 'jugando' && gesto.tipo === 'ninguno');
    autoconfirmacion = auto.autoconfirmacion;
    if (auto.confirmar) intentar('confirmar', intentarConfirmar);
    dibujarBarraAutoconfirmar();
    dibujarCuadroActual();
  });

  /** El relleno del botón Confirmar, de izquierda a derecha, según lo que va de la cuenta atrás. */
  const dibujarBarraAutoconfirmar = (): void => {
    barraAutoconfirmar.clear();
    const progreso = progresoAutoconfirmacion(autoconfirmacion);
    if (mano === undefined || progreso <= 0) return;
    const r = mano.confirmar;
    const { color, alfa } = TEMA.autoconfirmar;
    barraAutoconfirmar.roundRect(r.x, r.y, r.ancho * progreso, r.alto, Math.min(TEMA.mano.radioBoton * r.alto, (r.ancho * progreso) / 2)).fill({ color, alpha: alfa });
  };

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
    // Con el panel de la partida guardada, solo responden sus dos botones.
    if (f === 'reanudar') {
      const boton = botonReanudarEn(p, disponerReanudar({ ancho: app.screen.width, alto: app.screen.height }));
      if (boton === 'continuar') return ['retomar', () => contestarReanudar('continuar')];
      if (boton === 'nueva') return ['descartarGuardado', () => contestarReanudar('nueva')];
      return null;
    }
    // Con la ayuda abierta, cualquier clic o toque la cierra; el botón «?» la abre en cualquier otra fase.
    if (f === 'ayuda') return ['cerrarAyuda', cerrarAyuda];
    // El botón del ritmo responde en todas las demás fases, también durante una cascada.
    if (indicadores !== undefined && botonRitmoEn(p, indicadores)) return ['ritmo', cambiarRitmoConBoton];
    // Durante una repetición, cualquier clic o toque la cancela.
    if (f === 'repeticion') return ['cancelarRepeticion', saltarAnimacion];
    if (indicadores !== undefined && botonAyudaEn(p, indicadores)) return ['abrirAyuda', abrirAyudaPorLaPersona];
    // Mientras se anima, cualquier clic o toque salta al final.
    if (f === 'animando') return ['saltar', saltarAnimacion];
    const continuar = accionContinuar(f);
    if (continuar !== null) {
      if (fin !== undefined && oferta.length > 0) {
        const i = botonPoderEn(p, fin);
        const opcion = i === null ? undefined : oferta[i];
        return opcion === undefined ? null : [continuar, () => opciones.alContinuar(opcion.continuacion, opcion.poder)];
      }
      if (fin !== undefined && botonRepetirFinEn(p, fin)) return ['repetir', repetir];
      return fin !== undefined && botonContinuarEn(p, fin) ? aceptarComo(continuar) : null;
    }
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
    if (mano !== undefined && botonRepetirEn(p, mano)) return repeticionDisponible(f, ultima) ? ['repetir', repetir] : null;
    return null;
  };

  /** El botón del ritmo pasa al siguiente de `RITMOS_BOTON` (las teclas `+` y `-` siguen yendo de uno en uno). */
  const cambiarRitmoConBoton = (): void => {
    ritmo = siguienteRitmoBoton(ritmo);
    dibujarCuadroActual();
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

  // Al pulsar empieza un gesto (`gestos.ts`): sobre una cascada o una repetición, mantener acelera y un toque corto la
  // salta; al colocar con un dedo o un lápiz, la vista previa sigue al dedo y se coloca al soltar. Todo lo demás lo
  // atiende `pointertap`, como un clic.
  app.stage.on('pointerdown', (e: FederatedPointerEvent) => {
    toqueConsumido = false;
    // El botón del sonido responde siempre, sin empezar ningún gesto.
    if (opciones.sonido !== undefined && indicadores !== undefined && botonSonidoEn({ x: e.global.x, y: e.global.y }, indicadores)) {
      opciones.sonido.alternar();
      toqueConsumido = true;
      dibujar();
      return;
    }
    const tactil = e.pointerType !== 'mouse';
    const nueva: Entrada = tactil ? 'tactil' : 'teclado';
    if (nueva !== entrada) {
      entrada = nueva;
      dibujar();
    }
    const p = { x: e.global.x, y: e.global.y };
    const f = fase();
    if (ui === undefined || f === undefined || indicadores === undefined) return;
    const sobreBoton = botonAyudaEn(p, indicadores) || botonRitmoEn(p, indicadores);
    if ((f === 'animando' || f === 'repeticion') && !sobreBoton) {
      gesto = empezarGesto({ tipo: 'cascada' }, reloj);
      return;
    }
    // Una ficha sin colocar se puede arrastrar hasta una celda, con cualquier puntero; si no se mueve, es un toque.
    const ficha = f === 'jugando' && mano !== undefined ? fichaEn(p, mano) : null;
    if (ficha !== null && ui.estado.mano[ficha]?.celda === null) {
      gesto = empezarGesto({ tipo: 'ficha', indice: ficha, punto: p }, reloj);
      return;
    }
    const celda = tablero === undefined ? null : celdaCercanaEn(p, tablero);
    if (f === 'jugando' && tactil && ui.seleccionado !== null && celda !== null) {
      gesto = empezarGesto({ tipo: 'celda', celda }, reloj);
      celdaRaton = celda;
      dibujar();
    }
  });

  /** Al soltar, hace lo que decide el gesto; si hizo algo, el `pointertap` que viene detrás no hace nada. */
  const soltar = (): void => {
    const anterior = gesto;
    gesto = SIN_GESTO;
    const decision = soltarGesto(anterior, reloj);
    if (anterior.tipo !== 'ninguno') toqueConsumido = true;
    if (anterior.tipo === 'ficha') vaciar(capaArrastre);
    switch (decision.tipo) {
      case 'toque':
        // La ficha no se arrastró: el `pointertap` que viene detrás la elige (o deshace), como un clic.
        toqueConsumido = false;
        return;
      case 'colocarFicha': {
        const { indice, celda } = decision;
        celdaRaton = null;
        intentar('colocar', (u) => {
          const elegida = seleccionar(u, indice);
          ejecutar(elegida.ok ? colocar(elegida.valor.ui, celda.x, celda.y) : elegida);
        });
        if (animacion === null) dibujar();
        return;
      }
      case 'ninguna':
        return;
      case 'saltar':
        if (fase() === 'repeticion') intentar('cancelarRepeticion', saltarAnimacion);
        else intentar('saltar', saltarAnimacion);
        return;
      case 'colocar': {
        const { x, y } = decision.celda;
        celdaRaton = null;
        intentar('colocar', (u) => ejecutar(colocar(u, x, y)));
        if (animacion === null) dibujar();
        return;
      }
      case 'cancelar':
        celdaRaton = null;
        if (animacion === null) dibujar();
        return;
    }
  };
  app.stage.on('pointerup', soltar);
  app.stage.on('pointerupoutside', soltar);

  app.stage.on('pointertap', (e: FederatedPointerEvent) => {
    if (toqueConsumido) return;
    const accion = accionEnPunto({ x: e.global.x, y: e.global.y });
    if (accion !== null) intentar(...accion);
  });

  /** Mueve la ficha que se arrastra a `p`: la elige al empezar el arrastre, la dibuja y mueve la vista previa. */
  const moverFichaArrastrada = (p: Punto): void => {
    if (gesto.tipo !== 'ficha') return;
    const elevada = { x: p.x, y: p.y - toqueActual };
    const anterior = gesto;
    gesto = moverFicha(gesto, p, tablero === undefined ? null : celdaCercanaEn(elevada, tablero));
    if (gesto === anterior) return;
    const arrastrada = fichaArrastrada(gesto);
    if (arrastrada === null || ui === undefined) return;
    // Al empezar el arrastre se elige la ficha, para que la vista previa sea la de su grano.
    if (!anterior.arrastrando && ui.seleccionado !== arrastrada.indice) {
      const indice = arrastrada.indice;
      intentar('seleccionar', (u) => ejecutar(seleccionar(u, indice)));
    }
    vaciar(capaArrastre);
    const grano = ui.estado.mano[arrastrada.indice];
    const hueco = mano?.fichas[arrastrada.indice];
    if (grano !== undefined && hueco !== undefined) {
      capaArrastre.addChild(dibujarFicha(grano.tipo, elevada.x, elevada.y, hueco.radio * TEMA.fichas.escalaArrastre));
    }
    moverRaton(celdaDeGesto(gesto));
  };

  const moverRaton = (celda: Punto | null): void => {
    if (celda?.x === celdaRaton?.x && celda?.y === celdaRaton?.y) return;
    celdaRaton = celda;
    if (animacion === null) dibujar();
  };
  app.stage.on('pointermove', (e: FederatedPointerEvent) => {
    const p = { x: e.global.x, y: e.global.y };
    // Con una ficha pulsada: al alejarse pasa a arrastrarse, por encima del dedo para que se vea, con la vista previa
    // en la celda bajo ella.
    if (gesto.tipo === 'ficha') {
      moverFichaArrastrada(p);
      return;
    }
    // Con el dedo pulsado al colocar, la vista previa va a la celda más cercana bajo él (o desaparece fuera del tablero).
    if (gesto.tipo === 'celda') {
      const siguiente = moverGesto(gesto, tablero === undefined ? null : celdaCercanaEn(p, tablero));
      if (siguiente !== gesto) {
        gesto = siguiente;
        moverRaton(celdaDeGesto(gesto));
      }
      return;
    }
    app.canvas.style.cursor = accionable(p) ? 'pointer' : 'default';
    // Solo el ratón tiene vista previa al pasar, y solo mientras se juega: con un dedo no hay «pasar por encima».
    const conVista = e.pointerType === 'mouse' && fase() === 'jugando' && tablero !== undefined;
    moverRaton(conVista && tablero !== undefined ? celdaEn(p, tablero) : null);
  });
  app.canvas.addEventListener('pointerleave', () => {
    if (gesto.tipo !== 'celda' && gesto.tipo !== 'ficha') moverRaton(null);
  });
  // Una pulsación larga no debe abrir el menú contextual del navegador.
  app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /** Lo que hace cada significado de Intro o Espacio. */
  const aceptarComo = (significado: AccionFlujo): [AccionFlujo, (actual: EstadoInterfaz) => void] => {
    if (significado === 'saltar') return ['saltar', saltarAnimacion];
    if (significado === 'otraRonda' || significado === 'siguienteRonda' || significado === 'nuevaPartida') {
      // Con teclado, Intro elige la primera opción ofrecida (el primer poder, o revivir).
      const primera = oferta[0];
      return [significado, () => (primera === undefined ? opciones.alContinuar(significado, null) : opciones.alContinuar(primera.continuacion, primera.poder))];
    }
    if (significado === 'cerrarAyuda') return ['cerrarAyuda', cerrarAyuda];
    if (significado === 'retomar') return ['retomar', () => contestarReanudar('continuar')];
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
    gesto = SIN_GESTO;
  });

  app.renderer.on('resize', dibujar);
  return {
    mostrarRonda: (ronda) => {
      ui = ronda.ui;
      // La fiebre dura toda la partida; una partida nueva (o la práctica) empieza vacía.
      if (ronda.partida === null || ronda.partida.ronda === 1 || partida === null || ronda.partida.semilla !== partida.semilla) fiebre = 0;
      partida = ronda.partida;
      animacion = null;
      ultima = null;
      mensaje = null;
      celdaRaton = null;
      gesto = SIN_GESTO;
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
    ofrecerReanudar: (o) => {
      reanudar = o;
      acelerando = false;
      dibujar();
    },
  };
}

/** Estilo de un texto partido en líneas de `ancho` px, con letra de `tamano` px. */
function estiloPartido(ancho: number, tamano: number, color: number, peso: 'normal' | 'bold', alinear: 'left' | 'center' = 'center') {
  return {
    fontFamily: TEMA.tipografia.familia,
    fontWeight: peso,
    fontSize: tamano,
    fill: color,
    wordWrap: true,
    wordWrapWidth: Math.max(1, ancho),
    breakWords: true,
    align: alinear,
    lineHeight: tamano * TEMA.disposicion.interlineado,
  } as const;
}

/**
 * Un texto centrado en `r`, partido en líneas a su ancho, con el mayor tamaño de letra hasta `maximo` que cabe en él
 * (`tamanoTexto`). Si `r` está vacío o el texto también, no dibuja nada.
 */
function textoEn(texto: string, r: Rect | undefined, maximo: number, color: number, peso: 'normal' | 'bold' = 'normal'): Container {
  if (r === undefined || r.ancho <= 0 || r.alto <= 0 || texto === '') return new Container();
  const t = new Text({ text: texto, style: estiloPartido(r.ancho, tamanoTexto(texto, r.ancho, r.alto, maximo), color, peso) });
  t.anchor.set(0.5);
  t.position.set(r.x + r.ancho / 2, r.y + r.alto / 2);
  return t;
}

/** Línea de la narración guiada: un texto persistente que se actualiza en cada cuadro, oculto sin narración. */
function crearNarracion() {
  const { ayuda } = TEMA;
  const texto = new Text({ text: '', style: estiloPartido(1, 12, ayuda.narracion, 'bold') });
  texto.anchor.set(0.5);
  texto.visible = false;
  const mostrar = (frase: string | null, r: Rect, maximo: number): void => {
    if (frase === null || r.ancho <= 0 || r.alto <= 0) {
      texto.visible = false;
      return;
    }
    fijar(texto, 'text', frase);
    const tamano = tamanoTexto(frase, r.ancho, r.alto, maximo);
    fijar(texto.style, 'fontSize', tamano);
    fijar(texto.style, 'lineHeight', tamano * TEMA.disposicion.interlineado);
    fijar(texto.style, 'wordWrapWidth', r.ancho);
    texto.position.set(r.x + r.ancho / 2, r.y + r.alto / 2);
    texto.visible = true;
  };
  return { texto, mostrar };
}

/** El velo de los paneles sobre `v`. */
function velo(v: Rect): Graphics {
  const { color, opacidad } = TEMA.finDeRonda.velo;
  return new Graphics().rect(v.x, v.y, v.ancho, v.alto).fill({ color, alpha: opacidad });
}

/** Panel «Cómo se juega»: un velo sobre toda la ventana, el título, una fila por frase y la pista de cierre. */
function dibujarPanelAyuda(d: DisposicionAyuda, textos: TextosAyuda): Container {
  const { ayuda } = TEMA;
  const contenedor = new Container();
  if (d.velo.ancho <= 0 || d.velo.alto <= 0) return contenedor;
  contenedor.addChild(velo(d.velo));
  contenedor.addChild(textoEn(textos.titulo, d.titulo, d.texto * ESCALA_TITULO, ayuda.titulo, 'bold'));
  for (const [i, frase] of textos.lineas.entries()) contenedor.addChild(textoEn(frase, d.lineas[i], d.texto, ayuda.texto));
  contenedor.addChild(textoEn(textos.cierre, d.cierre, d.texto, ayuda.cierre));
  return contenedor;
}

/** Asigna una propiedad solo si cambia, para no regenerar la textura de un texto sin necesidad. */
function fijar<T, K extends keyof T>(objeto: T, clave: K, valor: T[K]): void {
  if (objeto[clave] !== valor) objeto[clave] = valor;
}

/** Pone en `t` el texto en una línea, con el tamaño que cabe en el ancho de `r` sin pasar de `maximo`. */
function encajar(t: Text, valor: string, r: Rect, maximo: number): void {
  fijar(t, 'text', valor);
  fijar(t.style, 'fontSize', tamanoLinea(valor, r.ancho, maximo));
}

/**
 * Los indicadores, con objetos persistentes: el texto de la partida (en hasta dos líneas), la etiqueta de cadena
 * «Oleada k · ×m · +P» (solo durante una cascada, con el multiplicador resaltado), el botón del ritmo, la barra del
 * medidor con su relleno, su texto «P / M» a la derecha y las fichas de tiradas. Dónde va cada uno lo dice
 * `disponerIndicadores`.
 */
function crearBandaSuperior() {
  const { colores, tipografia, bandaSuperior: estilo, indicadores: estiloIndicadores, ayuda } = TEMA;
  const contenedor = new Container();
  const texto = (color: number, peso: 'normal' | 'bold'): Text =>
    new Text({ text: '', style: { fontFamily: tipografia.familia, fontWeight: peso, fontSize: 12, fill: color } });
  const informacion = new Text({ text: '', style: estiloPartido(1, 12, colores.texto, tipografia.pesoInformacion, 'left') });
  const oleada = texto(estilo.etiqueta.color, 'bold');
  const multiplicador = texto(estilo.etiqueta.resaltado, 'bold');
  const puntos = texto(estilo.etiqueta.color, 'bold');
  const ritmo = texto(ayuda.boton.texto, 'normal');
  const textoMedidor = texto(estiloIndicadores.medidor.texto, 'bold');
  const fondoRitmo = new Graphics();
  const barra = new Graphics();
  const relleno = new Graphics();
  const tiradas = new Graphics();
  informacion.anchor.set(0, 0.5);
  for (const t of [oleada, multiplicador, puntos, textoMedidor]) t.anchor.set(0, 0.5);
  ritmo.anchor.set(0.5);
  contenedor.addChild(fondoRitmo, barra, relleno, tiradas, informacion, oleada, multiplicador, puntos, ritmo, textoMedidor);
  /** El rectángulo del botón del ritmo ya dibujado, para no redibujar su fondo en cada cuadro. */
  let rectRitmo: Rect | null = null;

  const actualizar = (
    d: DisposicionIndicadores,
    textoInformacion: string,
    textoRitmo: string,
    cuadro: Cuadro | null,
    info: Indicadores,
    puntosRelleno: number,
  ): void => {
    const centro = (r: Rect): number => r.y + r.alto / 2;

    // El texto de la partida, partido en líneas a su ancho.
    fijar(informacion, 'text', textoInformacion);
    const tamanoInformacion = tamanoTexto(textoInformacion, d.semilla.ancho, d.semilla.alto, d.texto);
    fijar(informacion.style, 'fontSize', tamanoInformacion);
    fijar(informacion.style, 'lineHeight', tamanoInformacion * TEMA.disposicion.interlineado);
    fijar(informacion.style, 'wordWrapWidth', Math.max(1, d.semilla.ancho));
    informacion.position.set(d.semilla.x, centro(d.semilla));

    // El botón del ritmo: el fondo, solo si cambió su sitio, y el texto centrado.
    const r = d.ritmo;
    if (rectRitmo === null || rectRitmo.x !== r.x || rectRitmo.y !== r.y || rectRitmo.ancho !== r.ancho || rectRitmo.alto !== r.alto) {
      rectRitmo = r;
      fondoRitmo.clear();
      if (r.ancho > 0 && r.alto > 0) fondoRitmo.roundRect(r.x, r.y, r.ancho, r.alto, r.alto * TEMA.mano.radioBoton).fill(ayuda.boton.fondo);
    }
    encajar(ritmo, textoRitmo, { ...r, ancho: r.ancho * 0.9 }, d.texto);
    ritmo.position.set(r.x + r.ancho / 2, centro(r));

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
    encajar(textoMedidor, info.medidor.texto, d.textoMedidor, d.texto);
    textoMedidor.position.set(d.textoMedidor.x, centro(d.textoMedidor));

    // Tiradas: llenas las que quedan; las gastadas, solo el contorno.
    tiradas.clear();
    const llenas = fichasTiradas(info.tiradas);
    const { llena, vacia, grosorVacia } = estiloIndicadores.tiradas;
    const corazones = info.tiradas.vidas === true;
    for (const [i, f] of disponerFichasTiradas(d.tiradas, llenas.length).entries()) {
      if (f.radio <= 0) continue;
      if (corazones) {
        corazon(tiradas, f.x, f.y, f.radio * 1.15);
        if (llenas[i] === true) tiradas.fill(TEMA.enemigos.vida.llena);
        else tiradas.stroke({ width: f.radio * grosorVacia, color: vacia });
        continue;
      }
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
    // La etiqueta destaca: algo mayor que el texto normal, si cabe en una línea.
    const tamano = tamanoLinea(completo, d.etiqueta.ancho, Math.max(d.texto, d.etiqueta.alto * estilo.etiqueta.tamano * 0.6));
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

/** Texto del mazo en su rectángulo: «Mazo 17 · Normal 12 · …», partido en líneas si no cabe en una. */
function dibujarMazo(r: Rect, mazo: Indicadores['mazo'], maximo: number): Container {
  return textoEn(lineasMazo(mazo).join(' · '), r, maximo, TEMA.indicadores.mazo.texto);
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
  contenedor.addChild(dibujarEstallidos(d, cuadro));
  const cadena = dibujarCadena(d, cuadro);
  if (cadena !== null) contenedor.addChild(cadena);
  return contenedor;
}

/** Botón cuadrado del sonido: una nota musical, tachada si está silenciado. */
function dibujarBotonSonido(r: Rect, silenciado: boolean): Container {
  const contenedor = dibujarBoton(r, '♪', TEMA.ayuda.boton);
  if (silenciado) {
    const m = r.ancho * 0.22;
    contenedor.addChild(
      new Graphics().moveTo(r.x + m, r.y + r.alto - m).lineTo(r.x + r.ancho - m, r.y + m).stroke({ width: Math.max(2, r.ancho * 0.08), color: TEMA.enemigos.peligro }),
    );
  }
  return contenedor;
}

/** Traza un corazón centrado en `(x, y)` de radio aproximado `r` (sin rellenar). */
function corazon(g: Graphics, x: number, y: number, r: number): void {
  g.moveTo(x, y + r * 0.85)
    .bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.75, y - r * 1.05, x, y - r * 0.4)
    .bezierCurveTo(x + r * 0.75, y - r * 1.05, x + r * 1.3, y - r * 0.1, x, y + r * 0.85)
    .closePath();
}

/**
 * Los enemigos del modo Avalancha: un cuerpo redondo del color de su tipo con dos ojos que miran hacia abajo y su
 * vida en puntos. Al recibir un golpe destellan y se agitan; los de la fila de abajo a punto de escapar laten en rojo.
 */
/** La caída de un bicho con avance `u` de 0 a 1: el cuerpo sube y se desvanece y un anillo blanco se abre. */
export function dibujarCaida(centro: Punto, radio: number, u: number, color: number): Graphics {
  const g = new Graphics();
  const sube = radio * 1.1 * (1 - (1 - u) ** 2);
  g.circle(centro.x, centro.y - sube, radio * (1 + 0.5 * u)).fill({ color, alpha: 1 - u });
  g.circle(centro.x, centro.y, radio * (1 + 1.6 * u)).stroke({ width: Math.max(2, radio * 0.35 * (1 - u)), color: TEMA.enemigos.golpe, alpha: 1 - u });
  return g;
}

export function dibujarEnemigos(d: Disposicion, enemigos: readonly EnemigoDescrito[], reloj: number, altura = 0): Container {
  const estilo = TEMA.enemigos;
  const contenedor = new Container();
  for (const e of enemigos) {
    const centro = aPixeles(d, e.x, e.y);
    const radio = (d.celda * estilo.escala) / 2;
    if (e.caido) {
      // Al caer, mientras dura el impacto de su celda: sale despedido hacia arriba, se hincha y estalla en un anillo.
      if (e.golpe > 0) contenedor.addChild(dibujarCaida(centro, radio, 1 - e.golpe, estilo.tipos[e.tipo].cuerpo));
      continue;
    }
    const g = new Graphics();
    g.alpha = e.opacidad;
    const agitar = e.golpe * radio * 0.18 * Math.sin(reloj / 18);
    // El golpe lo empuja hacia atrás (arriba, contra su avance) y lo aplasta un poco.
    // El salto al compás: sube y, al caer, se aplasta un poco (más ancho que alto el cuerpo no cambia: solo el radio).
    const cx = centro.x + agitar;
    const cy = centro.y - e.golpe * e.golpe * radio * 0.35 - altura * radio * 0.32;
    const r = radio * (1 + 0.12 * e.golpe + 0.06 * altura);
    const tipo = estilo.tipos[e.tipo];
    if (e.peligro) {
      const latido = intensidadPulso(reloj, estilo.periodoPeligroMs);
      g.circle(cx, cy, r * 1.22).stroke({ width: Math.max(2, r * 0.16), color: estilo.peligro, alpha: 0.35 + 0.65 * latido });
    }
    // Cuerpo: la avispa, más pequeña y alargada; el caparazón, cuadrado redondeado.
    if (e.tipo === 'caparazon') g.roundRect(cx - r, cy - r, 2 * r, 2 * r, r * 0.45);
    else if (e.tipo === 'avispa') g.ellipse(cx, cy, r * 0.82, r);
    else g.circle(cx, cy, r);
    g.fill(tipo.cuerpo).stroke({ width: Math.max(2, r * 0.14), color: e.escapando ? estilo.peligro : tipo.borde });
    if (e.tipo === 'avispa') {
      for (const dy of [-0.15, 0.25]) g.rect(cx - r * 0.75, cy + dy * r, r * 1.5, r * 0.14).fill({ color: tipo.borde, alpha: 0.8 });
    }
    // Ojos, mirando hacia abajo (hacia donde avanzan).
    for (const lado of [-1, 1]) {
      const ox = cx + lado * r * 0.36;
      const oy = cy - r * 0.22;
      g.circle(ox, oy, r * 0.24).fill(estilo.ojos.blanco);
      g.circle(ox, oy + r * 0.09, r * 0.12).fill(estilo.ojos.pupila);
    }
    // Vida: un punto por cada vida del tipo, llenos los que quedan.
    const n = e.vidaMaxima;
    const paso = Math.min(r * 0.42, (1.6 * r) / Math.max(1, n));
    const radioVida = Math.max(1.5, paso * 0.36);
    // Las vidas que perdería con la mano colocada laten en blanco.
    const latido = intensidadPulso(reloj, 600);
    for (let i = 0; i < n; i++) {
      const vx = cx + (i - (n - 1) / 2) * paso;
      const perderia = i < e.vida && i >= e.vida - e.danoPrevisto;
      const color = i < e.vida ? estilo.vida.llena : estilo.vida.vacia;
      g.circle(vx, cy + r * 0.45, radioVida).fill(perderia ? { color: estilo.golpe, alpha: 0.4 + 0.6 * latido } : color);
    }
    if (e.danoPrevisto > 0) {
      // Aviso del golpe previsto: una mira amarilla, roja si caería.
      const color = e.caeriaPrevisto ? estilo.peligro : TEMA.bandaSuperior.etiqueta.resaltado;
      g.circle(cx, cy, r * 1.12).stroke({ width: Math.max(2, r * 0.12), color, alpha: 0.6 + 0.4 * latido });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        g.moveTo(cx + dx * r * 0.95, cy + dy * r * 0.95).lineTo(cx + dx * r * 1.3, cy + dy * r * 1.3).stroke({ width: Math.max(2, r * 0.12), color });
      }
    }
    if (e.golpe > 0) {
      if (e.tipo === 'caparazon') g.roundRect(cx - r, cy - r, 2 * r, 2 * r, r * 0.45);
      else g.circle(cx, cy, r);
      g.fill({ color: estilo.golpe, alpha: 0.75 * e.golpe });
    }
    contenedor.addChild(g);
  }
  return contenedor;
}

/** Onda y chispas de cada derrumbe en su pulso de impacto. */
function dibujarEstallidos(d: Disposicion, cuadro: Cuadro): Graphics {
  const g = new Graphics();
  for (const impacto of cuadro.impactos) {
    const e = estallidoDe(impacto);
    const centro = aPixeles(d, e.onda.x, e.onda.y);
    if (e.onda.opacidad > 0 && e.onda.radio > 0) {
      g.circle(centro.x, centro.y, e.onda.radio * d.celda).stroke({ width: Math.max(1, e.onda.grosor * d.celda), color: e.onda.color, alpha: e.onda.opacidad });
    }
    for (const c of e.chispas) {
      if (c.opacidad <= 0) continue;
      const p = aPixeles(d, c.x, c.y);
      g.circle(p.x, p.y, Math.max(1, c.radio * d.celda)).fill({ color: e.colorChispas, alpha: c.opacidad });
    }
  }
  return g;
}

/** Texto «¡CADENA ×k!» en el centro del tablero durante las oleadas largas. */
function dibujarCadena(d: Disposicion, cuadro: Cuadro): Container | null {
  const cadena = cadenaDe(cuadro.etiqueta);
  if (cadena === null) return null;
  const estilo = TEMA.animacion.estallido.cadena;
  const texto = new Text({
    text: TEXTOS.cadena(cadena.oleada),
    style: {
      fontFamily: TEMA.tipografia.familia,
      fontWeight: 'bold',
      fontSize: Math.max(8, estilo.tamano * d.celda),
      fill: estilo.color,
      stroke: { color: estilo.contorno, width: Math.max(2, estilo.tamano * d.celda * 0.16) },
    },
  });
  texto.anchor.set(0.5);
  texto.position.set(d.tablero.x + d.tablero.ancho / 2, d.tablero.y + d.tablero.alto / 2);
  // No más ancho que el tablero.
  const tope = texto.width > 0 ? (d.tablero.ancho * 0.95) / texto.width : cadena.escala;
  texto.scale.set(Math.min(cadena.escala, tope));
  texto.alpha = cadena.opacidad;
  return texto;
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

/** Qué muestra la zona de la mano: la línea de información y qué está activo. */
type OpcionesMano = {
  readonly linea: string;
  /** La línea es un mensaje de error. */
  readonly error: boolean;
  /** Fichas y botones atenuados: hay una cascada en curso o la ronda terminó. */
  readonly bloqueada: boolean;
  readonly confirmar: boolean;
  readonly deshacer: boolean;
  /** Si se puede ver otra vez la última cascada. */
  readonly repetir: boolean;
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
      // Limitado también por el ancho, para que la palabra quepa en el botón con algo de aire.
      fontSize: tamanoLinea(texto, r.ancho * 0.88, r.alto * proporciones.textoBoton),
      fill: estilo.texto,
    },
  });
  etiqueta.anchor.set(0.5);
  etiqueta.position.set(r.x + r.ancho / 2, r.y + r.alto / 2);
  contenedor.addChild(etiqueta);
  return contenedor;
}

/** Una ficha del grano `tipo` centrada en `(x, y)` en un hueco de radio `radioHueco`: su forma, color y puntos. */
function dibujarFicha(tipo: TipoGrano, x: number, y: number, radioHueco: number): Graphics {
  const { fichas: aspecto, colores, granos } = TEMA;
  const a = aspecto.tipos[tipo];
  const ficha = new Graphics();
  const radio = radioHueco * a.escala;
  if (a.forma === 'estrella') {
    ficha.star(x, y, aspecto.estrella.puntas, radio, radio * aspecto.estrella.radioInterior).fill(a.color);
  } else {
    ficha.circle(x, y, radio).fill(a.color);
  }
  // Los puntos de la ficha usan la disposición de los granos, tomando su diámetro como el lado de una celda.
  const lado = 2 * radio;
  for (const [px, py] of PATRONES_GRANOS[a.puntos] ?? []) {
    ficha.circle(x + px * granos.desplazamiento * lado, y + py * granos.desplazamiento * lado, granos.radio * lado);
  }
  if (a.puntos > 0) ficha.fill(colores.grano);
  return ficha;
}

function dibujarMano(d: DisposicionMano, ui: EstadoInterfaz, opciones: OpcionesMano): Container {
  const { fichas: aspecto, colores, mano: proporciones, boton, botonPrimario } = TEMA;
  const contenedor = new Container();
  const controles = new Container();
  if (opciones.bloqueada) controles.alpha = proporciones.alfaBloqueada;
  contenedor.addChild(controles);

  for (const [i, f] of d.fichas.entries()) {
    const grano = ui.estado.mano[i];
    if (grano === undefined || f.radio <= 0) continue;
    const ficha = dibujarFicha(grano.tipo, f.x, f.y, f.radio);
    if (grano.celda !== null) ficha.alpha = aspecto.alfaColocada;
    controles.addChild(ficha);

    if (i === ui.seleccionado && !opciones.bloqueada) {
      const w = f.radio * aspecto.anillo.grosor;
      controles.addChild(new Graphics().circle(f.x, f.y, f.radio - w / 2).stroke({ width: w, color: aspecto.anillo.color }));
    }
  }

  controles.addChild(dibujarBoton(d.deshacer, TEXTOS.deshacer, opciones.deshacer ? boton.activo : boton.desactivado));
  controles.addChild(dibujarBoton(d.repetir, TEXTOS.botonRepetir, opciones.repetir ? boton.activo : boton.desactivado));
  controles.addChild(dibujarBoton(d.confirmar, TEXTOS.confirmar, opciones.confirmar ? botonPrimario.activo : botonPrimario.desactivado));
  contenedor.addChild(textoEn(opciones.linea, d.descripcion, d.texto, opciones.error ? colores.error : colores.texto));
  return contenedor;
}

/** Un botón de poder: el fondo primario, el nombre en negrita arriba y la descripción debajo, cada uno en su mitad. */
function dibujarBotonPoder(r: Rect, textos: { readonly nombre: string; readonly descripcion: string }, texto: number): Container {
  const { botonPrimario, mano: proporciones } = TEMA;
  const contenedor = new Container();
  if (r.ancho <= 0 || r.alto <= 0) return contenedor;
  contenedor.addChild(new Graphics().roundRect(r.x, r.y, r.ancho, r.alto, r.alto * proporciones.radioBoton * 0.6).fill(botonPrimario.activo.fondo));
  const mitad = r.alto / 2;
  const margen = texto * 0.6;
  const arriba = { x: r.x + margen, y: r.y + margen * 0.4, ancho: r.ancho - 2 * margen, alto: mitad - margen * 0.4 };
  const abajo = { x: r.x + margen, y: r.y + mitad, ancho: r.ancho - 2 * margen, alto: mitad - margen * 0.4 };
  contenedor.addChild(textoEn(textos.nombre, arriba, texto * 1.1, botonPrimario.activo.texto, 'bold'));
  contenedor.addChild(textoEn(textos.descripcion, abajo, texto, botonPrimario.activo.texto));
  return contenedor;
}

/** Panel de la partida guardada: el velo del fin, el título, sus dos líneas y los botones «Continuar» y «Nueva partida». */
function dibujarPanelReanudar(d: DisposicionReanudar, textos: TextosReanudar): Container {
  const { finDeRonda, boton, botonPrimario } = TEMA;
  const contenedor = new Container();
  if (d.velo.ancho <= 0 || d.velo.alto <= 0) return contenedor;
  contenedor.addChild(velo(d.velo));
  contenedor.addChild(textoEn(textos.titulo, d.titulo, d.texto * ESCALA_TITULO, finDeRonda.titulo.ganada, 'bold'));
  contenedor.addChild(textoEn(textos.lineas[0], d.lineas[0], d.texto, finDeRonda.texto, 'bold'));
  contenedor.addChild(textoEn(textos.lineas[1], d.lineas[1], d.texto, finDeRonda.texto));
  contenedor.addChild(dibujarBoton(d.continuar, textos.continuar, botonPrimario.activo));
  contenedor.addChild(dibujarBoton(d.nueva, textos.nueva, boton.activo));
  return contenedor;
}

/**
 * Fin de ronda o de partida: un velo bajo los indicadores con el título (en el color de ganada si es un éxito y en el
 * de perdida si no), las cuatro líneas (la primera en negrita, la última con el texto secundario si es la de la
 * sesión), el botón primario de continuar, el de repetir la última cascada (si la disposición lo trae) y, con
 * teclado, la pista de copiar.
 */
function dibujarFinDeRonda(d: DisposicionFinDeRonda, textos: TextosFinDeRonda, conPista: boolean, oferta: readonly OpcionFin[] = []): Container {
  const { finDeRonda, boton, botonPrimario } = TEMA;
  const contenedor = new Container();
  if (d.velo.ancho <= 0 || d.velo.alto <= 0) return contenedor;
  contenedor.addChild(velo(d.velo));
  const color = textos.exito ? finDeRonda.titulo.ganada : finDeRonda.titulo.perdida;
  contenedor.addChild(textoEn(textos.titulo, d.titulo, d.texto * ESCALA_TITULO, color, 'bold'));
  // La línea de la sesión, que empieza por «Sesión:», va con el texto secundario.
  for (const [i, texto] of textos.lineas.entries()) {
    const secundaria = texto.startsWith('Sesión');
    contenedor.addChild(textoEn(texto, d.lineas[i], d.texto, secundaria ? finDeRonda.secundario : finDeRonda.texto, i === 0 ? 'bold' : 'normal'));
  }
  contenedor.addChild(dibujarBoton(d.boton, textos.boton, botonPrimario.activo));
  contenedor.addChild(dibujarBoton(d.repetir, TEXTOS.botonRepetir, boton.activo));
  for (const [i, r] of d.poderes.entries()) {
    const opcion = oferta[i];
    if (opcion !== undefined) contenedor.addChild(dibujarBotonPoder(r, opcion, d.texto));
  }
  if (conPista) contenedor.addChild(textoEn(TEXTOS.pistaCopiar, d.pista, d.texto, finDeRonda.secundario));
  return contenedor;
}
