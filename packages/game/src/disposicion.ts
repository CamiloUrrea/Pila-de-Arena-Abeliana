// Geometría pura de la pantalla: dado el tamaño de la ventana y el lado, dónde va cada pieza. Hay dos disposiciones,
// según la orientación de la ventana (también en escritorio):
//
// - Vertical (más alta que ancha): los indicadores arriba, el tablero en el centro y, debajo, la mano, su descripción,
//   los botones y el mazo.
// - Horizontal (más ancha que alta): los indicadores arriba, el tablero a la izquierda y la mano con sus botones a la
//   derecha.
//
// Casi todo se mide en «toques» (el lado mínimo de un objetivo táctil) y el texto con un tamaño mínimo: ver
// `ParametrosDisposicion` en `tema.ts`. Una ventana degenerada da tamaños 0, nunca NaN.
import { TEMA } from './tema.ts';
import type { Tema } from './tema.ts';

export type Rect = { readonly x: number; readonly y: number; readonly ancho: number; readonly alto: number };

/** Tamaño de la ventana en píxeles lógicos. */
export type Ventana = { readonly ancho: number; readonly alto: number };

export type Punto = { readonly x: number; readonly y: number };

/** Hueco circular de una ficha de la mano: centro y radio. */
export type Ficha = { readonly x: number; readonly y: number; readonly radio: number };

export type Orientacion = 'vertical' | 'horizontal';

/** Medidas comunes de una ventana, en píxeles. */
export type Medidas = {
  readonly orientacion: Orientacion;
  /** La ventana utilizable (negativo, NaN o infinito cuentan como 0). */
  readonly ancho: number;
  readonly alto: number;
  /** Lado mínimo de un objetivo táctil. */
  readonly toque: number;
  /** Tamaño de letra del texto normal y alto de una de sus líneas. */
  readonly texto: number;
  readonly linea: number;
  /** Margen exterior y hueco entre piezas. */
  readonly margen: number;
  readonly hueco: number;
};

const medida = (valor: number): number => (Number.isFinite(valor) && valor > 0 ? valor : 0);
const positivo = (valor: number): number => Math.max(0, valor);
const VACIO: Rect = { x: 0, y: 0, ancho: 0, alto: 0 };

/** Horizontal si la ventana es más ancha que alta; si no (también cuadrada), vertical. */
export function orientacionDe(ventana: Ventana): Orientacion {
  return medida(ventana.ancho) > medida(ventana.alto) ? 'horizontal' : 'vertical';
}

/**
 * Medidas de una ventana. Con una ventana de al menos `ventanaMinima` (en su orientación) el toque y el texto no bajan
 * de sus mínimos; en una más pequeña se reducen en proporción. En ventanas grandes crecen con el menor de los lados.
 */
export function medidas(ventana: Ventana, tema: Tema = TEMA): Medidas {
  const p = tema.disposicion;
  const ancho = medida(ventana.ancho);
  const alto = medida(ventana.alto);
  const orientacion = orientacionDe(ventana);
  const { corto, largo } = p.ventanaMinima;
  const [anchoMinimo, altoMinimo] = orientacion === 'vertical' ? [corto, largo] : [largo, corto];
  const escala = Math.min(1, ancho / anchoMinimo, alto / altoMinimo);
  const toque = Math.max(p.toqueMinimo * escala, Math.min(ancho, alto) * p.toquePorLado);
  const texto = Math.max(p.textoMinimo * escala, toque * p.textoPorToque);
  return { orientacion, ancho, alto, toque, texto, linea: texto * p.interlineado, margen: toque * p.margen, hueco: toque * p.hueco };
}

/**
 * Líneas que ocupa `texto` con letra de `tamano` px partido por palabras en `ancho` px, como hace el render (las
 * palabras que no caben en una línea se parten). Es una estimación conservadora: supone caracteres de
 * `anchoCaracter` veces el tamaño, algo más anchos que los de la media.
 */
export function lineasEstimadas(texto: string, tamano: number, ancho: number, tema: Tema = TEMA): number {
  const parrafos = texto.split('\n');
  const caracter = tamano * tema.disposicion.anchoCaracter;
  if (!(caracter > 0)) return parrafos.length;
  const cabe = ancho / caracter;
  const porLinea = Number.isFinite(cabe) && cabe >= 1 ? Math.floor(cabe) : 1;
  let lineas = 0;
  for (const parrafo of parrafos) {
    lineas += 1;
    let usados = 0;
    for (const palabra of parrafo.split(' ')) {
      const n = palabra.length;
      const necesita = usados === 0 ? n : usados + 1 + n;
      if (necesita <= porLinea) {
        usados = necesita;
        continue;
      }
      if (usados > 0) lineas += 1;
      const partes = Math.max(1, Math.ceil(n / porLinea));
      lineas += partes - 1;
      usados = n - (partes - 1) * porLinea;
    }
  }
  return lineas;
}

