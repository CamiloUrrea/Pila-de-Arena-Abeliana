// Animación pura de la cascada de una tirada. `construirCascada` reconstruye, a partir de la rejilla anterior y de
// los eventos de `Confirmar`, los pasos de la animación (la adición y una oleada por cada oleada del núcleo) con su
// línea de tiempo: dentro de cada oleada, una anticipación y luego cada derrumbe por separado, de dentro hacia
// afuera, con el vuelo de cada grano. `muestrear` es una función pura del tiempo que da el cuadro de cada instante.
// No usa azar ni reloj. Por la propiedad abeliana, el orden de los derrumbes dentro de una oleada no cambia su
// resultado: la rejilla al terminar cada oleada es la del calendario paralelo del núcleo.
import type { Direccion, Estado, Evento } from '@pila/core';
import { CASCADA, GUIA, REPETICION } from './parametros.ts';
import type { ParametrosCascada, ParametrosGuia, ParametrosRepeticion } from './parametros.ts';
import { TEMA } from './tema.ts';
import { formatearPuntos, textosNarracion } from './textos.ts';
import type { Curva, Tema } from './tema.ts';

export type Coordenada = { readonly x: number; readonly y: number };
type Celdas = Estado['celdas'];

/**
 * Un grano que sale de una celda que se derrumba: hacia el centro de la vecina `hacia` o, si `fuera`, hacia la
 * posición virtual `hacia` al otro lado del borde, de donde desaparece.
 */
export type Movimiento = {
  readonly desde: Coordenada;
  readonly hacia: Coordenada;
  readonly fuera: boolean;
  readonly direccion: Direccion;
};

/** Un movimiento con su horario absoluto: sale al derrumbarse su celda y llega (o sale del tablero) en `llegada`. */
export type Vuelo = Movimiento & { readonly salida: number; readonly llegada: number };

/** Un derrumbe de la línea de tiempo: en `inicio` la celda pierde sus 4 granos, que salen en sus cuatro vuelos. */
export type DerrumbeAnimado = {
  readonly celda: Coordenada;
  /** Instante absoluto del derrumbe, en milisegundos al ritmo 1. */
  readonly inicio: number;
  /** Duración de su pulso de impacto (escala y destello). */
  readonly impacto: number;
  /** Cuatro, en el orden arriba, derecha, abajo, izquierda. */
  readonly vuelos: readonly Vuelo[];
};

/** Un grano que sale del tablero desde la celda `(x, y)`, con los puntos que da. */
export type GranoSaliente = Coordenada & { readonly direccion: Direccion; readonly puntos: number };

/** Un grano que sale con su horario: en `llegada` termina su vuelo y sale del tablero. */
export type SalidaAnimada = GranoSaliente & { readonly k: number; readonly llegada: number };

/**
 * Los granos que salen del tablero en un mismo derrumbe, agrupados en un punto flotante con la suma de sus puntos. Nace
 * en la celda `(x, y)` en `salida` (cuando sus granos terminan de salir), espera hasta `inicioViaje`, viaja al medidor
 * y llega en `llegada`: entonces sus puntos suben al marcador de la tirada y al medidor.
 */
export type GrupoPuntos = Coordenada & {
  readonly k: number;
  /** Suma de los puntos de sus granos, en centésimas. */
  readonly puntos: number;
  /** Cuántos granos agrupa. */
  readonly granos: number;
  readonly salida: number;
  readonly inicioViaje: number;
  readonly llegada: number;
};

/**
 * Cómo se reproduce una cascada: si va narrada (la guía de T3.8a y la repetición de T3.8b) y su factor de ritmo (todos
 * sus tiempos se dividen por él: 0,5 dura el doble).
 */
export type ModoCascada = { readonly narrada: boolean; readonly factorRitmo: number };

/** Una cascada normal: sin narrar y a su ritmo. */
export const MODO_NORMAL: ModoCascada = { narrada: false, factorRitmo: 1 };

/** Una de las primeras cascadas guiadas: narrada y a `GUIA.factorRitmo`. */
export function modoGuiado(guia: ParametrosGuia = GUIA): ModoCascada {
  return { narrada: true, factorRitmo: guia.factorRitmo };
}

/** La repetición de la última cascada: siempre narrada y a cámara lenta (`REPETICION.factorRitmo`). */
export function modoRepeticion(repeticion: ParametrosRepeticion = REPETICION): ModoCascada {
  return { narrada: true, factorRitmo: repeticion.factorRitmo };
}

export type PasoAdicion = {
  readonly tipo: 'adicion';
  /** Instante absoluto de inicio y duración, en milisegundos al ritmo 1. */
  readonly inicio: number;
  readonly duracion: number;
  readonly antes: Celdas;
  readonly despues: Celdas;
  /** Celdas que reciben granos, por filas. */
  readonly celdas: readonly Coordenada[];
};

export type PasoOleada = {
  readonly tipo: 'oleada';
  readonly k: number;
  /** Instante absoluto de inicio y duración total (anticipación, derrumbes, último vuelo y pausa). */
  readonly inicio: number;
  readonly duracion: number;
  /** `factorAceleracion(k)`: multiplica todos los tiempos de la oleada. */
  readonly factor: number;
  /** Duración máxima de la oleada: el presupuesto por el factor. */
  readonly presupuesto: number;
  /** Fin de la anticipación: el instante del primer derrumbe. */
  readonly finAnticipacion: number;
  /** Tiempo entre dos derrumbes seguidos, ya comprimido y por el factor. */
  readonly intervalo: number;
  /** Llegada del último grano; después solo queda la pausa entre oleadas. */
  readonly finVuelos: number;
  /** Rejilla al empezar la oleada y al terminarla (la del calendario paralelo del núcleo). */
  readonly antes: Celdas;
  readonly despues: Celdas;
  /** Celdas que se derrumban, en el orden de la animación (`ordenDerrumbe`). */
  readonly celdas: readonly Coordenada[];
  /** Un derrumbe por celda, en el mismo orden y con instantes crecientes. */
  readonly derrumbes: readonly DerrumbeAnimado[];
  /** Los `GranoFuera` de la oleada, en el orden de los eventos: celda de origen, dirección y puntos. */
  readonly granosFuera: readonly GranoSaliente[];
  /** Los mismos granos con su horario, en el orden de la animación. */
  readonly salidas: readonly SalidaAnimada[];
  /** Los granos que salen agrupados por derrumbe, en el orden de la animación. */
  readonly grupos: readonly GrupoPuntos[];
  /** Centésimas ganadas en la oleada (`OleadaTerminada.puntosGanados`). */
  readonly puntosGanados: number;
};

