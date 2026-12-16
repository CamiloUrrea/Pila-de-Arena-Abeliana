// Textos de la interfaz, en español y en un solo sitio. La descripción de cada grano se genera de sus datos
// (`DEFINICIONES_GRANOS`), de modo que un tipo nuevo tiene texto sin tocar este módulo.
import { DEFINICIONES_GRANOS, ENEMIGOS, PODERES } from '@pila/core';
import type { Config, DefinicionGrano, DefinicionPoder, EfectoPoder, Estado, Horda, IdPoder, MotivoIlegal, TipoGrano } from '@pila/core';
import type { ErrorAlmacen } from './almacenamiento.ts';
import { valorGranoFuera } from './cascada.ts';
import type { ErrorCascada } from './cascada.ts';
import type { ErrorExportacion } from './exportacion.ts';
import type { ErrorGuardado } from './guardado.ts';
import type { ErrorParametro } from './parametros.ts';
import { configSiguiente } from './partida.ts';
import type { EstadoPartida, ResumenPartida } from './partida.ts';
import type { ResumenSesion } from './sesion.ts';
import type { ErrorControlador } from './controlador.ts';
import type { Indicadores } from './indicadores.ts';

/**
 * Cómo juega la persona, para las pistas de controles: con teclado y ratón, o tocando la pantalla (sin `Espacio`, `R`
 * ni `Intro`). La escena lo deduce del último puntero usado.
 */
export type Entrada = 'teclado' | 'tactil';