/**
 * Mayor tamaño de letra, sin pasar de `maximo`, con el que `texto` partido en líneas cabe en `ancho × alto` según
 * `lineasEstimadas`. Nunca menos de 1: un texto que no cabe ni así se sale.
 */
export function tamanoTexto(texto: string, ancho: number, alto: number, maximo: number, tema: Tema = TEMA): number {
  const { interlineado } = tema.disposicion;
  let tamano = Number.isFinite(maximo) ? Math.max(1, maximo) : 1;
  while (tamano > 1 && lineasEstimadas(texto, tamano, ancho, tema) * tamano * interlineado > alto) {
    tamano = Math.max(1, tamano * 0.94);
  }
  return tamano;
}

/** Tamaño de letra con el que `texto` cabe en una sola línea de `ancho` px, sin pasar de `maximo` ni bajar de 1. */
export function tamanoLinea(texto: string, ancho: number, maximo: number, tema: Tema = TEMA): number {
  const porAncho = ancho / (Math.max(1, texto.length) * tema.disposicion.anchoCaracter);
  const tamano = Math.min(maximo, porAncho);
  return Number.isFinite(tamano) ? Math.max(1, tamano) : 1;
}

export type DisposicionIndicadores = {
  /** Toda la franja de arriba. */
  readonly banda: Rect;
  /** El texto de la partida o de la práctica (ronda, semilla y lado), en hasta dos líneas. */
  readonly semilla: Rect;
  /** La etiqueta de cadena «Oleada k · ×m · +P», durante una cascada. */
  readonly etiqueta: Rect;
  /** Botón del ritmo de la animación: cada toque pasa al siguiente. */
  readonly ritmo: Rect;
  /** Botón «?» de la ayuda, cuadrado. */
  readonly ayuda: Rect;
  /** Botón del sonido (activar o silenciar), cuadrado, a la izquierda del ritmo. */
  readonly sonido: Rect;
  /** La barra del medidor, su texto «P / M» a la derecha (fuera de la barra) y las fichas de tiradas. */
  readonly barra: Rect;
  readonly textoMedidor: Rect;
  readonly tiradas: Rect;
  /** Tamaño de letra del texto normal. */
  readonly texto: number;
};

export type DisposicionMano = {
  /** La zona de la mano: abajo en vertical, a la derecha en horizontal. */
  readonly banda: Rect;
  /** Una ficha por grano de la mano, en orden, en una fila centrada. */
  readonly fichas: readonly Ficha[];
  /** Hasta dos líneas bajo las fichas: la descripción del grano, los mensajes y la narración guiada. */
  readonly descripcion: Rect;
  /** La fila de botones, de izquierda a derecha: Deshacer, Repetir (la última cascada) y Confirmar (el primario). */
  readonly deshacer: Rect;
  readonly repetir: Rect;
  readonly confirmar: Rect;
  /** Texto del mazo, bajo los botones. */
  readonly mazo: Rect;
  /** Tamaño de letra del texto normal. */
  readonly texto: number;
};

/** Reparto de la ventana: los indicadores, la zona del tablero, la de la mano y la que tapan los paneles. */
type Esquema = {
  readonly medidas: Medidas;
  readonly indicadores: DisposicionIndicadores;
  readonly zonaTablero: Rect;
  readonly zonaMano: Rect;
  /** Todo lo que queda bajo los indicadores: lo que tapan el fin de ronda y el panel de la partida guardada. */
  readonly debajo: Rect;
};

/** Alto de la pila de la mano: fichas, descripción (dos líneas), botones y mazo (dos líneas), con sus huecos. */
function altoPilaMano(m: Medidas, tema: Tema): number {
  return 2 * tema.disposicion.radioFicha * m.toque + 4 * m.linea + m.toque + 3 * m.hueco;
}