export type Paso = PasoAdicion | PasoOleada;

/** Temblor de pantalla tras una oleada grande, en instantes absolutos. */
export type Temblor = {
  readonly inicio: number;
  readonly duracion: number;
  /** Desplazamiento máximo, en lados de celda. */
  readonly amplitud: number;
  readonly frecuenciaHz: number;
};

/**
 * La marcha de los bichos del modo Avalancha tras la cascada: los que avanzan (de `desde` a `hacia`), los que llegan
 * por arriba y los que escapan por abajo, todos a la vez entre `inicio` e `inicio + duracion`.
 */
export type Marcha = {
  readonly inicio: number;
  readonly duracion: number;
  readonly avances: readonly { readonly id: number; readonly desde: Coordenada; readonly hacia: Coordenada }[];
  readonly llegadas: readonly (Coordenada & { readonly id: number })[];
  readonly escapes: readonly (Coordenada & { readonly id: number })[];
  /** La rejilla final con las celdas a las que entran los bichos ya aplanadas (en 0), desde `aplanadoEn`. */
  readonly celdasAplanadas: Celdas;
  readonly aplanadoEn: number;
};

export type Cascada = {
  readonly pasos: readonly Paso[];
  /** La marcha de los bichos tras la cascada, o `null` si no se mueve ninguno (o no es el modo Avalancha). */
  readonly marcha: Marcha | null;
  /**
   * Duración total en milisegundos al ritmo 1: el final del último paso o, si es más tarde, el de los puntos
   * flotantes y temblores que siguen tras él.
   */
  readonly duracionTotal: number;
  readonly celdasAntes: Celdas;
  readonly celdasFinales: Celdas;
  readonly umbral: number;
  /** El de la configuración de la ronda, en centésimas: con él se calcula el multiplicador de cada oleada. */
  readonly multiplicadorPorOleada: number;
  /** Centésimas ganadas en la tirada: la suma de las de cada oleada. */
  readonly puntosGanados: number;
  readonly temblores: readonly Temblor[];
  /** Período del pulso de las celdas que alcanzan el umbral durante la cascada. */
  readonly periodoInestable: number;
  /** Si va narrada (una cascada guiada o una repetición). */
  readonly narrada: boolean;
  /** El factor de ritmo con el que se construyó (1 en una cascada normal). */
  readonly factorRitmo: number;
  /** Frases de la narración, en orden y sin solaparse; vacía si no va narrada. */
  readonly narraciones: readonly Narracion[];
};

/** Una frase de la narración guiada, visible en `[inicio, fin)`, en instantes absolutos de la cascada. */
export type Narracion = { readonly inicio: number; readonly fin: number; readonly texto: string };

/** Los eventos no describen una cascada coherente con la rejilla anterior. */
export type ErrorCascada = { readonly tipo: 'CascadaInvalida'; readonly motivo: string };

/** Desplazamiento de cada dirección de reparto: arriba es `y − 1` y derecha `x + 1`. */
export const VECTORES: Readonly<Record<Direccion, Coordenada>> = {
  arriba: { x: 0, y: -1 },
  derecha: { x: 1, y: 0 },
  abajo: { x: 0, y: 1 },
  izquierda: { x: -1, y: 0 },
};
const DIRECCIONES: readonly Direccion[] = ['arriba', 'derecha', 'abajo', 'izquierda'];

/** Granos que pierde una celda al derrumbarse: uno por dirección. */
const PERDIDA = DIRECCIONES.length;

/** Centésimas que vale un grano que sale en la oleada `k`: `100 + multiplicadorPorOleada × (k − 1)`. */
export function valorGranoFuera(k: number, multiplicadorPorOleada: number): number {
  return 100 + multiplicadorPorOleada * (k - 1);
}

/** Factor de todos los tiempos de la oleada `k`: `max(minimo, razon^(k − 1))`. */
export function factorAceleracion(k: number, tema: Tema = TEMA): number {
  const { razon, minimo } = tema.animacion.aceleracion;
  return Math.max(minimo, razon ** (k - 1));
}

/**
 * Orden de los derrumbes dentro de una oleada, de dentro hacia afuera: primero la celda más cercana al centro
 * geométrico de la rejilla (distancia euclídea; con lado par el centro cae entre cuatro celdas), en empate la que
 * tiene más granos en `rejilla` (la de al empezar la oleada) y, si aún empatan, por filas y columnas (`y`, luego `x`).
 * Devuelve una copia ordenada; no muta la entrada. Las distancias se comparan en enteros (el doble de cada
 * coordenada), así que el orden es exacto y determinista.
 */
export function ordenDerrumbe(celdas: readonly Coordenada[], rejilla: Celdas): Coordenada[] {
  const lado = rejilla.length;
  // (2x − (lado − 1))² + (2y − (lado − 1))² es 4 veces la distancia al cuadrado al centro, siempre entera.
  const distancia = (c: Coordenada): number => (2 * c.x - (lado - 1)) ** 2 + (2 * c.y - (lado - 1)) ** 2;
  const granos = (c: Coordenada): number => rejilla[c.y]?.[c.x] ?? 0;
  return celdas
    .map((c) => ({ x: c.x, y: c.y }))
    .sort((a, b) => distancia(a) - distancia(b) || granos(b) - granos(a) || a.y - b.y || a.x - b.x);
}

/**
 * Intervalo entre dos derrumbes seguidos de una oleada de `n` celdas, en milisegundos al ritmo 1 y antes del factor
 * de aceleración: el de `parametros` si la oleada cabe en su presupuesto; si no, el que la hace caber, sin bajar del
 * mínimo. Con una sola celda no hay intervalo (0).
 */
export function intervaloOleada(n: number, parametros: ParametrosCascada = CASCADA): number {
  if (n <= 1) return 0;
  const { anticipacionMs, vueloGranoMs, pausaEntreOleadasMs, presupuestoOleadaMs } = parametros;
  const holgura = (presupuestoOleadaMs - anticipacionMs - vueloGranoMs - pausaEntreOleadasMs) / (n - 1);
  return Math.max(parametros.intervaloCeldasMinimoMs, Math.min(parametros.intervaloCeldasMs, holgura));
}

