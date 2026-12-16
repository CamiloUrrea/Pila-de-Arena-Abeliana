import { CURVA_PARTIDA } from './partida.ts';
// Parámetros de la URL. El parseo y la reescritura de la consulta son puros: sin DOM ni azar global. La semilla por
// defecto la genera una función inyectada (`semillaAleatoria` en el navegador), así que el resultado de
// `leerParametros` depende solo de sus argumentos.
import { RITMOS, RITMO_POR_DEFECTO } from './ritmo.ts';
import type { Curva } from './tema.ts';
import { formatearPuntos } from './textos.ts';

/** Lado por defecto: el de `CONFIG_INICIAL`. */
export const LADO_POR_DEFECTO = 3;
export const LADO_MINIMO = 1;
export const LADO_MAXIMO = 9;
export const SEMILLA_MAXIMA = 0xffffffff;

/**
 * Tiempos y efectos de la cascada con impacto (T3.6). Las duraciones son en milisegundos al ritmo 1 y para la oleada
 * 1: dentro de la oleada `k` todas se multiplican por `factorAceleracion(k)` (ver `TEMA.animacion.aceleracion`), y
 * el ritmo y la aceleración con Espacio se aplican además, sobre el reloj.
 */
export type ParametrosCascada = {
  /**
   * Pausa al empezar cada oleada en la que sus celdas pulsan antes de que caiga la primera. Más alta: se ve mejor
   * qué va a caer, pero cada oleada tarda más en arrancar. Más baja: más nervio, menos lectura.
   */
  readonly anticipacionMs: number;
  /**
   * Tiempo entre el inicio de un derrumbe y el del siguiente en la misma oleada. Más alto: cada impacto se distingue
   * solo; más bajo: los derrumbes se solapan y la oleada parece una ráfaga.
   */
  readonly intervaloCeldasMs: number;
  /**
   * Mínimo de ese intervalo cuando una oleada con muchas celdas se comprime para caber en su presupuesto. Más bajo:
   * las oleadas enormes caben, pero sus derrumbes se funden. Debe cumplir que la oleada más grande posible (todas las
   * celdas del lado máximo) quepa en el presupuesto; una prueba lo comprueba.
   */
  readonly intervaloCeldasMinimoMs: number;
  /**
   * Lo que tarda un grano en ir de la celda que cae a su vecina (o a fuera del tablero). Más alto: se sigue mejor
   * el grano, pero el contador de la vecina tarda en subir. Más bajo: más seco y rápido.
   */
  readonly vueloGranoMs: number;
  /** Duración del pulso de impacto (escala y destello) de la celda que cae. Más alto: impacto más blando. */
  readonly pulsoImpactoMs: number;
  /** Aumento máximo de tamaño en el pulso de impacto (0,18 = un 18 %). Más alto: golpe más visible, pero tapa vecinas. */
  readonly escalaImpacto: number;
  /** Aumento máximo de tamaño de las celdas marcadas durante la anticipación. Más alto: aviso más llamativo. */
  readonly escalaAnticipacion: number;
  /** Pausa tras el último grano de una oleada antes de anticipar la siguiente. Más alta: oleadas más separadas. */
  readonly pausaEntreOleadasMs: number;
  /**
   * Duración máxima de una oleada (anticipación, derrumbes, vuelo del último grano y pausa). Si las celdas no caben,
   * se comprime el intervalo entre celdas. Más bajo: oleadas grandes más rápidas, pero más apelotonadas.
   */
  readonly presupuestoOleadaMs: number;
  /**
   * Puntos que viajan al medidor (T3.8b): por cada derrumbe, los granos que salen del tablero se agrupan en un punto
   * flotante con su suma, que aparece en la celda cuando terminan de salir, espera `esperaMs` y viaja hasta el medidor
   * en `viajeMs` con la curva `curva`; la puntuación sube cuando llega. Más espera: se lee mejor dónde nace; más
   * viaje: se sigue mejor, pero la cascada acaba más tarde y hay más puntos a la vez.
   */
  readonly puntosViajeros: { readonly esperaMs: number; readonly viajeMs: number; readonly curva: Curva };
  /**
   * Período del pulso de una celda que alcanza el umbral durante la cascada. Más bajo: parpadeo más rápido y
   * nervioso; más alto: más calmado, pero se nota menos.
   */
  readonly periodoInestableMs: number;
  /** Duración de la marcha de los bichos tras la cascada (modo Avalancha). Más alta: se sigue mejor quién avanza. */
  readonly marchaMs: number;
  /** Multiplicador del reloj de la cascada mientras se mantiene Espacio. Más alto: el atajo acelera más. */
  readonly factorAcelerar: number;
  /**
   * Temblor de la pantalla durante cada oleada con bastantes derrumbes: empieza con su primer derrumbe, dura mientras
   * caen sus celdas y se amortigua después. Su amplitud crece con los derrumbes y con la oleada, hasta un tope.
   */
  readonly temblor: {
    /**
     * Derrumbes mínimos para que una oleada haga temblar la pantalla. Más bajo: tiembla a menudo y pierde valor;
     * más alto: solo en las oleadas memorables.
     */
    readonly umbralDerrumbes: number;
    /** Desplazamiento base, en lados de celda, de una oleada en el umbral. Más alto: más impacto, pero puede marear. */
    readonly amplitud: number;
    /** Lo que suma a la amplitud cada derrumbe por encima del umbral. */
    readonly amplitudPorDerrumbe: number;
    /** Fracción que suma a la amplitud cada oleada después de la primera (0,2 = un 20 % más por oleada). */
    readonly crecimientoPorOleada: number;
    /** Tope de la amplitud, también cuando se solapan temblores. Debe quedar por debajo de medio lado de celda. */
    readonly amplitudMaxima: number;
    /** Lo que dura la amortiguación tras el último derrumbe de la oleada. Más alto: más pesado. */
    readonly duracionMs: number;
    /** Oscilaciones por segundo. Más alto: vibración; más bajo: bamboleo. */
    readonly frecuenciaHz: number;
  };
};