function esquema(ventana: Ventana, tema: Tema): Esquema {
  const m = medidas(ventana, tema);
  const p = tema.disposicion;
  const { ancho, alto, toque, linea, margen, hueco } = m;
  const util = positivo(ancho - 2 * margen);

  // Fila de arriba: el texto de la partida, en dos líneas, y el botón «?» en la esquina.
  const yArriba = margen;
  const altoArriba = Math.max(toque, 2 * linea);
  const ayuda: Rect = { x: ancho - margen - toque, y: yArriba + (altoArriba - toque) / 2, ancho: toque, alto: toque };
  const anchoRitmo = Math.min(toque * p.anchoRitmo, util * 0.4);
  let semilla: Rect;
  let etiqueta: Rect;
  let ritmo: Rect;
  let sonido: Rect;
  let yMedidor: number;
  if (m.orientacion === 'vertical') {
    // Debajo, la etiqueta de cadena y el botón del ritmo.
    semilla = { x: margen, y: yArriba, ancho: positivo(util - hueco - toque), alto: altoArriba };
    const yEnMedio = yArriba + altoArriba + hueco;
    ritmo = { x: ancho - margen - anchoRitmo, y: yEnMedio, ancho: anchoRitmo, alto: toque };
    sonido = { x: ritmo.x - hueco - toque, y: yEnMedio, ancho: toque, alto: toque };
    etiqueta = { x: margen, y: yEnMedio, ancho: positivo(util - 2 * hueco - anchoRitmo - toque), alto: toque };
    yMedidor = yEnMedio + toque + hueco;
  } else {
    // Todo en la misma fila: el texto, la etiqueta, el ritmo y el «?».
    const resto = positivo(util - 4 * hueco - 2 * toque - anchoRitmo);
    semilla = { x: margen, y: yArriba, ancho: resto * 0.45, alto: altoArriba };
    etiqueta = { x: margen + resto * 0.45 + hueco, y: yArriba, ancho: resto * 0.55, alto: altoArriba };
    ritmo = { x: ayuda.x - hueco - anchoRitmo, y: ayuda.y, ancho: anchoRitmo, alto: toque };
    sonido = { x: ritmo.x - hueco - toque, y: ayuda.y, ancho: toque, alto: toque };
    yMedidor = yArriba + altoArriba + hueco;
  }
  const altoMedidor = toque * p.altoMedidor;
  const arriba = yMedidor + altoMedidor + hueco;
  const banda: Rect = { x: 0, y: 0, ancho, alto: arriba };
  const debajo: Rect = { x: 0, y: arriba, ancho, alto: positivo(alto - arriba) };

  let zonaTablero: Rect;
  let zonaMano: Rect;
  /** Hasta dónde puede llegar la barra del medidor: en horizontal, solo sobre el tablero. */
  let anchoBarraMaximo = util;
  if (m.orientacion === 'vertical') {
    const altoMano = altoPilaMano(m, tema) + 2 * margen;
    zonaMano = { x: 0, y: alto - altoMano, ancho, alto: altoMano };
    zonaTablero = { x: margen, y: arriba, ancho: util, alto: positivo(zonaMano.y - arriba) };
  } else {
    // El tablero, con su holgura a cada lado, a la izquierda; el panel de la mano, con el resto, a la derecha.
    const altoDisponible = positivo(alto - arriba - margen);
    const lado = positivo(Math.min(altoDisponible, (ancho - p.panelMinimo * toque - 2 * margen) / (1 + 2 * p.holguraTablero)));
    const anchoIzquierda = lado * (1 + 2 * p.holguraTablero) + 2 * margen;
    zonaTablero = { x: margen + lado * p.holguraTablero, y: arriba + (altoDisponible - lado) / 2, ancho: lado, alto: lado };
    zonaMano = { x: anchoIzquierda, y: arriba, ancho: positivo(ancho - anchoIzquierda), alto: positivo(alto - arriba) };
    anchoBarraMaximo = positivo(anchoIzquierda - 2 * margen);
  }

  // Fila del medidor: la barra, su texto y las tiradas.
  const anchoTexto = Math.min(m.texto * p.anchoCaracter * 12, util * 0.3);
  const anchoTiradas = Math.min(toque * p.anchoTiradas, util * 0.3);
  const anchoBarra = positivo(Math.min(anchoBarraMaximo, util - 2 * hueco - anchoTexto - anchoTiradas));
  const altoBarra = altoMedidor * 0.6;
  const barra: Rect = { x: margen, y: yMedidor + (altoMedidor - altoBarra) / 2, ancho: anchoBarra, alto: altoBarra };
  const textoMedidor: Rect = { x: margen + anchoBarra + hueco, y: yMedidor, ancho: anchoTexto, alto: altoMedidor };
  const tiradas: Rect = { x: textoMedidor.x + anchoTexto + hueco, y: yMedidor, ancho: anchoTiradas, alto: altoMedidor };

  return {
    medidas: m,
    indicadores: { banda, semilla, etiqueta, ritmo, sonido, ayuda, barra, textoMedidor, tiradas, texto: m.texto },
    zonaTablero,
    zonaMano,
    debajo,
  };
}

export type Disposicion = {
  /** Donde cabe el tablero: entre los indicadores y la mano (vertical) o a la izquierda de la mano (horizontal). */
  readonly zona: Rect;
  /** Rectángulo que ocupan todas las celdas: el mayor cuadrado que cabe en la zona, centrado en ella. */
  readonly tablero: Rect;
  /** Lado de cada celda (todas son cuadradas e iguales). */
  readonly celda: number;
  readonly hueco: number;
  /** Rectángulo de cada celda, indexado `celdas[y][x]` como la rejilla del núcleo. */
  readonly celdas: readonly (readonly Rect[])[];
};

/**
 * Calcula la disposición del tablero para una ventana de `ancho × alto` píxeles lógicos y una rejilla de `lado × lado`.
 * Una ventana degenerada da celdas de tamaño 0, nunca NaN.
 *
 * @throws RangeError si `lado` no es un entero mayor o igual que 1.
 */