/**
 * Duración de una oleada de `n` celdas, en milisegundos al ritmo 1 y antes del factor de aceleración: anticipación,
 * `n − 1` intervalos, el vuelo del último grano y la pausa entre oleadas.
 */
export function duracionOleada(n: number, parametros: ParametrosCascada = CASCADA): number {
  const { anticipacionMs, vueloGranoMs, pausaEntreOleadasMs } = parametros;
  return anticipacionMs + Math.max(0, n - 1) * intervaloOleada(n, parametros) + vueloGranoMs + pausaEntreOleadasMs;
}

type R<T> = { readonly ok: true; readonly valor: T } | { readonly ok: false; readonly error: ErrorCascada };
const invalida = (motivo: string): { readonly ok: false; readonly error: ErrorCascada } => ({
  ok: false,
  error: { tipo: 'CascadaInvalida', motivo },
});

const clave = (c: Coordenada): string => `${c.x},${c.y}`;
const copiar = (celdas: Celdas): number[][] => celdas.map((fila) => [...fila]);

/**
 * Reconstruye la cascada de una tirada a partir de la rejilla anterior a `Confirmar` y de sus eventos, en el orden
 * de la especificación. Solo usa la geometría (vecinas dentro o fuera de la rejilla) y lo que dicen los eventos:
 * las adiciones de `AdicionAplicada` y, por oleada, que cada celda de `OleadaIniciada` pierde 4 y envía 1 en cada
 * dirección. Cada `GranoFuera` debe valer `100 + multiplicadorPorOleada × (k − 1)` y los totales de
 * `OleadaTerminada` y `TiradaResuelta` deben cuadrar. Los tiempos de cada oleada salen de `parametros` por
 * `factorAceleracion(k)`. Todos los tiempos (también la adición) se dividen además por `modo.factorRitmo`, y con
 * `modo.narrada` se añade la narración (`narrar`). Si los eventos son incoherentes devuelve `CascadaInvalida`.
 * Nunca lanza ni muta la entrada.
 */
export function construirCascada(
  celdasAntes: Celdas,
  eventos: readonly Evento[],
  lado: number,
  umbral: number,
  multiplicadorPorOleada: number,
  tema: Tema = TEMA,
  parametros: ParametrosCascada = CASCADA,
  modo: ModoCascada = MODO_NORMAL,
  guia: ParametrosGuia = GUIA,
): R<Cascada> {
  if (!Number.isInteger(lado) || lado < 1) return invalida(`lado no válido: ${lado}`);
  if (!Number.isInteger(multiplicadorPorOleada) || multiplicadorPorOleada < 0) {
    return invalida(`multiplicadorPorOleada no válido: ${multiplicadorPorOleada}`);
  }
  if (celdasAntes.length !== lado || celdasAntes.some((f) => f.length !== lado)) {
    return invalida(`la rejilla anterior no es de ${lado} × ${lado}`);
  }
  const dentro = (c: Coordenada): boolean =>
    Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 0 && c.x < lado && c.y >= 0 && c.y < lado;
  const pasos: Paso[] = [];
  const temblores: Temblor[] = [];
  // Una cascada guiada o una repetición van más lentas: todos sus tiempos se estiran por igual.
  const escala = 1 / modo.factorRitmo;
  let rejilla = copiar(celdasAntes);
  /** Instante en que empieza el paso siguiente. */
  let reloj = 0;
  /** Final de lo que sigue tras los pasos: puntos flotantes y temblores. */
  let finColas = 0;

  // 1. Adiciones: todos los `AdicionAplicada` van antes de la primera oleada.
  let i = 0;
  const afectadas: Coordenada[] = [];
  const conAdicion = copiar(rejilla);
  for (; i < eventos.length; i++) {
    const e = eventos[i];
    if (e === undefined || e.tipo === 'OleadaIniciada') break;
    if (e.tipo === 'Derrumbe' || e.tipo === 'GranoFuera' || e.tipo === 'OleadaTerminada') {
      return invalida(`${e.tipo} antes de cualquier OleadaIniciada`);
    }
    if (e.tipo !== 'AdicionAplicada') continue;
    if (!dentro(e)) return invalida(`AdicionAplicada fuera de la rejilla: (${e.x}, ${e.y})`);
    if (!Number.isInteger(e.cantidad) || e.cantidad < 1) return invalida(`AdicionAplicada con cantidad ${e.cantidad}`);
    const fila = conAdicion[e.y];
    if (fila === undefined) return invalida('fila inexistente');
    fila[e.x] = (fila[e.x] ?? 0) + e.cantidad;
    afectadas.push({ x: e.x, y: e.y });
  }
  if (afectadas.length > 0) {
    const duracion = tema.animacion.duraciones.adicion * escala;
    pasos.push({ tipo: 'adicion', inicio: reloj, duracion, antes: rejilla, despues: conAdicion, celdas: afectadas });
    reloj += duracion;
    rejilla = conAdicion;
  }

  // 2. Oleadas: OleadaIniciada, por celda Derrumbe y sus GranoFuera, y OleadaTerminada.
  let k = 0;
  let puntosGanados = 0;
  while (i < eventos.length) {
    const e = eventos[i];
    i++;
    if (e === undefined) break;
    if (e.tipo === 'TiradaResuelta' && (e.oleadas !== k || e.puntosGanados !== puntosGanados)) {
      return invalida('los totales de TiradaResuelta no cuadran con sus oleadas');
    }
    if (e.tipo === 'AdicionAplicada') return invalida('AdicionAplicada después de empezar las oleadas');
    if (e.tipo === 'Derrumbe' || e.tipo === 'GranoFuera' || e.tipo === 'OleadaTerminada') {
      return invalida(`${e.tipo} de la oleada ${e.k} fuera de su OleadaIniciada`);
    }
    if (e.tipo !== 'OleadaIniciada') continue;
    k++;
    if (e.k !== k) return invalida(`se esperaba la oleada ${k} y llegó la ${e.k}`);
    const oleada = reconstruirOleada(rejilla, e.celdas, eventos, i, k, umbral, valorGranoFuera(k, multiplicadorPorOleada), dentro);
    if (!oleada.ok) return oleada;
    i = oleada.valor.siguiente;
    const paso = temporizarOleada(rejilla, oleada.valor, k, reloj, factorAceleracion(k, tema) * escala, parametros);
    pasos.push(paso);
    reloj = paso.inicio + paso.duracion;
    // La cascada no termina hasta que llega al medidor el último punto.
    for (const g of paso.grupos) finColas = Math.max(finColas, g.llegada);
    const { temblor } = parametros;
    if (paso.derrumbes.length >= temblor.umbralDerrumbes) {
      const t: Temblor = {
        inicio: paso.finAnticipacion,
        duracion: paso.finVuelos - paso.finAnticipacion + temblor.duracionMs * paso.factor,
        amplitud: amplitudTemblor(paso.derrumbes.length, k, parametros),
        frecuenciaHz: temblor.frecuenciaHz,
      };
      temblores.push(t);
      finColas = Math.max(finColas, t.inicio + t.duracion);
    }
    rejilla = oleada.valor.despues;
    puntosGanados += oleada.valor.puntosGanados;
  }

  const inestable = rejilla.flatMap((fila, y) => fila.flatMap((v, x) => (v >= umbral ? [`(${x}, ${y})`] : [])));
  if (inestable.length > 0) return invalida(`la cascada termina con celdas inestables: ${inestable.join(', ')}`);

  // 3. Marcha de los bichos, tras el último paso.
  const avances: Marcha['avances'][number][] = [];
  const llegadas: Marcha['llegadas'][number][] = [];
  const escapes: Marcha['escapes'][number][] = [];
  for (const e of eventos) {
    if (e.tipo === 'EnemigoAvanza') avances.push({ id: e.id, desde: e.desde, hacia: e.hacia });
    else if (e.tipo === 'EnemigoLlega') llegadas.push({ id: e.id, x: e.x, y: e.y });
    else if (e.tipo === 'EnemigoEscapa') escapes.push({ id: e.id, x: e.x, y: e.y });
  }
  let marcha: Marcha | null = null;
  if (avances.length + llegadas.length + escapes.length > 0) {
    const aplanadas = copiar(rejilla);
    for (const c of [...avances.map((a) => a.hacia), ...llegadas]) {
      const fila = aplanadas[c.y];
      if (fila !== undefined && c.x >= 0 && c.x < fila.length) fila[c.x] = 0;
    }
    const duracion = parametros.marchaMs * escala;
    // Las celdas se vacían cuando el bicho ya casi ha llegado.
    marcha = { inicio: reloj, duracion, avances, llegadas, escapes, celdasAplanadas: aplanadas, aplanadoEn: reloj + 0.6 * duracion };
    reloj += marcha.duracion;
  }

  const narraciones = modo.narrada ? narrar(pasos, umbral, multiplicadorPorOleada, guia) : [];
  for (const n of narraciones) finColas = Math.max(finColas, n.fin);
  return {
    ok: true,
    valor: {
      pasos,
      marcha,
      duracionTotal: Math.max(reloj, finColas),
      celdasAntes,
      celdasFinales: rejilla,
      umbral,
      multiplicadorPorOleada,
      puntosGanados,
      temblores,
      periodoInestable: parametros.periodoInestableMs,
      narrada: modo.narrada,
      factorRitmo: modo.factorRitmo,
      narraciones,
    },
  };
}