export const CASCADA: ParametrosCascada = {
  anticipacionMs: 260,
  intervaloCeldasMs: 110,
  intervaloCeldasMinimoMs: 20,
  vueloGranoMs: 260,
  pulsoImpactoMs: 320,
  escalaImpacto: 0.3,
  escalaAnticipacion: 0.08,
  pausaEntreOleadasMs: 160,
  presupuestoOleadaMs: 2400,
  puntosViajeros: { esperaMs: 200, viajeMs: 450, curva: 'entradaSalidaCuadratica' },
  periodoInestableMs: 500,
  marchaMs: 480,
  factorAcelerar: 4,
  temblor: {
    umbralDerrumbes: 2,
    amplitud: 0.04,
    amplitudPorDerrumbe: 0.012,
    crecimientoPorOleada: 0.2,
    amplitudMaxima: 0.22,
    duracionMs: 300,
    frecuenciaHz: 24,
  },
};

/**
 * Guía de las primeras cascadas (T3.8a): mientras la persona haya visto menos de `cascadas` cascadas, van más lentas
 * y con una línea narrada que explica lo que pasa.
 */
export type ParametrosGuia = {
  /** Cascadas guiadas al empezar. Más alto: más tiempo con la explicación; más bajo: se pierde antes. */
  readonly cascadas: number;
  /**
   * Factor de ritmo de las cascadas guiadas (0,6: el 60 % de la velocidad, que dura 1/0,6 ≈ 1,67 veces más). Se
   * combina con `?ritmo=`, con Espacio y con la aceleración por oleada. Más bajo: más lento y fácil de seguir.
   */
  readonly factorRitmo: number;
  /**
   * Tiempo mínimo que se ve cada frase de la narración antes de dar paso a la siguiente, en milisegundos de la
   * cascada. Más alto: se leen mejor, pero cada frase llega más tarde respecto a lo que cuenta.
   */
  readonly narracionMinimaMs: number;
  /** Lo que se ve la última frase. Más alto: da tiempo a leerla aunque la cascada sea corta. */
  readonly narracionFinalMs: number;
};

/** Repetición de la última cascada (tecla R, T3.8b): siempre narrada y a cámara lenta. */
export type ParametrosRepeticion = {
  /**
   * Factor de ritmo de la repetición (0,5: la mitad de rápido, el doble de larga). Se combina con `?ritmo=`, con Espacio
   * y con la aceleración por oleada. Más bajo: más fácil de seguir, pero más larga.
   */
  readonly factorRitmo: number;
};

export const REPETICION: ParametrosRepeticion = { factorRitmo: 0.5 };

export const GUIA: ParametrosGuia = { cascadas: 3, factorRitmo: 0.6, narracionMinimaMs: 1400, narracionFinalMs: 2200 };

/**
 * Si la próxima cascada va guiada: `?guia=1` la fuerza siempre, `?guia=0` la quita siempre y, sin `?guia=`, va guiada
 * mientras se hayan visto menos de `GUIA.cascadas` cascadas.
 */
export function guiaActiva(guiaUrl: boolean | null, cascadasVistas: number, parametros: ParametrosGuia = GUIA): boolean {
  if (guiaUrl !== null) return guiaUrl;
  return cascadasVistas < parametros.cascadas;
}