export function disponer(ancho: number, alto: number, lado: number, tema: Tema = TEMA): Disposicion {
  if (!Number.isInteger(lado) || lado < 1) throw new RangeError(`lado debe ser un entero ≥ 1: ${lado}`);
  const { huecoCelda } = tema.proporciones;
  const zona = esquema({ ancho, alto }, tema).zonaTablero;
  const disponible = Math.min(zona.ancho, zona.alto);
  // lado · celda + (lado − 1) · hueco = disponible, con hueco = huecoCelda · celda.
  const celda = positivo(disponible) / (lado + (lado - 1) * huecoCelda);
  const hueco = celda * huecoCelda;
  const tamano = lado * celda + (lado - 1) * hueco;
  const tablero: Rect = {
    x: zona.x + (zona.ancho - tamano) / 2,
    y: zona.y + (zona.alto - tamano) / 2,
    ancho: tamano,
    alto: tamano,
  };
  const celdas = Array.from({ length: lado }, (_, y) =>
    Array.from({ length: lado }, (_, x) => ({
      x: tablero.x + x * (celda + hueco),
      y: tablero.y + y * (celda + hueco),
      ancho: celda,
      alto: celda,
    })),
  );
  return { zona, tablero, celda, hueco, celdas };
}

/**
 * Dispone la zona de la mano para `numeroDeGranos` fichas, de arriba abajo: la fila de fichas (con un radio de hasta
 * `radioFicha` toques, menor si no caben), la descripción en dos líneas, la fila de botones Deshacer, Repetir y
 * Confirmar, de un toque de alto, y el mazo en dos líneas. En horizontal la pila se centra en el panel.
 */
export function disponerMano(ventana: Ventana, numeroDeGranos: number, tema: Tema = TEMA): DisposicionMano {
  const { medidas: m, zonaMano: banda } = esquema(ventana, tema);
  const p = tema.disposicion;
  const { toque, linea, margen, hueco } = m;
  const n = Number.isInteger(numeroDeGranos) && numeroDeGranos > 0 ? numeroDeGranos : 0;
  const x = banda.x + margen;
  const ancho = positivo(banda.ancho - 2 * margen);
  const altoFichas = 2 * p.radioFicha * toque;
  let y = banda.y + Math.max(margen, (banda.alto - altoPilaMano(m, tema)) / 2);

  // n · 2r + (n − 1) · hueco · 2r = ancho, y r ≤ radioFicha toques.
  const radio = n === 0 ? 0 : positivo(Math.min(p.radioFicha * toque, ancho / (2 * n + 2 * (n - 1) * tema.mano.hueco)));
  const paso = 2 * radio * (1 + tema.mano.hueco);
  const centro = x + ancho / 2;
  const yFichas = y + altoFichas / 2;
  const fichas = Array.from({ length: n }, (_, i) => ({ x: centro + (i - (n - 1) / 2) * paso, y: yFichas, radio }));
  y += altoFichas + hueco;

  const descripcion: Rect = { x, y, ancho, alto: 2 * linea };
  y += descripcion.alto + hueco;

  const anchoBoton = positivo(Math.min(p.anchoBotonMaximo * toque, (ancho - 2 * hueco) / 3));
  const xBotones = x + (ancho - 3 * anchoBoton - 2 * hueco) / 2;
  const boton = (i: number): Rect => ({ x: xBotones + i * (anchoBoton + hueco), y, ancho: anchoBoton, alto: toque });
  const deshacer = boton(0);
  const repetir = boton(1);
  const confirmar = boton(2);
  y += toque + hueco;

  const mazo: Rect = { x, y, ancho, alto: 2 * linea };
  return { banda, fichas, descripcion, deshacer, repetir, confirmar, mazo, texto: m.texto };
}

/** Texto del mazo, bajo los botones de la mano. */
export function disponerMazo(ventana: Ventana, tema: Tema = TEMA): Rect {
  return disponerMano(ventana, 0, tema).mazo;
}

/**
 * Dispone los indicadores. En vertical, en tres filas: el texto de la partida y el «?»; la etiqueta de cadena y el
 * botón del ritmo; y la barra del medidor, su texto y las tiradas. En horizontal, en dos: arriba todo menos el medidor,
 * y debajo el medidor, con la barra solo sobre el tablero.
 */
export function disponerIndicadores(ventana: Ventana, tema: Tema = TEMA): DisposicionIndicadores {
  return esquema(ventana, tema).indicadores;
}

/** Fichas de tiradas dentro de `area`: `n` círculos iguales en fila, centrados, sin solaparse. */
export function disponerFichasTiradas(area: Rect, n: number): Ficha[] {
  const total = Number.isInteger(n) && n > 0 ? n : 0;
  if (total === 0) return [];
  const hueco = 0.5;
  // total · 2r + (total − 1) · hueco · 2r = ancho, y 2r ≤ alto · 0,8.
  const radio = Math.max(0, Math.min((area.alto * 0.8) / 2, area.ancho / (2 * total + 2 * (total - 1) * hueco)));
  const paso = 2 * radio * (1 + hueco);
  const centro = area.x + area.ancho / 2;
  const y = area.y + area.alto / 2;
  return Array.from({ length: total }, (_, i) => ({ x: centro + (i - (total - 1) / 2) * paso, y, radio }));
}