/**
 * Narración de una cascada guiada, a partir de su línea de tiempo. Cada frase sale como mucho una vez, en el
 * instante de lo que cuenta: al empezar la primera oleada (sus celdas van a explotar), en el primer derrumbe (cada una
 * da un grano a cada vecina), cuando el primer grano sale del tablero (suma puntos, con su valor) y al empezar la
 * segunda oleada, si la hay (la cadena y su multiplicador). Si una frase llega antes de que la anterior lleve
 * `narracionMinimaMs` a la vista, espera; cada frase dura hasta la siguiente y la última, `narracionFinalMs`.
 */
function narrar(pasos: readonly Paso[], umbral: number, multiplicadorPorOleada: number, guia: ParametrosGuia): Narracion[] {
  const oleadas = pasos.filter((p): p is PasoOleada => p.tipo === 'oleada');
  const [primera, segunda] = oleadas;
  if (primera === undefined) return [];
  const textos = textosNarracion(umbral, multiplicadorPorOleada);
  const sucesos: { readonly t: number; readonly texto: string }[] = [{ t: primera.inicio, texto: textos.explotan }];
  const derrumbe = primera.derrumbes[0];
  if (derrumbe !== undefined) sucesos.push({ t: derrumbe.inicio, texto: textos.reparten });
  const salida = oleadas.flatMap((p) => p.salidas).reduce<SalidaAnimada | undefined>((a, s) => (a === undefined || s.llegada < a.llegada ? s : a), undefined);
  if (salida !== undefined) sucesos.push({ t: salida.llegada, texto: textos.puntos(salida.k) });
  if (segunda !== undefined) sucesos.push({ t: segunda.inicio, texto: textos.cadena });
  sucesos.sort((a, b) => a.t - b.t);
  const inicios: number[] = [];
  for (const [i, s] of sucesos.entries()) inicios.push(i === 0 ? s.t : Math.max(s.t, (inicios[i - 1] ?? 0) + guia.narracionMinimaMs));
  return sucesos.map((s, i) => {
    const inicio = inicios[i] ?? s.t;
    return { inicio, fin: inicios[i + 1] ?? inicio + guia.narracionFinalMs, texto: s.texto };
  });
}

/**
 * Línea de tiempo de una oleada ya validada que empieza en `inicio`: anticipación, un derrumbe por celda en el orden
 * de `ordenDerrumbe` separados por `intervaloOleada`, el vuelo de cada grano y la pausa final; todo por `factor`.
 */