export const TEXTOS = {
  deshacer: 'Deshacer',
  confirmar: 'Confirmar',
  manoCompleta: 'Mano completa: se confirma sola (o deshaz)',
  resolviendo: 'Resolviendo…',
  /** Texto grande del centro del tablero en las oleadas largas. */
  cadena: (oleada: number): string => `¡CADENA ×${oleada}!`,
  /** Línea de información durante la cascada, con la pista de controles: «Resolviendo… · Mantén Espacio: ×4 · …». */
  resolviendoConPista: (factor: string, entrada: Entrada = 'teclado'): string =>
    entrada === 'tactil'
      ? `Resolviendo… · Mantén pulsado: ${factor} · Toca: saltar`
      : `Resolviendo… · Mantén Espacio: ${factor} · Intro o clic: saltar`,
  otraRonda: 'Otra ronda (Enter)',
  nuevaPartida: 'Nueva partida (Enter)',
  /** Los botones del fin en una pantalla táctil, sin la tecla. */
  otraRondaTactil: 'Otra ronda',
  nuevaPartidaTactil: 'Nueva partida',
  /** «Siguiente ronda (5×5)». */
  eligePoder: 'Elige un poder para el resto de la partida:',
  /** Las opciones del fin de una partida perdida que aún puede revivir. */
  revivir: { nombre: 'Revivir', descripcion: (ronda: number) => `Vuelve a jugar la ronda ${ronda} desde el principio (una vez por partida)` },
  nuevaPartidaOpcion: { nombre: 'Nueva partida', descripcion: 'Empieza otra vez desde la ronda 1' },
  /** El compás: las notas de las fichas soltadas a tiempo y la fiebre. */
  perfecto: '¡PERFECTO!',
  bien: 'BIEN',
  fiebre: '¡FIEBRE!',
  fiebreLista: '¡FIEBRE LISTA!',
  /** Pistas en contexto de las primeras tiradas, en lugar de abrir la ayuda: una por cascada vista. */
  pistasInicio: [
    (umbral: number, tactil: boolean): string =>
      `${tactil ? 'Arrastra' : 'Coloca'} fichas en el tablero: una casilla con ${umbral} granos se derrumba`,
    (): string => 'Un derrumbe en la casilla de un bicho le quita vida: rodéalos de granos',
    (): string => 'Si un bicho llega abajo pierdes un corazón; al entrar en una casilla la aplana',
  ] as const,
  /** Aviso al cobrar el premio de la racha del día. */
  premioRacha: (racha: number, premio: number, manana: number): string =>
    `${racha === 1 ? 'Primer día de racha' : `¡Racha de ${racha} días!`} +${premio} monedas · mañana +${manana}`,
  /** Lo que se suma a la línea del fin: monedas ganadas en la ronda, total y racha. */
  lineaMonedas: (ganadas: number, total: number, racha: number): string =>
    `${ganadas > 0 ? `+${ganadas} monedas · ` : ''}${total} monedas · racha ${racha} ${racha === 1 ? 'día' : 'días'}`,
  desafioDiario: { nombre: 'Desafío diario', descripcion: 'La misma partida para todos durante el día de hoy' },
  /** Línea del fin en el desafío diario, con el mejor resultado del día. */
  lineaDiario: (superadas: number, rondas: number): string =>
    superadas >= rondas ? 'Desafío diario de hoy: ¡superado!' : `Desafío diario de hoy · tu mejor: ${superadas} de ${rondas} rondas superadas`,
  siguienteRonda: (lado: number): string => `Siguiente ronda (${describirLado(lado)})`,
  /** Banda superior en una partida: «Ana · Partida 2 · Ronda 3/8 · 5×5 · mejor 4/8». */
  bandaPartida: (b: {
    readonly jugador: string | null;
    readonly partida: number;
    readonly ronda: number;
    readonly rondas: number;
    readonly lado: number;
    readonly mejorRonda: number;
    /** Si es la partida del desafío diario: «Desafío diario» en lugar de «Partida N». */
    readonly diario?: boolean;
  }): string =>
    [
      ...(b.jugador === null ? [] : [b.jugador]),
      b.diario === true ? 'Desafío diario' : `Partida ${b.partida}`,
      `Ronda ${b.ronda}/${b.rondas}`,
      describirLado(b.lado),
      ...(b.mejorRonda > 0 ? [`mejor ${b.mejorRonda}/${b.rondas}`] : []),
    ].join(' · '),
  /** Banda superior en modo práctica: «Práctica · Ronda N · X ganadas · semilla S · lado L», con el jugador delante. */
  bandaPractica: (ronda: number, ganadas: number, semilla: number, lado: number, jugador: string | null = null): string =>
    `${jugador === null ? '' : `${jugador} · `}Práctica · ${describirContadorRonda(ronda)} · ${ganadas} ${ganadas === 1 ? 'ganada' : 'ganadas'} · semilla ${semilla} · lado ${lado}`,
  pistaCopiar: 'C: copiar registro',
  /** El botón discreto de la ayuda, en la esquina superior derecha. */
  botonAyuda: '?',
  /** En la banda superior, mientras se ve otra vez la última cascada. */
  repeticion: 'Repetición · Intro, Escape o clic: salir',
  repeticionTactil: 'Repetición · Toca para salir',
  /** El botón que vuelve a ver la última cascada. */
  botonRepetir: 'Repetir',
  /** Aviso de la tecla R en la línea de información, cuando está libre. */
  pistaRepetir: 'R: ver otra vez la última cascada',
  registroCopiado: (rondas: number): string => `Registro copiado: ${rondas} ${rondas === 1 ? 'ronda' : 'rondas'}`,
  copiaFallida: (motivo: string): string => `No se pudo copiar el registro: ${motivo}`,
  /** Partes de la etiqueta de cadena «Oleada k · ×m · +P»; el multiplicador va aparte para resaltarlo. */
  oleada: (k: number): string => `Oleada ${k} · `,
  puntosDeTirada: (puntos: string): string => ` · +${puntos}`,
  ritmo: (ritmo: string): string => `ritmo ${ritmo}`,
  /** El ritmo mientras se mantiene Espacio: «ritmo ×1 · Espacio ×4». */
  ritmoAcelerado: (ritmo: string, factor: string, entrada: Entrada = 'teclado'): string =>
    entrada === 'tactil' ? `ritmo ${ritmo} · ${factor}` : `ritmo ${ritmo} · Espacio ${factor}`,
  errorInicio: 'No se puede empezar la ronda',
  configuracionInvalida: (campo: string, motivo: string): string => `Configuración inválida: ${campo}: ${motivo}.`,
} as const;