/** Una pieza de una columna: su alto y su ancho. */
type Pieza = { readonly alto: number; readonly ancho: number };

/**
 * Apila `piezas` centradas en `zona`, con `hueco` entre ellas y al menos `margen` arriba y abajo. Si no caben, reduce
 * todos los altos (y los huecos) en la misma proporción, `escala`, para que quien dibuja reduzca también el texto.
 */
function apilar(zona: Rect, piezas: readonly Pieza[], hueco: number, margen: number): { rects: Rect[]; escala: number } {
  const total = piezas.reduce((suma, p) => suma + p.alto, 0) + hueco * Math.max(0, piezas.length - 1);
  const disponible = positivo(zona.alto - 2 * margen);
  const escala = total > disponible ? disponible / total : 1;
  let y = zona.y + (zona.alto - total * escala) / 2;
  const rects = piezas.map((p) => {
    const r = { x: zona.x + (zona.ancho - p.ancho) / 2, y, ancho: p.ancho, alto: p.alto * escala };
    y += r.alto + hueco * escala;
    return r;
  });
  return { rects, escala };
}

/** Ancho de las columnas de los paneles: el de la ventana menos los márgenes, sin pasar de unas 50 letras. */
function anchoColumna(zona: Rect, m: Medidas): number {
  return positivo(Math.min(zona.ancho - 2 * m.margen, 30 * m.texto));
}

/** Ancho de los botones de los paneles. */
const anchoBotonPanel = (columna: number, m: Medidas): number => Math.min(columna, 6 * m.toque);

export type DisposicionFinDeRonda = {
  /** Cubre todo lo que hay bajo los indicadores: el tablero y la mano. */
  readonly velo: Rect;
  readonly titulo: Rect;
  /** Una fila por dato del resultado (hasta dos líneas): los puntos, las tiradas usadas y la sesión. */
  readonly lineas: readonly Rect[];
  /** El botón primario de continuar. */
  readonly boton: Rect;
  /** El botón de ver otra vez la última cascada; de tamaño 0 si no se puede. */
  readonly repetir: Rect;
  /** La pista de copiar el registro, abajo (solo con teclado). */
  readonly pista: Rect;
  /**
   * Con poderes que elegir (al ganar una ronda de una partida), un botón alto por poder, de arriba abajo, en vez del
   * de continuar y el de repetir (que quedan de tamaño 0). Si no, vacío.
   */
  readonly poderes: readonly Rect[];
  /** Tamaño de letra de las líneas; el título es 1,6 veces mayor. */
  readonly texto: number;
};

/** Alto de un botón de poder, en toques: caben su nombre y su descripción, una línea cada uno. */
export const ALTO_BOTON_PODER = 1.7;

/** El título de los paneles, en veces el texto normal. */
export const ESCALA_TITULO = 1.6;

/** Las líneas que se reservan a cada dato de un panel: una si la columna es ancha y dos si es estrecha. */
const lineasPorDato = (columna: number, m: Medidas, tema: Tema): number =>
  columna >= 40 * m.texto * tema.disposicion.anchoCaracter ? 1 : 2;

/**
 * Las piezas de dos botones de un panel: en horizontal, una fila con los dos (a la izquierda el secundario, a la
 * derecha el primario, como en la mano); en vertical, uno debajo del otro (el primario arriba).
 */
function piezasDosBotones(columna: number, m: Medidas): Pieza[] {
  if (m.orientacion === 'horizontal') {
    const ancho = Math.min((columna - m.hueco) / 2, 6 * m.toque);
    return [{ alto: m.toque, ancho: positivo(2 * ancho + m.hueco) }];
  }
  const ancho = anchoBotonPanel(columna, m);
  return [
    { alto: m.toque, ancho },
    { alto: m.toque, ancho },
  ];
}

/** Los dos botones de `piezasDosBotones` ya apilados: `[primario, secundario]`. */
function dosBotones(rects: readonly Rect[], m: Medidas): [Rect, Rect] {
  const [a = VACIO, b] = rects;
  if (b !== undefined) return [a, b];
  const ancho = positivo((a.ancho - m.hueco) / 2);
  return [
    { x: a.x + a.ancho - ancho, y: a.y, ancho, alto: a.alto },
    { x: a.x, y: a.y, ancho, alto: a.alto },
  ];
}