function temporizarOleada(
  antes: Celdas,
  oleada: Oleada,
  k: number,
  inicio: number,
  factor: number,
  parametros: ParametrosCascada,
): PasoOleada {
  const orden = ordenDerrumbe(oleada.celdas, antes);
  const intervalo = intervaloOleada(orden.length, parametros) * factor;
  const finAnticipacion = inicio + parametros.anticipacionMs * factor;
  const vuelo = parametros.vueloGranoMs * factor;
  const porCelda = new Map<string, Movimiento[]>();
  for (const m of oleada.movimientos) porCelda.set(clave(m.desde), [...(porCelda.get(clave(m.desde)) ?? []), m]);
  const puntosDe = new Map(oleada.granosFuera.map((g) => [`${clave(g)},${g.direccion}`, g.puntos]));
  const salidas: SalidaAnimada[] = [];
  const grupos: GrupoPuntos[] = [];
  const { esperaMs, viajeMs } = parametros.puntosViajeros;
  const derrumbes = orden.map((celda, j): DerrumbeAnimado => {
    const t = finAnticipacion + j * intervalo;
    const vuelos = (porCelda.get(clave(celda)) ?? []).map((m): Vuelo => ({ ...m, salida: t, llegada: t + vuelo }));
    let puntos = 0;
    let granos = 0;
    for (const v of vuelos) {
      if (!v.fuera) continue;
      const valor = puntosDe.get(`${clave(celda)},${v.direccion}`) ?? 0;
      salidas.push({ x: celda.x, y: celda.y, direccion: v.direccion, puntos: valor, k, llegada: v.llegada });
      puntos += valor;
      granos++;
    }
    // Los granos que salen de este derrumbe forman un solo punto, que nace cuando terminan de salir.
    if (granos > 0) {
      const salida = t + vuelo;
      const inicioViaje = salida + esperaMs * factor;
      grupos.push({ x: celda.x, y: celda.y, k, puntos, granos, salida, inicioViaje, llegada: inicioViaje + viajeMs * factor });
    }
    return { celda, inicio: t, impacto: parametros.pulsoImpactoMs * factor, vuelos };
  });
  const finVuelos = finAnticipacion + Math.max(0, orden.length - 1) * intervalo + vuelo;
  return {
    tipo: 'oleada',
    k,
    inicio,
    duracion: duracionOleada(orden.length, parametros) * factor,
    factor,
    presupuesto: parametros.presupuestoOleadaMs * factor,
    finAnticipacion,
    intervalo,
    finVuelos,
    antes,
    despues: oleada.despues,
    celdas: orden,
    derrumbes,
    granosFuera: oleada.granosFuera,
    salidas,
    grupos,
    puntosGanados: oleada.puntosGanados,
  };
}

/** Celdas del perímetro de una rejilla de lado `lado`: las únicas desde las que puede salir un grano. */
function perimetro(lado: number): number {
  return lado <= 1 ? Math.max(0, lado) : 4 * lado - 4;
}

/**
 * Cota del número de puntos viajeros vivos a la vez en una rejilla de lado `lado`. En una oleada nace como mucho un
 * grupo por celda del perímetro (cada celda cae una vez por oleada). Un grupo vive `espera + viaje` (por el factor de
 * su oleada); como la oleada siguiente dura al menos `anticipación + vuelo + pausa` por su factor y cada factor es al
 * menos `razon` veces el anterior, solo pueden coincidir los grupos de `m` oleadas seguidas, con `m` el menor número
 * para el que el hueco hasta la oleada `m` supera esa vida. La cota es `m × perímetro`. No depende del factor de ritmo
 * (guía o repetición), que estira todos los tiempos por igual.
 */
export function cotaPuntosVivos(lado: number, parametros: ParametrosCascada = CASCADA, tema: Tema = TEMA): number {
  const { anticipacionMs: a, vueloGranoMs: v, pausaEntreOleadasMs: p } = parametros;
  const vida = parametros.puntosViajeros.esperaMs + parametros.puntosViajeros.viajeMs;
  const r = tema.animacion.aceleracion.razon;
  // Tras la última llegada de la oleada k quedan su pausa, las oleadas intermedias enteras y la anticipación y el
  // vuelo de la primera de la oleada k + m: todo con factores que bajan, como mucho, en la razón `r` por oleada.
  let m = 1;
  let hueco = p;
  for (; m < 1000; m++) {
    if (hueco + (a + v) * r ** m >= vida) break;
    hueco += (a + v + p) * r ** m;
  }
  return m * perimetro(lado);
}

type Oleada = {
  readonly despues: number[][];
  readonly celdas: Coordenada[];
  readonly movimientos: Movimiento[];
  readonly granosFuera: GranoSaliente[];
  readonly puntosGanados: number;
  /** Índice del primer evento tras el `OleadaTerminada`. */
  readonly siguiente: number;
};