/**
 * Si el temblor está activo: no con `?temblor=0` ni con `prefers-reduced-motion: reduce` (que el navegador pasa
 * como `reducirMovimiento`).
 */
export function temblorActivo(temblorUrl: boolean, reducirMovimiento: boolean): boolean {
  return temblorUrl && !reducirMovimiento;
}

/**
 * Qué se juega: una partida, que empieza en la ronda `ronda` (`?ronda=`, 1 por defecto), o el modo práctica de rondas
 * sueltas con el lado `lado` (`?lado=`), sin progresión.
 */
export type Modo = { readonly tipo: 'partida'; readonly ronda: number } | { readonly tipo: 'practica'; readonly lado: number };

/**
 * Parámetros de la URL. `semilla` es la de la partida (la de cada ronda se deriva de ella) o, en práctica, la de la
 * ronda; `ritmo` es el de la animación de la cascada, uno de `RITMOS`, `jugador` la etiqueta para el registro local,
 * o `null`, y `temblor` si se permite el temblor de pantalla (`?temblor=0` lo apaga).
 */
export type Parametros = {
  readonly semilla: number;
  readonly modo: Modo;
  readonly ritmo: number;
  readonly jugador: string | null;
  readonly temblor: boolean;
  /** `?guia=1` (siempre) o `?guia=0` (nunca) fuerza la guía de las primeras cascadas; `null` sin el parámetro. */
  readonly guia: boolean | null;
};

/** Longitud máxima de la etiqueta del jugador, en caracteres. */
export const JUGADOR_MAXIMO = 24;

export type ErrorParametro = {
  readonly tipo: 'ParametroInvalido';
  readonly campo: 'semilla' | 'lado' | 'ronda' | 'ritmo' | 'jugador' | 'temblor' | 'guia';
  /** Texto recibido en la URL, tal cual. */
  readonly recibido: string;
  /** Mensaje para el jugador, en español. */
  readonly mensaje: string;
};

export type ResultadoParametros =
  | { readonly ok: true; readonly valor: Parametros }
  | { readonly ok: false; readonly errores: readonly ErrorParametro[] };

/** Entero escrito solo con dígitos decimales (sin signo, espacios, decimales ni exponentes) dentro de [min, max]. */
function enteroEnRango(texto: string, min: number, max: number): number | undefined {
  if (!/^[0-9]+$/.test(texto)) return undefined;
  const valor = Number(texto);
  return Number.isSafeInteger(valor) && valor >= min && valor <= max ? valor : undefined;
}

/**
 * Ritmo escrito con dígitos y, opcionalmente, una parte decimal con punto o coma («0.5» o «0,5»), que esté en
 * `RITMOS`.
 */
function ritmoPermitido(texto: string): number | undefined {
  if (!/^[0-9]+([.,][0-9]+)?$/.test(texto)) return undefined;
  const valor = Number(texto.replace(',', '.'));
  return RITMOS.includes(valor) ? valor : undefined;
}

/**
 * Etiqueta del jugador: de 1 a 24 caracteres entre letras (también acentuadas), cifras, espacio, guion y guion bajo,
 * y no solo espacios. Se normaliza a NFC para que una letra acentuada cuente como un carácter.
 */
function jugadorPermitido(texto: string): string | undefined {
  const nfc = texto.normalize('NFC');
  const longitud = [...nfc].length;
  if (longitud < 1 || longitud > JUGADOR_MAXIMO || nfc.trim() === '') return undefined;
  return /^[\p{L}0-9 _-]+$/u.test(nfc) ? nfc : undefined;
}

/**
 * Lee `?semilla=<entero 0 a 4294967295>`, `?ronda=<entero 1 al número de rondas de la curva>` o `?lado=<entero 1 a 9>`
 * (modo práctica; no se pueden combinar), `?ritmo=<uno de RITMOS>`, `?jugador=<texto>`, `?temblor=<0 o 1>` y `?guia=<0 o 1>` de la
 * parte de búsqueda de la URL (con o sin `?`). Un parámetro ausente toma su valor por defecto (`generarSemilla()`, una
 * partida desde la ronda 1, `RITMO_POR_DEFECTO`, sin jugador y con temblor); uno presente pero inválido, incluido el
 * vacío, es un error.
 * Los parámetros desconocidos se ignoran.
 */