/** Qué lleva el fin de ronda, además del título, las líneas y el botón de continuar. */
export type OpcionesFin = {
  /** El botón de ver otra vez la última cascada. */
  readonly conRepetir?: boolean;
  /** La pista de copiar el registro (solo tiene sentido con teclado). Por defecto, sí. */
  readonly conPista?: boolean;
  /** Los textos de las cuatro líneas, para darle a cada una las líneas que ocupa. */
  readonly lineas?: readonly string[];
  /** Cuántos poderes se ofrecen; con alguno, sus botones sustituyen a los de continuar y repetir. */
  readonly poderes?: number;
};

/**
 * Dispone el fin de ronda o de partida: un velo bajo los indicadores y, dentro, una columna centrada con el título,
 * las cuatro líneas del resultado, el botón de continuar, el de repetir la última cascada (con `conRepetir`; en
 * horizontal, a su izquierda) y la pista de copiar (con `conPista`; si no, de tamaño 0). Con los textos de las
 * `lineas`, cada una tiene las líneas que ocupa a su ancho (y una vacía, ninguna); sin ellos, una o dos según el ancho.
 * Los botones miden un toque de alto; si la columna no cabe, todo se reduce en proporción.
 */
export function disponerFinDeRonda(ventana: Ventana, opciones: OpcionesFin = {}, tema: Tema = TEMA): DisposicionFinDeRonda {
  const { conPista = true, lineas, poderes = 0 } = opciones;
  const conRepetir = poderes === 0 && (opciones.conRepetir ?? false);
  const { medidas: m, debajo: velo } = esquema(ventana, tema);
  const columna = anchoColumna(velo, m);
  const porDefecto = lineasPorDato(columna, m, tema);
  const dato = (i: number): Pieza => {
    const texto = lineas?.[i];
    const n = texto === undefined ? porDefecto : texto === '' ? 0 : lineasEstimadas(texto, m.texto, columna, tema);
    return { alto: n * m.linea, ancho: columna };
  };
  const botones =
    poderes > 0
      ? Array.from({ length: poderes }, () => ({ alto: ALTO_BOTON_PODER * m.toque, ancho: columna }))
      : conRepetir
        ? piezasDosBotones(columna, m)
        : [{ alto: m.toque, ancho: anchoBotonPanel(columna, m) }];
  const { rects, escala } = apilar(
    velo,
    [
      { alto: ESCALA_TITULO * m.linea, ancho: columna },
      dato(0),
      dato(1),
      dato(2),
      dato(3),
      ...botones,
      ...(conPista ? [{ alto: m.linea, ancho: columna }] : []),
    ],
    m.hueco,
    m.hueco,
  );
  const [titulo = VACIO, l1 = VACIO, l2 = VACIO, l3 = VACIO, l4 = VACIO] = rects;
  const filaBotones = rects.slice(5, 5 + botones.length);
  const primero = filaBotones[0] ?? VACIO;
  const cero = (r: Rect): Rect => ({ ...r, ancho: 0, alto: 0 });
  const [continuar, repetir] =
    poderes > 0 ? [cero(primero), cero(primero)] : conRepetir ? dosBotones(filaBotones, m) : [primero, cero(primero)];
  const ultimo = rects.at(-1) ?? VACIO;
  const pista = conPista ? ultimo : { ...ultimo, y: ultimo.y + ultimo.alto, alto: 0 };
  const botonesPoder = poderes > 0 ? filaBotones : [];
  return { velo, titulo, lineas: [l1, l2, l3, l4], boton: continuar, repetir, pista, poderes: botonesPoder, texto: m.texto * escala };
}

/** Panel de la partida guardada: el velo del fin, el título, dos líneas y los botones «Continuar» y «Nueva partida». */
export type DisposicionReanudar = {
  readonly velo: Rect;
  readonly titulo: Rect;
  readonly lineas: readonly [Rect, Rect];
  /** Botón primario: seguir con la partida guardada. */
  readonly continuar: Rect;
  /** Empezar una partida nueva (borra la guardada). */
  readonly nueva: Rect;
  /** Tamaño de letra de las líneas; el título es `ESCALA_TITULO` veces mayor. */
  readonly texto: number;
};

/**
 * Dispone el panel de la partida guardada como el fin de ronda: título, dos líneas y los dos botones (apilados en
 * vertical; en una fila en horizontal, con «Continuar» a la derecha).
 */
export function disponerReanudar(ventana: Ventana, tema: Tema = TEMA): DisposicionReanudar {
  const { medidas: m, debajo: velo } = esquema(ventana, tema);
  const columna = anchoColumna(velo, m);
  const linea: Pieza = { alto: lineasPorDato(columna, m, tema) * m.linea, ancho: columna };
  const botones = piezasDosBotones(columna, m);
  const { rects, escala } = apilar(velo, [{ alto: ESCALA_TITULO * m.linea, ancho: columna }, linea, linea, ...botones], m.hueco, m.hueco);
  const [titulo = VACIO, primera = VACIO, segunda = VACIO] = rects;
  const [continuar, nueva] = dosBotones(rects.slice(3), m);
  return { velo, titulo, lineas: [primera, segunda], continuar, nueva, texto: m.texto * escala };
}