/** Reconstruye una oleada desde el evento `inicio` (el siguiente al `OleadaIniciada`) hasta su `OleadaTerminada`. */
function reconstruirOleada(
  rejilla: Celdas,
  inestables: readonly Coordenada[],
  eventos: readonly Evento[],
  inicio: number,
  k: number,
  umbral: number,
  valorGrano: number,
  dentro: (c: Coordenada) => boolean,
): R<Oleada> {
  // Las celdas anunciadas deben ser exactamente las inestables de la rejilla, y poder perder 4 granos.
  const anunciadas = new Set<string>();
  for (const c of inestables) {
    if (!dentro(c)) return invalida(`OleadaIniciada ${k} con una celda fuera de la rejilla: (${c.x}, ${c.y})`);
    const v = rejilla[c.y]?.[c.x] ?? 0;
    if (v < umbral || v < PERDIDA) return invalida(`OleadaIniciada ${k} con la celda estable (${c.x}, ${c.y})`);
    if (anunciadas.has(clave(c))) return invalida(`OleadaIniciada ${k} repite la celda (${c.x}, ${c.y})`);
    anunciadas.add(clave(c));
  }
  const faltan = rejilla.flatMap((fila, y) => fila.flatMap((v, x) => (v >= umbral && !anunciadas.has(`${x},${y}`) ? [1] : [])));
  if (inestables.length === 0 || faltan.length > 0) {
    return invalida(`OleadaIniciada ${k} no anuncia exactamente las celdas inestables`);
  }

  const despues = copiar(rejilla);
  const llegadas: Coordenada[] = [];
  const celdas: Coordenada[] = [];
  const movimientos: Movimiento[] = [];
  const derrumbadas = new Set<string>();
  const granosFuera: GranoSaliente[] = [];
  let fueraTotal = 0;
  let i = inicio;
  for (;;) {
    const e = eventos[i];
    if (e === undefined) return invalida(`la oleada ${k} no termina`);
    i++;
    if (e.tipo === 'OleadaTerminada') {
      if (e.k !== k) return invalida(`OleadaTerminada ${e.k} dentro de la oleada ${k}`);
      if (derrumbadas.size !== anunciadas.size) return invalida(`en la oleada ${k} no se derrumban todas las inestables`);
      const puntos = granosFuera.reduce((suma, g) => suma + g.puntos, 0);
      if (e.derrumbes !== derrumbadas.size || e.granosFuera !== fueraTotal || e.puntosGanados !== puntos) {
        return invalida(`los totales de OleadaTerminada ${k} no cuadran con sus eventos`);
      }
      break;
    }
    if (e.tipo !== 'Derrumbe') return invalida(`${e.tipo} inesperado dentro de la oleada ${k}`);
    if (e.k !== k) return invalida(`Derrumbe de la oleada ${e.k} dentro de la oleada ${k}`);
    const origen = { x: e.x, y: e.y };
    if (!anunciadas.has(clave(origen))) return invalida(`Derrumbe de (${e.x}, ${e.y}), que no está en OleadaIniciada ${k}`);
    if (derrumbadas.has(clave(origen))) return invalida(`la celda (${e.x}, ${e.y}) se derrumba dos veces en la oleada ${k}`);
    derrumbadas.add(clave(origen));
    celdas.push(origen);

    // Sus GranoFuera, justo detrás: deben ser exactamente las direcciones cuya vecina cae fuera de la rejilla.
    const salidas = new Set<string>();
    while (eventos[i]?.tipo === 'GranoFuera') {
      const g = eventos[i];
      i++;
      if (g?.tipo !== 'GranoFuera') break;
      if (g.k !== k || g.x !== e.x || g.y !== e.y) return invalida(`GranoFuera de (${g.x}, ${g.y}) tras el Derrumbe de (${e.x}, ${e.y})`);
      if (!(DIRECCIONES as readonly string[]).includes(g.direccion)) return invalida(`dirección desconocida: ${String(g.direccion)}`);
      if (salidas.has(g.direccion)) return invalida(`GranoFuera repetido hacia ${g.direccion} desde (${e.x}, ${e.y})`);
      if (g.puntos !== valorGrano) {
        return invalida(`un GranoFuera de la oleada ${k} vale ${g.puntos} centésimas y debería valer ${valorGrano}`);
      }
      salidas.add(g.direccion);
      granosFuera.push({ x: g.x, y: g.y, direccion: g.direccion, puntos: g.puntos });
    }
    const fila = despues[e.y];
    if (fila === undefined) return invalida('fila inexistente');
    fila[e.x] = (fila[e.x] ?? 0) - PERDIDA;
    for (const direccion of DIRECCIONES) {
      const v = VECTORES[direccion];
      const hacia = { x: e.x + v.x, y: e.y + v.y };
      const fuera = !dentro(hacia);
      if (fuera !== salidas.has(direccion)) {
        return invalida(`el grano hacia ${direccion} desde (${e.x}, ${e.y}) no coincide con sus GranoFuera`);
      }
      movimientos.push({ desde: origen, hacia, fuera, direccion });
      if (fuera) fueraTotal++;
      else llegadas.push(hacia);
    }
  }
  // Los granos que llegan a una vecina interior se suman cuando todas las inestables ya perdieron los suyos.
  for (const c of llegadas) {
    const fila = despues[c.y];
    if (fila !== undefined) fila[c.x] = (fila[c.x] ?? 0) + 1;
  }
  const puntosGanados = granosFuera.reduce((suma, g) => suma + g.puntos, 0);
  return { ok: true, valor: { despues, celdas, movimientos, granosFuera, puntosGanados, siguiente: i } };
}

/** Grano en vuelo en un cuadro: posición en unidades de celda (el centro de la celda `(x, y)` es `(x, y)`). */
export type GranoEnVuelo = { readonly x: number; readonly y: number; readonly fuera: boolean; readonly opacidad: number };

/**
 * Punto viajero: los puntos de un derrumbe camino del medidor. `x` e `y` son la celda donde nace, en unidades de celda;
 * la posición en pantalla de cada instante la da `trayectoPunto` (en `disposicion.ts`) con `avance`.
 */
export type Popup = {
  readonly x: number;
  readonly y: number;
  /** «+3», «+4,5»…: la suma de los puntos de sus granos con `formatearPuntos`. */
  readonly texto: string;
  /** Avance del viaje, de 0 (en la celda, también mientras espera) a 1 (en el medidor), sin curva. */
  readonly progreso: number;
  /** El avance con la curva de `puntosViajeros`: el que se usa para colocarlo. */
  readonly avance: number;
  /** Crece con la oleada: `min(escalaMaxima, 1 + crecimientoPorOleada × (k − 1))`. */
  readonly escala: number;
};

/** Etiqueta de cadena de la oleada en curso: su número, el multiplicador de sus granos («×1,5») y el avance de la oleada. */
export type Etiqueta = { readonly oleada: number; readonly multiplicador: string; readonly progreso: number };

/** Una celda en su pulso de impacto: avance entre 0 y 1 y oleada `k` de su derrumbe. */
export type Impacto = Coordenada & { readonly progreso: number; readonly k: number };

/** Cuadro de la animación en un instante. */
export type Cuadro = {
  /** Instante del cuadro, ya acotado a `[0, duracionTotal]`. */
  readonly tMs: number;
  /** Carga que se muestra en cada celda, indexada `[y][x]`. */
  readonly celdas: Celdas;
  /** Granos que han salido de su celda y aún no han llegado. */
  readonly granosEnVuelo: readonly GranoEnVuelo[];
  /** Celdas de la oleada marcadas durante su anticipación, con su intensidad entre 0 y 1. */
  readonly alertas: readonly (Coordenada & { readonly intensidad: number })[];
  /** Celdas en su pulso de impacto, con su avance entre 0 y 1 y la oleada `k` de su derrumbe. */
  readonly impactos: readonly Impacto[];
  /** Avance de la marcha de los bichos, de 0 a 1, mientras dura; `null` fuera de ella. */
  readonly marcha: number | null;
  /** Veces que se ha derrumbado ya cada celda en la tirada, hasta este instante (solo las que tienen alguna). */
  readonly golpes: readonly (Coordenada & { readonly veces: number })[];
  /** Celdas cuya carga mostrada alcanza el umbral, con la intensidad de su pulso entre 0 y 1. */
  readonly inestables: readonly (Coordenada & { readonly intensidad: number })[];
  /** Celdas que reciben granos, con el avance de su efecto de aparición entre 0 y 1. */
  readonly adiciones: readonly (Coordenada & { readonly progreso: number })[];
  /** Un punto viajero por cada grupo que ha nacido y no ha llegado al medidor. */
  readonly popups: readonly Popup[];
  /** Oleada en curso; `null` fuera de las oleadas. */
  readonly etiqueta: Etiqueta | null;
  /** Centésimas acumuladas en la tirada: suben cuando cada punto viajero llega al medidor. */
  readonly puntosTirada: number;
  /** Desplazamiento del temblor de pantalla, en lados de celda (0 sin temblor). */
  readonly temblor: Coordenada;
  /** La frase de la narración guiada visible en este instante, o `null`. */
  readonly narracion: string | null;
  readonly terminado: boolean;
};