/** Definición de un grano para describirla: el tipo puede ser cualquier texto, no solo los del MVP. */
export type DefinicionDescribible = { readonly tipo: string; readonly adiciones: DefinicionGrano['adiciones'] };

const VECINAS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
const DIAGONALES = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
const DIRECCIONES: Readonly<Record<string, string>> = {
  '0,-1': 'arriba',
  '1,0': 'a la derecha',
  '0,1': 'abajo',
  '-1,0': 'a la izquierda',
};

const nombre = (tipo: string): string => tipo.charAt(0).toUpperCase() + tipo.slice(1);
const cantidad = (c: number): string => (c < 0 ? `−${-c}` : `+${c}`);

/** Une partes con comas y una «y» final: «a», «a y b», «a, b y c». */
function enumerar(partes: readonly string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} y ${partes.at(-1) ?? ''}`;
}

/**
 * Si el conjunto `grupo` está entero en `restantes` con la misma cantidad, la devuelve y lo quita de
 * `restantes`; si no, devuelve `undefined` sin tocarlo.
 */
function tomarGrupo(restantes: Map<string, number>, grupo: readonly (readonly [number, number])[]): number | undefined {
  const cantidades = grupo.map(([dx, dy]) => restantes.get(`${dx},${dy}`));
  const primera = cantidades[0];
  if (primera === undefined || cantidades.some((c) => c !== primera)) return undefined;
  for (const [dx, dy] of grupo) restantes.delete(`${dx},${dy}`);
  return primera;
}

/**
 * Describe el efecto de una definición de grano, generado de sus adiciones: la celda, las cuatro vecinas, las
 * cuatro diagonales y cada vecina suelta por su dirección. Si queda algún desplazamiento que no sabe nombrar,
 * usa un respaldo genérico con el total de granos y de celdas. Nunca lanza.
 */
export function describirDefinicion(definicion: DefinicionDescribible): string {
  // Suma las adiciones repetidas sobre el mismo desplazamiento y descarta las nulas.
  const restantes = new Map<string, number>();
  for (const { dx, dy, cantidad: c } of definicion.adiciones) {
    const clave = `${dx},${dy}`;
    restantes.set(clave, (restantes.get(clave) ?? 0) + c);
  }
  for (const [clave, c] of restantes) if (c === 0) restantes.delete(clave);
  const titulo = nombre(definicion.tipo);
  if (restantes.size === 0) return `${titulo}: sin efecto`;
  const total = [...restantes.values()].reduce((a, b) => a + b, 0);
  const celdas = restantes.size;

  const partes: string[] = [];
  const centro = restantes.get('0,0');
  if (centro !== undefined) {
    partes.push(`${cantidad(centro)} en la celda`);
    restantes.delete('0,0');
  }
  const vecinas = tomarGrupo(restantes, VECINAS);
  if (vecinas !== undefined) partes.push(`${cantidad(vecinas)} en cada vecina`);
  const diagonales = tomarGrupo(restantes, DIAGONALES);
  if (diagonales !== undefined) partes.push(`${cantidad(diagonales)} en cada diagonal`);
  for (const [clave, c] of [...restantes]) {
    const direccion = DIRECCIONES[clave];
    if (direccion === undefined) continue;
    partes.push(`${cantidad(c)} ${direccion}`);
    restantes.delete(clave);
  }

  if (restantes.size > 0) {
    const granos = Math.abs(total) === 1 ? 'grano' : 'granos';
    const donde = celdas === 1 ? 'en otra celda' : `repartidos en ${celdas} celdas`;
    return `${titulo}: ${cantidad(total)} ${granos} ${donde}`;
  }
  return `${titulo}: ${enumerar(partes)}`;
}

/** Describe el efecto de un tipo de grano a partir de `DEFINICIONES_GRANOS`, p. ej. «Pesado: +2 en la celda». */
export function describirGrano(
  tipo: TipoGrano,
  definiciones: Readonly<Record<TipoGrano, DefinicionDescribible>> = DEFINICIONES_GRANOS,
): string {
  return describirDefinicion(definiciones[tipo]);
}

/** Mensaje de cada motivo de acción ilegal del núcleo; el tipo `Record` obliga a cubrirlos todos. */
const MOTIVOS: Readonly<Record<MotivoIlegal, string>> = {
  FaseIncorrecta: 'La ronda ha terminado: ya no se pueden colocar ni deshacer granos.',
  IndiceManoInvalido: 'Ese grano no está en la mano.',
  GranoYaColocado: 'Ese grano ya está colocado: deshazlo antes de moverlo.',
  CeldaFueraDeRejilla: 'Esa casilla está fuera del tablero.',
  NadaQueDeshacer: 'No hay nada que deshacer: todavía no has colocado ningún grano.',
  ManoIncompleta: 'Coloca todos los granos antes de confirmar.',
};

/**
 * Mensaje en español para cada error del controlador, del núcleo y de la cascada. Es exhaustiva: si aparece un tipo
 * de error nuevo, el `switch` deja de compilar hasta que tenga su mensaje.
 */
export function describirError(
  error: ErrorControlador | ErrorCascada | ErrorAlmacen | ErrorExportacion | ErrorParametro | ErrorGuardado,
): string {
  switch (error.tipo) {
    case 'SinGranoSeleccionado':
      return 'No hay ningún grano seleccionado: todos los granos de la mano están colocados.';
    case 'GranoNoSeleccionable':
      return 'Ese grano no se puede elegir: no está en la mano o ya está colocado.';
    case 'NoEsLaUltimaColocacion':
      return 'Solo se puede deshacer la última colocación: usa Deshacer.';
    case 'GranoNoColocado':
      return 'Ese grano no está colocado: no hay nada que deshacer en él.';
    case 'AccionIlegal':
      return MOTIVOS[error.motivo];
    case 'ResolucionNoTermino':
      return `Error interno: la tirada no terminó en ${error.topeOleadas} oleadas.`;
    case 'CascadaInvalida':
      return `Error interno: no se pudo animar la tirada (${error.motivo}).`;
    case 'AlmacenNoDisponible':
      return 'El registro local no está disponible en este navegador: las rondas no se guardarán.';
    case 'RegistroIlegible':
      return 'El registro local guardado no se puede leer: se empieza uno nuevo.';
    case 'VersionDesconocida':
      return `El registro local guardado es de otra versión (${error.version}): se empieza uno nuevo.`;
    case 'EstructuraInvalida':
      return 'El registro local guardado no tiene el formato esperado: se empieza uno nuevo.';
    case 'SinPortapapeles':
      return 'Este navegador no permite copiar al portapapeles.';
    case 'CopiaFallida':
      return `El navegador no dejó copiar al portapapeles (${error.detalle}).`;
    case 'ParametroInvalido':
      return error.mensaje;
    case 'GuardadoNoDisponible':
      return 'No se puede guardar la partida en este navegador: si cierras el juego, no se podrá retomar.';
    case 'GuardadoInvalido':
      return `La partida guardada no se puede retomar (${error.motivo}): empieza una nueva.`;
    default: {
      const desconocido: never = error;
      return `Error desconocido: ${JSON.stringify(desconocido)}`;
    }
  }
}

/**
 * Puntos en centésimas como texto con coma decimal y sin ceros sobrantes: 523 → «5,23», 150 → «1,5», 200 → «2».
 * Aritmética entera.
 */
export function formatearPuntos(centesimas: number): string {
  const signo = centesimas < 0 ? '−' : '';
  const v = Math.abs(Math.trunc(centesimas));
  const decimales = String(v % 100).padStart(2, '0').replace(/0+$/, '');
  return `${signo}${Math.floor(v / 100)}${decimales === '' ? '' : `,${decimales}`}`;
}

/** «5×5»: el tamaño de la rejilla. */
export function describirLado(lado: number): string {
  return `${lado}×${lado}`;
}

/** «1 derrumbe», «12 derrumbes». */
export function describirDerrumbes(n: number): string {
  return `${n} ${n === 1 ? 'derrumbe' : 'derrumbes'}`;
}

/** «Ronda 3»: el número de ronda de la sesión, desde 1. */
export function describirContadorRonda(n: number): string {
  return `Ronda ${n}`;
}

/** Lo que se cuenta de una partida guardada al ofrecer retomarla. */
export type OfertaReanudar = {
  readonly ronda: number;
  readonly rondas: number;
  readonly lado: number;
  /** Puntos y meta de la ronda que se retoma, en centésimas. */
  readonly puntos: number;
  readonly meta: number;
  readonly tiradasRestantes: number;
  readonly tiradas: number;
};

/** Textos del panel que ofrece retomar una partida guardada. */
export type TextosReanudar = {
  readonly titulo: string;
  /** Dos líneas: la ronda y cómo va. */
  readonly lineas: readonly [string, string];
  readonly continuar: string;
  readonly nueva: string;
};

/** El panel de una partida guardada: «Ronda 3 de 8 · 5×5» y «12 / 42,5 puntos · quedan 3 de 5 tiradas». */
export function describirReanudar(o: OfertaReanudar): TextosReanudar {
  return {
    titulo: 'Partida guardada',
    lineas: [
      `Ronda ${o.ronda} de ${o.rondas} · ${o.lado}×${o.lado}`,
      `${formatearPuntos(o.puntos)} / ${formatearPuntos(o.meta)} puntos · quedan ${o.tiradasRestantes} de ${o.tiradas} tiradas`,
    ],
    continuar: 'Continuar',
    nueva: 'Nueva partida',
  };
}

/** Textos del fin de ronda o de partida. */
export type TextosFinDeRonda = {
  /** «RONDA GANADA», «RONDA PERDIDA», «RONDA 3 GANADA», «PARTIDA PERDIDA» o «PARTIDA GANADA». */
  readonly titulo: string;
  /** Si el título es un éxito (se pinta en el color de ganada) o no (en el de perdida). */
  readonly exito: boolean;
  /** Cuatro líneas, de arriba abajo; una vacía no se dibuja. */
  readonly lineas: readonly [string, string, string, string];
  /** «Otra ronda (Enter)», «Siguiente ronda (6×6)» o «Nueva partida (Enter)». */
  readonly boton: string;
};

/**
 * Dónde terminó la ronda: en modo práctica, o en una partida (con su estado, ya actualizado o no con el resultado de
 * la ronda, y el resumen de sus registros). `sesion` es la línea de estadísticas de la sesión.
 */
export type ContextoFin =
  | { readonly modo: 'practica'; readonly sesion: string }
  | { readonly modo: 'partida'; readonly partida: EstadoPartida; readonly resumen: ResumenPartida; readonly sesion: string };

/**
 * Textos del fin: en práctica, el resultado de la ronda y «Otra ronda»; tras ganar una ronda de una partida que no es
 * la última, su resultado, la ronda siguiente (lado y meta) y «Siguiente ronda (N×N)»; al terminar la partida, ganada
 * o perdida, su resumen y «Nueva partida». `null` si la ronda sigue en juego.
 */
export function describirFinDeRonda(estado: Estado, contexto: ContextoFin, entrada: Entrada = 'teclado'): TextosFinDeRonda | null {
  const tactil = entrada === 'tactil';
  if (estado.fase === 'colocando') return null;
  const { meta, tiradas, horda } = estado.config;
  const ganada = estado.fase === 'ganada';
  const a = estado.avalancha;
  const totalHorda = (h: Horda): number => h.llegadas.reduce((s, l) => s + l.length, 0);
  // En el modo Avalancha cuentan los enemigos y las vidas; los puntos quedan de marcador.
  const puntos =
    horda !== undefined && a !== undefined
      ? `Enemigos derrotados: ${a.derrotados} de ${totalHorda(horda)} · ${formatearPuntos(estado.puntos)} puntos`
      : `${formatearPuntos(estado.puntos)} / ${formatearPuntos(meta)}`;
  const usadas =
    horda !== undefined && a !== undefined
      ? `Vidas: ${a.vidas} de ${horda.vidas} · tiradas: ${tiradas - estado.tiradasRestantes}`
      : `Tiradas usadas: ${tiradas - estado.tiradasRestantes} de ${tiradas}`;
  if (contexto.modo === 'practica') {
    return {
      titulo: ganada ? 'RONDA GANADA' : 'RONDA PERDIDA',
      exito: ganada,
      lineas: [puntos, usadas, contexto.sesion, ''],
      boton: tactil ? TEXTOS.otraRondaTactil : TEXTOS.otraRonda,
    };
  }
  const { partida, resumen, sesion } = contexto;
  const siguiente = configSiguiente(partida);
  if (ganada && siguiente !== null) {
    return {
      titulo: `RONDA ${partida.ronda} GANADA`,
      exito: true,
      lineas: [
        puntos,
        usadas,
        `Siguiente: ronda ${partida.ronda + 1} de ${partida.rondas} · ${describirLado(siguiente.lado)} · ${
          siguiente.horda === undefined ? `meta ${formatearPuntos(siguiente.meta)}` : `${totalHorda(siguiente.horda)} enemigos`
        }`,
        TEXTOS.eligePoder,
      ],
      boton: TEXTOS.siguienteRonda(siguiente.lado),
    };
  }
  return {
    titulo: ganada ? 'PARTIDA GANADA' : 'PARTIDA PERDIDA',
    exito: ganada,
    lineas: [
      `Ronda ${partida.ronda} de ${partida.rondas}: ${puntos}`,
      `Rondas superadas: ${resumen.rondasSuperadas} de ${partida.rondas}`,
      `Puntos acumulados: ${formatearPuntos(resumen.puntosAcumulados)} · mayor avalancha: ${describirDerrumbes(resumen.avalanchaMax)}`,
      sesion,
    ],
    boton: tactil ? TEXTOS.nuevaPartidaTactil : TEXTOS.nuevaPartida,
  };
}

/**
 * Partes del texto del mazo: el total y el recuento de cada tipo, en el orden de los datos y con el nombre generado
 * del tipo («Normal 12»). Solo recuentos: nunca el orden de robo.
 */
export function lineasMazo(mazo: Indicadores['mazo']): string[] {
  const tipos = Object.entries(mazo.porTipo).map(([tipo, n]) => `${nombre(tipo)} ${n}`);
  return [`Mazo ${mazo.total}`, ...tipos];
}

/** «Mazo 17 · Normal 12 · Pesado 3 · Explosivo 2». */
export function describirMazo(mazo: Indicadores['mazo']): string {
  return lineasMazo(mazo).join(' · ');
}

/** «Tiradas 3/5»: las restantes sobre el total. */
export function describirTiradas({ total, restantes }: Indicadores['tiradas']): string {
  return `Tiradas ${restantes}/${total}`;
}

/** «Sesión: 1 partida · mejor ronda 5 de 8», o «Sesión: 3 partidas» si aún no hay ninguna ronda de partida. */
export function describirSesionPartidas(resumen: ResumenSesion, rondas: number): string {
  const partidas = `${resumen.partidas} ${resumen.partidas === 1 ? 'partida' : 'partidas'}`;
  return resumen.mejorRonda > 0 ? `Sesión: ${partidas} · mejor ronda ${resumen.mejorRonda} de ${rondas}` : `Sesión: ${partidas}`;
}

/** «Sesión: 2 de 3 ganadas · racha 1 · mejor racha 2». */
export function describirSesion(resumen: ResumenSesion): string {
  return `Sesión: ${resumen.ganadas} de ${resumen.rondas} ganadas · racha ${resumen.rachaActual} · mejor racha ${resumen.mejorRacha}`;
}

/** «×1», «×1,5», «×2»: el multiplicador de la oleada `k`, el valor de un grano que sale en ella en puntos. */
export function describirMultiplicador(k: number, multiplicadorPorOleada: number): string {
  return `×${formatearPuntos(valorGranoFuera(k, multiplicadorPorOleada))}`;
}

/** Textos del panel «Cómo se juega». */
export type TextosAyuda = {
  readonly titulo: string;
  /** Seis frases cortas, en el orden en que se juega. */
  readonly lineas: readonly string[];
  /** Cómo se cierra. */
  readonly cierre: string;
};

/**
 * Panel «Cómo se juega», generado de la configuración de la ronda: cada número (granos de la mano, umbral, valor de
 * los granos que salen en cada oleada, meta y tiradas) sale de `config` y de la fórmula del núcleo
 * (`valorGranoFuera`), nunca escrito a mano. Cada frase sigue la especificación del núcleo (ver docs/cliente.md).
 */
export function describirAyuda(config: Config, entrada: Entrada = 'teclado'): TextosAyuda {
  const tactil = entrada === 'tactil';
  const { tamanoMano, umbral, multiplicadorPorOleada: m, meta, tiradas, horda } = config;
  const repetir = tactil ? 'Toca «Repetir» para ver otra vez la última cascada, más despacio.' : 'Pulsa R para ver otra vez la última cascada, más despacio.';
  const cierre = tactil ? 'Toca para cerrar · «?»: volver a abrir' : 'Intro, Escape o clic: cerrar · H o ?: volver a abrir';
  if (horda !== undefined) {
    const { escarabajo, caparazon, avispa } = ENEMIGOS;
    return {
      titulo: 'Cómo se juega',
      lineas: [
        `Los bichos bajan por el tablero. Si uno sale por abajo, pierdes 1 de tus ${plural(horda.vidas, 'vida', 'vidas')}.`,
        `Arrastra los ${tamanoMano} granos de tu mano a las celdas; con la mano completa, la tirada se confirma sola.`,
        `Una celda con ${umbral} granos o más explota y da 1 grano a cada vecina; si una llega a ${umbral}, ¡cadena!`,
        'Cada explosión en la celda de un bicho le quita 1 de vida. Ojo: al entrar en una celda, el bicho la vacía.',
        `Escarabajo: ${escarabajo.vida} de vida. Caparazón: ${caparazon.vida}, lento. Avispa: ${avispa.vida}, baja de ${avispa.filas} en ${avispa.filas}.`,
        repetir,
      ],
      cierre,
    };
  }
  const multiplicadores = [1, 2, 3].map((k) => describirMultiplicador(k, m)).join(', ');
  return {
    titulo: 'Cómo se juega',
    lineas: [
      `Arrastra los ${tamanoMano} granos de tu mano a las celdas; con la mano completa, la tirada se confirma sola.`,
      `Una celda con ${umbral} granos o más explota: da 1 grano a cada una de sus 4 vecinas (arriba, abajo, izquierda y derecha).`,
      `Los granos que caen fuera de la rejilla suman puntos: ${formatearPuntos(valorGranoFuera(1, m))} cada uno en la primera oleada.`,
      `Si una vecina llega a ${umbral}, explota en la oleada siguiente: ¡cadena! Cada oleada vale más: ${multiplicadores}…`,
      `Ganas la ronda si al terminar una tirada llevas ${formatearPuntos(meta)} puntos o más. Tienes ${tiradas} ${tiradas === 1 ? 'tirada' : 'tiradas'}.`,
      repetir,
    ],
    cierre,
  };
}

/** Las frases de la narración de una cascada guiada, generadas de la configuración. */
export type TextosNarracion = {
  /** En la anticipación de la primera oleada. */
  readonly explotan: string;
  /** En el primer derrumbe. */
  readonly reparten: string;
  /** Cuando sale el primer grano de la rejilla, en la oleada `k`. */
  readonly puntos: (k: number) => string;
  /** Al empezar la segunda oleada. */
  readonly cadena: string;
};

/** Frases de la narración guiada: el umbral y el valor de los granos de cada oleada salen de la configuración. */
export function textosNarracion(umbral: number, multiplicadorPorOleada: number): TextosNarracion {
  return {
    explotan: `Estas celdas tienen ${umbral} granos o más: van a explotar`,
    reparten: 'Cada una da 1 grano a cada vecina',
    puntos: (k) => `Los granos que salen del tablero suman puntos: +${formatearPuntos(valorGranoFuera(k, multiplicadorPorOleada))} cada uno`,
    cadena: `Otra vez hay celdas con ${umbral} o más: segunda oleada, ¡cadena! Ahora cada grano que sale vale ${describirMultiplicador(2, multiplicadorPorOleada)}`,
  };
}

/**
 * Texto de la línea de información bajo la mano. Durante una cascada o una repetición: vacía si va narrada (la
 * narración se dibuja aparte, en el mismo sitio) o «Resolviendo…» con su pista. Fuera de ellas: el mensaje de la
 * última acción imposible, si lo hay, o la descripción de lo seleccionado; y, solo entonces (con la línea libre de
 * narración y de «Resolviendo…»), el aviso «R: ver otra vez la última cascada» si se puede repetir.
 */
export function lineaInformacion(e: {
  readonly mensaje: string | null;
  readonly descripcion: string;
  readonly animando: boolean;
  readonly narrada: boolean;
  readonly repetible: boolean;
  readonly factorAcelerar: string;
  /** Con una pantalla táctil, las pistas son de toques y no se menciona R: para eso está el botón «Repetir». */
  readonly entrada?: Entrada;
}): string {
  const entrada = e.entrada ?? 'teclado';
  if (e.animando) return e.narrada ? '' : TEXTOS.resolviendoConPista(e.factorAcelerar, entrada);
  if (e.mensaje !== null) return e.mensaje;
  return e.repetible && entrada === 'teclado' ? `${e.descripcion} · ${TEXTOS.pistaRepetir}` : e.descripcion;
}

/** Nombres de los poderes. Su descripción no se escribe a mano: `describirPoder` la genera de sus efectos. */
export const NOMBRES_PODER: Readonly<Record<IdPoder, string>> = {
  tiradaExtra: 'Tirada extra',
  manoGrande: 'Mano grande',
  olaDorada: 'Ola dorada',
  polvora: 'Pólvora',
  plomo: 'Plomo',
  corazon: 'Corazón',
};

const plural = (n: number, singular: string, varios: string): string => `${n} ${n === 1 ? singular : varios}`;

/** Un efecto de poder en palabras: «+1 tirada en cada ronda», «+3 granos explosivos en el mazo»… */
export function describirEfecto(efecto: EfectoPoder): string {
  switch (efecto.tipo) {
    case 'sumar':
      switch (efecto.campo) {
        case 'tiradas':
          return `+${plural(efecto.cantidad, 'tirada', 'tiradas')} en cada ronda`;
        case 'tamanoMano':
          return `+${plural(efecto.cantidad, 'grano', 'granos')} en cada mano`;
        case 'multiplicadorPorOleada':
          return `Cada oleada de la cadena vale +${formatearPuntos(efecto.cantidad)} más`;
      }
      break;
    case 'sumarSiembraMin':
      return `La rejilla empieza con +${plural(efecto.cantidad, 'grano', 'granos')} por celda como mínimo`;
    case 'sumarMazo':
      return `+${plural(efecto.cantidad, `grano ${efecto.grano}`, `granos ${efecto.grano}${efecto.grano.endsWith('l') ? 'es' : 's'}`)} en el mazo`;
    case 'sumarVidas':
      return `+${plural(efecto.cantidad, 'vida', 'vidas')} contra la horda`;
  }
  return '';
}

/** El nombre y la descripción de un poder, generada de sus efectos (unidos con « y »). */
export function describirPoder(id: IdPoder, catalogo: readonly DefinicionPoder[] = PODERES): { readonly nombre: string; readonly descripcion: string } {
  const efectos = catalogo.find((p) => p.id === id)?.efectos ?? [];
  return { nombre: NOMBRES_PODER[id], descripcion: efectos.map(describirEfecto).join(' y ') };
}