/** Qué botón del panel de la partida guardada cae bajo `punto`, o `null`. */
export function botonReanudarEn(punto: Punto, d: DisposicionReanudar): 'continuar' | 'nueva' | null {
  if (contiene(d.continuar, punto)) return 'continuar';
  if (contiene(d.nueva, punto)) return 'nueva';
  return null;
}

/** Si `punto` cae dentro del botón de continuar del fin («Otra ronda», «Siguiente ronda» o «Nueva partida»). */
export function botonContinuarEn(punto: Punto, fin: DisposicionFinDeRonda): boolean {
  return contiene(fin.boton, punto);
}

/** Si `punto` cae dentro del botón de repetir del fin. */
export function botonRepetirFinEn(punto: Punto, fin: DisposicionFinDeRonda): boolean {
  return contiene(fin.repetir, punto);
}

/** El índice del botón de poder del fin bajo `punto`, o `null`. */
export function botonPoderEn(punto: Punto, fin: DisposicionFinDeRonda): number | null {
  const i = fin.poderes.findIndex((r) => r.ancho > 0 && r.alto > 0 && contiene(r, punto));
  return i === -1 ? null : i;
}

const contiene = (r: Rect, p: Punto): boolean => p.x >= r.x && p.x < r.x + r.ancho && p.y >= r.y && p.y < r.y + r.alto;

/** Celda bajo `punto` como `{ x, y }` (columna y fila de `celdas[y][x]`), o `null` fuera del tablero o en un hueco. */
export function celdaEn(punto: Punto, disposicion: Disposicion): Punto | null {
  for (const [y, fila] of disposicion.celdas.entries()) {
    for (const [x, r] of fila.entries()) if (contiene(r, punto)) return { x, y };
  }
  return null;
}

/**
 * Celda más cercana a `punto` dentro del tablero (también en los huecos entre celdas), o `null` fuera de él. Para el
 * dedo, que no apunta tan fino como el ratón.
 */
export function celdaCercanaEn(punto: Punto, d: Disposicion): Punto | null {
  if (!contiene(d.tablero, punto)) return null;
  const paso = d.celda + d.hueco;
  if (!(paso > 0)) return null;
  const lado = d.celdas.length;
  const limitar = (v: number): number => Math.min(lado - 1, Math.max(0, Math.floor(v)));
  return { x: limitar((punto.x - d.tablero.x + d.hueco / 2) / paso), y: limitar((punto.y - d.tablero.y + d.hueco / 2) / paso) };
}

/** Si `punto` cae dentro del botón Confirmar. */
export function botonConfirmarEn(punto: Punto, mano: DisposicionMano): boolean {
  return contiene(mano.confirmar, punto);
}

/** Si `punto` cae dentro del botón Deshacer. */
export function botonDeshacerEn(punto: Punto, mano: DisposicionMano): boolean {
  return contiene(mano.deshacer, punto);
}

/** Si `punto` cae dentro del botón Repetir de la mano. */
export function botonRepetirEn(punto: Punto, mano: DisposicionMano): boolean {
  return contiene(mano.repetir, punto);
}

/** Índice de la ficha bajo `punto` (dentro de su círculo), o `null` fuera de toda ficha y en los huecos. */
export function fichaEn(punto: Punto, mano: DisposicionMano): number | null {
  const indice = mano.fichas.findIndex((f) => f.radio > 0 && Math.hypot(punto.x - f.x, punto.y - f.y) <= f.radio);
  return indice === -1 ? null : indice;
}

/** Toda la disposición de la pantalla para una ronda: lo único que depende de la ronda es el tablero (por su lado). */
export type DisposicionPantalla = {
  readonly medidas: Medidas;
  readonly tablero: Disposicion;
  readonly mano: DisposicionMano;
  readonly mazo: Rect;
  readonly indicadores: DisposicionIndicadores;
  readonly fin: DisposicionFinDeRonda;
};

/**
 * Disposición completa de la pantalla para una ventana, el lado de la ronda y el número de fichas de su mano. El render
 * la recalcula en cada dibujo a partir del estado mostrado, así que al pasar a una ronda con otro lado el tablero se
 * rehace con el lado nuevo. `conRepetir` dice si el fin lleva el botón de repetir la última cascada.
 */
export function disponerPantalla(
  ventana: Ventana,
  lado: number,
  fichas: number,
  conRepetir = false,
  tema: Tema = TEMA,
): DisposicionPantalla {
  const mano = disponerMano(ventana, fichas, tema);
  return {
    medidas: medidas(ventana, tema),
    tablero: disponer(ventana.ancho, ventana.alto, lado, tema),
    mano,
    mazo: mano.mazo,
    indicadores: disponerIndicadores(ventana, tema),
    fin: disponerFinDeRonda(ventana, { conRepetir }, tema),
  };
}