/** Aplica una curva de aceleración a `u` entre 0 y 1; las curvas van de 0 a 1 sin salirse. */
export function aplicarCurva(curva: Curva, u: number): number {
  const v = Math.min(1, Math.max(0, u));
  switch (curva) {
    case 'lineal':
      return v;
    case 'entradaSalidaCuadratica':
      return v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2;
    case 'entradaSalidaCubica':
      return v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2;
  }
}

/** Acota un instante a `[0, total]`; NaN cuenta como 0. */
function acotar(tMs: number, total: number): number {
  if (Number.isNaN(tMs)) return 0;
  return Math.min(Math.max(0, tMs), total);
}

const SIN_TEMBLOR: Coordenada = { x: 0, y: 0 };

/**
 * Cuadro de la cascada en el instante `tMs`, acotado a `[0, duracionTotal]`. En 0 es la rejilla anterior y en la
 * duración total exactamente la final. Cada suceso (un derrumbe, una llegada) cuenta desde su instante inclusive, y
 * un instante en la frontera entre dos pasos pertenece al que empieza. Función pura y determinista.
 */
export function muestrear(cascada: Cascada, tMs: number, tema: Tema = TEMA, parametros: ParametrosCascada = CASCADA): Cuadro {
  const t = acotar(tMs, cascada.duracionTotal);
  // Puntos viajeros: cada grupo nace cuando sus granos terminan de salir y suma al llegar al medidor.
  let puntosTirada = 0;
  const popups: Popup[] = [];
  for (const paso of cascada.pasos) {
    if (paso.tipo !== 'oleada' || paso.inicio > t) continue;
    for (const g of paso.grupos) {
      if (g.llegada <= t) puntosTirada += g.puntos;
      else if (g.salida <= t) popups.push(popupDe(g, t, tema, parametros));
    }
  }
  if (t >= cascada.duracionTotal) {
    return {
      tMs: t,
      celdas: cascada.marcha?.celdasAplanadas ?? cascada.celdasFinales,
      granosEnVuelo: [],
      alertas: [],
      impactos: [],
      marcha: null,
      golpes: golpesHasta(cascada, t),
      inestables: [],
      adiciones: [],
      popups: [],
      etiqueta: null,
      puntosTirada,
      temblor: SIN_TEMBLOR,
      narracion: null,
      terminado: true,
    };
  }
  const base = {
    tMs: t,
    granosEnVuelo: [],
    alertas: [],
    impactos: [],
    adiciones: [],
    popups,
    etiqueta: null,
    puntosTirada,
    temblor: temblorEn(cascada.temblores, t, parametros),
    golpes: golpesHasta(cascada, t),
    marcha: marchaEn(cascada.marcha, t),
    narracion: cascada.narraciones.find((n) => n.inicio <= t && t < n.fin)?.texto ?? null,
    terminado: false,
  };
  const paso = cascada.pasos.find((p) => p.inicio <= t && t < p.inicio + p.duracion);
  // Tras el último paso solo quedan los puntos flotantes y el temblor.
  const finales = cascada.marcha !== null && t >= cascada.marcha.aplanadoEn ? cascada.marcha.celdasAplanadas : cascada.celdasFinales;
  const parcial = paso === undefined ? { ...base, celdas: finales } : muestrearPaso(cascada, paso, t, base, tema);
  return { ...parcial, inestables: inestablesDe(cascada, parcial.celdas, t) };
}

type Base = Omit<Cuadro, 'celdas' | 'inestables'>;

/** Cuadro dentro de un paso, sin las celdas inestables. */
function muestrearPaso(cascada: Cascada, paso: Paso, t: number, base: Base, tema: Tema): Omit<Cuadro, 'inestables'> {
  const animacion = tema.animacion;
  if (paso.tipo === 'adicion') {
    // Cada celda afectada sube grano a grano de «antes» a «después» al avanzar el paso.
    const u = (t - paso.inicio) / paso.duracion;
    const celdas = paso.antes.map((fila, y) =>
      fila.map((antes, x) => antes + Math.floor(((paso.despues[y]?.[x] ?? antes) - antes) * u)),
    );
    return { ...base, celdas, adiciones: paso.celdas.map((c) => ({ ...c, progreso: u })) };
  }

  // Oleada: la carga de cada celda es la de al empezar, menos 4 por su derrumbe si ya ocurrió, más 1 por cada grano
  // que ya le llegó.
  const celdas = copiar(paso.antes);
  const granosEnVuelo: GranoEnVuelo[] = [];
  const impactos: Impacto[] = [];
  for (const d of paso.derrumbes) {
    if (d.inicio > t) continue;
    const fila = celdas[d.celda.y];
    if (fila !== undefined) fila[d.celda.x] = (fila[d.celda.x] ?? 0) - PERDIDA;
    if (t < d.inicio + d.impacto) impactos.push({ ...d.celda, progreso: (t - d.inicio) / d.impacto, k: paso.k });
    for (const v of d.vuelos) {
      if (v.llegada <= t) {
        const destino = v.fuera ? undefined : celdas[v.hacia.y];
        if (destino !== undefined) destino[v.hacia.x] = (destino[v.hacia.x] ?? 0) + 1;
        continue;
      }
      granosEnVuelo.push(posicionGrano(v, (t - v.salida) / (v.llegada - v.salida), tema));
    }
  }
  // Anticipación: las celdas de la oleada pulsan antes de que caiga la primera.
  const alertas =
    t < paso.finAnticipacion
      ? paso.celdas.map((c) => ({
          ...c,
          intensidad: Math.abs(Math.sin(Math.PI * animacion.pulsosAlerta * ((t - paso.inicio) / (paso.finAnticipacion - paso.inicio)))),
        }))
      : [];
  return {
    ...base,
    celdas,
    granosEnVuelo,
    alertas,
    impactos,
    etiqueta: etiquetaDe(paso.k, cascada.multiplicadorPorOleada, (t - paso.inicio) / paso.duracion),
  };
}