export function leerParametros(busqueda: string, generarSemilla: () => number): ResultadoParametros {
  const url = new URLSearchParams(busqueda);
  const errores: ErrorParametro[] = [];

  const textoLado = url.get('lado');
  let lado: number | null = null;
  if (textoLado !== null) {
    const valor = enteroEnRango(textoLado, LADO_MINIMO, LADO_MAXIMO);
    if (valor === undefined) {
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'lado',
        recibido: textoLado,
        mensaje: `El lado debe ser un número entero de ${LADO_MINIMO} a ${LADO_MAXIMO}; se recibió «${textoLado}».`,
      });
    } else {
      lado = valor;
    }
  }

  const textoRonda = url.get('ronda');
  const rondas = CURVA_PARTIDA.rondas.length;
  let ronda = 1;
  if (textoRonda !== null) {
    const valor = enteroEnRango(textoRonda, 1, rondas);
    if (valor === undefined) {
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'ronda',
        recibido: textoRonda,
        mensaje: `La ronda debe ser un número entero de 1 a ${rondas}; se recibió «${textoRonda}».`,
      });
    } else {
      ronda = valor;
    }
    if (textoLado !== null) {
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'ronda',
        recibido: textoRonda,
        mensaje: 'La ronda (partida) y el lado (modo práctica) no se pueden usar juntos: quita uno de los dos.',
      });
    }
  }

  const textoSemilla = url.get('semilla');
  let semilla: number | undefined;
  if (textoSemilla !== null) {
    semilla = enteroEnRango(textoSemilla, 0, SEMILLA_MAXIMA);
    if (semilla === undefined) {
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'semilla',
        recibido: textoSemilla,
        mensaje: `La semilla debe ser un número entero de 0 a ${SEMILLA_MAXIMA}; se recibió «${textoSemilla}».`,
      });
    }
  }

  const textoRitmo = url.get('ritmo');
  let ritmo = RITMO_POR_DEFECTO;
  if (textoRitmo !== null) {
    const valor = ritmoPermitido(textoRitmo);
    if (valor === undefined) {
      const permitidos = RITMOS.map((r) => formatearPuntos(Math.round(r * 100))).join('; ');
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'ritmo',
        recibido: textoRitmo,
        mensaje: `El ritmo debe ser uno de estos valores: ${permitidos}; se recibió «${textoRitmo}».`,
      });
    } else {
      ritmo = valor;
    }
  }

  const textoJugador = url.get('jugador');
  let jugador: string | null = null;
  if (textoJugador !== null) {
    const valor = jugadorPermitido(textoJugador);
    if (valor === undefined) {
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'jugador',
        recibido: textoJugador,
        mensaje: `El jugador debe tener de 1 a ${JUGADOR_MAXIMO} caracteres entre letras, cifras, espacio, guion y guion bajo; se recibió «${textoJugador}».`,
      });
    } else {
      jugador = valor;
    }
  }

  const textoTemblor = url.get('temblor');
  let temblor = true;
  if (textoTemblor !== null) {
    if (textoTemblor === '0' || textoTemblor === '1') {
      temblor = textoTemblor === '1';
    } else {
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'temblor',
        recibido: textoTemblor,
        mensaje: `El temblor debe ser 0 (apagado) o 1 (encendido); se recibió «${textoTemblor}».`,
      });
    }
  }

  const textoGuia = url.get('guia');
  let guia: boolean | null = null;
  if (textoGuia !== null) {
    if (textoGuia === '0' || textoGuia === '1') {
      guia = textoGuia === '1';
    } else {
      errores.push({
        tipo: 'ParametroInvalido',
        campo: 'guia',
        recibido: textoGuia,
        mensaje: `La guía debe ser 0 (nunca) o 1 (siempre); se recibió «${textoGuia}».`,
      });
    }
  }

  if (errores.length > 0) return { ok: false, errores };
  const modo: Modo = lado === null ? { tipo: 'partida', ronda } : { tipo: 'practica', lado };
  return { ok: true, valor: { semilla: semilla ?? generarSemilla(), modo, ritmo, jugador, temblor, guia } };
}

/** Semilla aleatoria de 32 bits del generador criptográfico (`crypto.getRandomValues`), para inyectarla. */
export function semillaAleatoria(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

/**
 * Cadena de consulta (con `?`) con `semilla` sustituida, o añadida al final si no había, conservando los demás
 * parámetros (`lado`, `ritmo`, `jugador` y los desconocidos) en su orden y sin duplicar `semilla`. Los valores se escapan con
 * `URLSearchParams`. Con una semilla que no es un entero de 0 a 4294967295 devuelve la consulta sin cambiarla.
 */
export function urlConSemilla(busqueda: string, semilla: number): string {
  const url = new URLSearchParams(busqueda);
  if (Number.isInteger(semilla) && semilla >= 0 && semilla <= SEMILLA_MAXIMA) url.set('semilla', String(semilla));
  const texto = url.toString();
  return texto === '' ? '' : `?${texto}`;
}