/** Si `punto` cae dentro del botón «?» de la ayuda. */
export function botonAyudaEn(punto: Punto, indicadores: DisposicionIndicadores): boolean {
  return contiene(indicadores.ayuda, punto);
}

/** Si `punto` cae dentro del botón del sonido. */
export function botonSonidoEn(punto: Punto, indicadores: DisposicionIndicadores): boolean {
  return contiene(indicadores.sonido, punto);
}

/** Si `punto` cae dentro del botón del ritmo. */
export function botonRitmoEn(punto: Punto, indicadores: DisposicionIndicadores): boolean {
  return contiene(indicadores.ritmo, punto);
}

/** Panel «Cómo se juega»: un velo sobre toda la ventana con el título, una fila por frase y la pista de cierre. */
export type DisposicionAyuda = {
  readonly velo: Rect;
  readonly titulo: Rect;
  readonly lineas: readonly Rect[];
  readonly cierre: Rect;
  /** Tamaño de letra de las frases y del cierre; el título es `ESCALA_TITULO` veces mayor. */
  readonly texto: number;
};

/**
 * Dispone el panel de ayuda sobre toda la ventana, en una columna centrada: cada frase tiene las líneas que ocupa a su
 * ancho (`lineasEstimadas`), con el texto normal; si no cabe, todo se reduce en proporción.
 */
export function disponerAyuda(
  ventana: Ventana,
  textos: { readonly lineas: readonly string[]; readonly cierre: string },
  tema: Tema = TEMA,
): DisposicionAyuda {
  const m = medidas(ventana, tema);
  const velo: Rect = { x: 0, y: 0, ancho: m.ancho, alto: m.alto };
  const columna = anchoColumna(velo, m);
  const pieza = (texto: string): Pieza => ({ alto: lineasEstimadas(texto, m.texto, columna, tema) * m.linea, ancho: columna });
  const { rects, escala } = apilar(
    velo,
    [{ alto: ESCALA_TITULO * m.linea, ancho: columna }, ...textos.lineas.map(pieza), pieza(textos.cierre)],
    m.hueco,
    m.margen,
  );
  const [titulo = VACIO, ...resto] = rects;
  const cierre = resto.pop() ?? VACIO;
  return { velo, titulo, lineas: resto, cierre, texto: m.texto * escala };
}

/**
 * La línea de la narración guiada: la descripción de la mano, que durante una cascada no tiene otro uso. Está fuera
 * del tablero y del trayecto de los puntos viajeros (`trayectoPunto`, del tablero hacia arriba), lejos de la etiqueta
 * de cadena (en los indicadores) y no se mueve con el temblor, que solo desplaza el tablero.
 */
export function disponerNarracion(ventana: Ventana, tema: Tema = TEMA): Rect {
  return disponerMano(ventana, 0, tema).descripcion;
}

/** Posición y tamaño de letra de un punto viajero en pantalla, en píxeles. */
export type PosicionPunto = { readonly x: number; readonly y: number; readonly tamano: number };

/**
 * Trayecto de un punto viajero en pantalla: nace en el centro de su celda `(x, y)` (en unidades de celda) con el tamaño
 * de los puntos flotantes (por su escala de oleada) y llega al centro de la barra del medidor con un tamaño de letra
 * igual a `tamanoLlegada` veces el alto de la barra, para entrar en su fila sin tocar la etiqueta de cadena, que va en
 * la fila de arriba. `avance` (de 0 a 1, ya con su curva) interpola la posición y el tamaño.
 */
export function trayectoPunto(
  tablero: Disposicion,
  indicadores: DisposicionIndicadores,
  celda: Punto,
  escala: number,
  avance: number,
  tema: Tema = TEMA,
): PosicionPunto {
  const p = tema.animacion.popups;
  const paso = tablero.celda + tablero.hueco;
  const origen = { x: tablero.tablero.x + tablero.celda / 2 + celda.x * paso, y: tablero.tablero.y + tablero.celda / 2 + celda.y * paso };
  const b = indicadores.barra;
  const destino = { x: b.x + b.ancho / 2, y: b.y + b.alto / 2 };
  const u = Math.min(1, Math.max(0, Number.isFinite(avance) ? avance : 0));
  const inicial = tablero.celda * p.tamano * escala;
  const final = b.alto * p.tamanoLlegada;
  return {
    x: origen.x + (destino.x - origen.x) * u,
    y: origen.y + (destino.y - origen.y) * u,
    tamano: inicial + (final - inicial) * u,
  };
}

/**
 * Rectángulo aproximado que ocupa el texto de un punto viajero en una posición: alto de 1,2 veces su tamaño de letra y
 * ancho de 3,6 veces (para «+12,5»), centrados en la posición.
 */
export function cajaPunto(p: PosicionPunto): Rect {
  return { x: p.x - 1.8 * p.tamano, y: p.y - 0.6 * p.tamano, ancho: 3.6 * p.tamano, alto: 1.2 * p.tamano };
}