/** Avance de la marcha en `t`, de 0 a 1, o `null` fuera de ella. */
function marchaEn(marcha: Marcha | null, t: number): number | null {
  if (marcha === null || t < marcha.inicio || t >= marcha.inicio + marcha.duracion) return null;
  return marcha.duracion <= 0 ? 1 : (t - marcha.inicio) / marcha.duracion;
}

/** Derrumbes de cada celda con inicio hasta `t`, por filas. */
function golpesHasta(cascada: Cascada, t: number): (Coordenada & { readonly veces: number })[] {
  const veces = new Map<string, Coordenada & { veces: number }>();
  for (const paso of cascada.pasos) {
    if (paso.tipo !== 'oleada' || paso.inicio > t) continue;
    for (const d of paso.derrumbes) {
      if (d.inicio > t) continue;
      const clave = `${d.celda.x},${d.celda.y}`;
      const previo = veces.get(clave);
      if (previo === undefined) veces.set(clave, { x: d.celda.x, y: d.celda.y, veces: 1 });
      else previo.veces++;
    }
  }
  return [...veces.values()].sort((p, q) => p.y - q.y || p.x - q.x);
}

/** Posición y opacidad de un grano a un avance `u` de su vuelo; el que sale se desvanece en el último tramo. */
function posicionGrano(v: Vuelo, u: number, tema: Tema): GranoEnVuelo {
  const animacion = tema.animacion;
  const direccion = VECTORES[v.direccion];
  const destino = v.fuera
    ? { x: v.desde.x + direccion.x * animacion.distanciaFuera, y: v.desde.y + direccion.y * animacion.distanciaFuera }
    : v.hacia;
  const e = aplicarCurva(animacion.curva, u);
  const desvanecer = animacion.tramoDesvanecer;
  const opacidad = v.fuera && desvanecer > 0 && u > 1 - desvanecer ? (1 - u) / desvanecer : 1;
  return { x: v.desde.x + (destino.x - v.desde.x) * e, y: v.desde.y + (destino.y - v.desde.y) * e, fuera: v.fuera, opacidad };
}

/** Celdas cuya carga mostrada alcanza el umbral; pulsan juntas con el período de la cascada, empezando encendidas. */
function inestablesDe(cascada: Cascada, celdas: Celdas, t: number): (Coordenada & { readonly intensidad: number })[] {
  const periodo = cascada.periodoInestable;
  const intensidad = periodo > 0 ? 0.5 + 0.5 * Math.cos((2 * Math.PI * t) / periodo) : 1;
  return celdas.flatMap((fila, y) => fila.flatMap((v, x) => (v >= cascada.umbral ? [{ x, y, intensidad }] : [])));
}

/**
 * Amplitud del temblor de una oleada `k` con `derrumbes` derrumbes: la base, más lo de cada derrumbe sobre el umbral,
 * crecida un `crecimientoPorOleada` por oleada y acotada a `amplitudMaxima`.
 */
export function amplitudTemblor(derrumbes: number, k: number, parametros: ParametrosCascada = CASCADA): number {
  const tb = parametros.temblor;
  const base = tb.amplitud + tb.amplitudPorDerrumbe * Math.max(0, derrumbes - tb.umbralDerrumbes);
  return Math.min(tb.amplitudMaxima, base * (1 + tb.crecimientoPorOleada * Math.max(0, k - 1)));
}

/**
 * Desplazamiento del temblor en `t`: la suma de los temblores en curso, cada uno una oscilación amortiguada (de su
 * amplitud a 0 a lo largo de su duración) en los dos ejes, desfasados para que no vaya en diagonal; la suma se acota a
 * `amplitudMaxima` en cada eje. Fuera de todo temblor, `(0, 0)`.
 */
function temblorEn(temblores: readonly Temblor[], t: number, parametros: ParametrosCascada): Coordenada {
  let x = 0;
  let y = 0;
  let alguno = false;
  for (const tb of temblores) {
    if (t < tb.inicio || t >= tb.inicio + tb.duracion) continue;
    alguno = true;
    const transcurrido = t - tb.inicio;
    const amplitud = tb.amplitud * (1 - transcurrido / tb.duracion);
    const fase = (2 * Math.PI * tb.frecuenciaHz * transcurrido) / 1000;
    x += amplitud * Math.sin(fase);
    y += amplitud * Math.sin(1.3 * fase + Math.PI / 3);
  }
  if (!alguno) return SIN_TEMBLOR;
  const tope = parametros.temblor.amplitudMaxima;
  const acotar1 = (v: number): number => Math.min(tope, Math.max(-tope, v));
  return { x: acotar1(x), y: acotar1(y) };
}

/** Etiqueta de la oleada `k`: el multiplicador de sus granos, en centésimas, como «×1,5». */
function etiquetaDe(k: number, multiplicadorPorOleada: number, progreso: number): Etiqueta {
  return { oleada: k, multiplicador: `×${formatearPuntos(valorGranoFuera(k, multiplicadorPorOleada))}`, progreso };
}

/** Escala de los puntos flotantes de la oleada `k`: `min(escalaMaxima, 1 + crecimientoPorOleada × (k − 1))`. */
export function escalaPopup(k: number, tema: Tema = TEMA): number {
  const p = tema.animacion.popups;
  return Math.min(p.escalaMaxima, 1 + p.crecimientoPorOleada * (k - 1));
}

/** Punto viajero de un grupo en el instante `t` (entre su salida y su llegada): quieto en su celda mientras espera. */
function popupDe(g: GrupoPuntos, t: number, tema: Tema, parametros: ParametrosCascada): Popup {
  const viaje = g.llegada - g.inicioViaje;
  const u = t <= g.inicioViaje || viaje <= 0 ? 0 : Math.min(1, (t - g.inicioViaje) / viaje);
  return {
    x: g.x,
    y: g.y,
    texto: `+${formatearPuntos(g.puntos)}`,
    progreso: u,
    avance: aplicarCurva(parametros.puntosViajeros.curva, u),
    escala: escalaPopup(g.k, tema),
  };
}
