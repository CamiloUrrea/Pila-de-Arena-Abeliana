// Controlador del juego: qué pasa al terminar una ronda y al continuar en cada fase (siguiente ronda, nueva partida u
// otra ronda de práctica), el registro local y lo que se muestra de la sesión. Es puro respecto a la plataforma: no
// usa PixiJS ni el DOM. Habla con la escena por la interfaz mínima `EscenaJuego` y con el navegador por `EntornoJuego`
// y el `Almacen` inyectados, así que todo el cableado se prueba en Node con dobles. `main.ts` solo lo conecta.
import type { ErrorConfig, Estado, Evento, IdPoder, Resultado } from '@pila/core';
import { guardarRegistros, leerRegistros } from './almacenamiento.ts';
import type { Almacen } from './almacenamiento.ts';
import type { EstadoInterfaz } from './controlador.ts';
import { aCsv } from './exportacion.ts';
import type { ErrorExportacion } from './exportacion.ts';
import { borrarPartida, guardarPartida, leerPartida, retomarPartida, seguimientoAGuardar } from './guardado.ts';
import type { ErrorGuardado, PartidaGuardada } from './guardado.ts';
import { guiaActiva } from './parametros.ts';
import type { Parametros } from './parametros.ts';
import { anotarDiario, leerMejorDiario, semillaDiaria } from './diario.ts';
import type { MejorDiario } from './diario.ts';
import { cobrarDia, guardarProgreso, leerProgreso, monedasDeRonda, premioRacha } from './progreso.ts';
import type { Progreso } from './progreso.ts';
import { crearPartida, partidaTerminada, puedeRevivir, resumenPartida, revivir, siguienteRonda, terminarRonda } from './partida.ts';
import type { EstadoPartida, ResumenPartida } from './partida.ts';
import {
  cerrarRegistro,
  excluirTiempo,
  marcarPidioOtra,
  seguimientoNuevo,
  seguirAyuda,
  seguirConfirmacion,
  seguirDeshacer,
  seguirRepeticion,
} from './registro.ts';
import type { RegistroRonda, Seguimiento } from './registro.ts';
import { empezarJuego, rondaJuegoDePartida } from './rondas.ts';
import type { RondaJuego } from './rondas.ts';
import { crearPreferencias } from './preferencias.ts';
import { resumenSesion } from './sesion.ts';
import { TEXTOS, describirError, describirSesion, describirSesionPartidas } from './textos.ts';
import type { OfertaReanudar } from './textos.ts';

/**
 * Una ronda para mostrar: su estado de interfaz inicial (con la configuración de la ronda, y con ella su lado) y la
 * partida en la que se juega (`null` en modo práctica). La ronda puede tener otro lado que la anterior.
 */
export type Ronda = { readonly ui: EstadoInterfaz; readonly partida: EstadoPartida | null };

/** Lo que la escena muestra de la sesión y de la partida. */
export type InfoSesion = {
  /** Texto de la izquierda de la banda superior («Partida 2 · Ronda 3/8 · 5×5 · mejor 4/8»). */
  readonly banda: string;
  /** Línea de estadísticas de la sesión para el fin («Sesión: 2 partidas · mejor ronda 5 de 8»). */
  readonly linea: string;
  /** Resumen de la partida en curso, para su fin; `null` en modo práctica. */
  readonly resumen: ResumenPartida | null;
};

/** Lo que puede pedir el jugador al terminar una ronda. */
export type Continuacion = 'otraRonda' | 'siguienteRonda' | 'nuevaPartida' | 'revivir' | 'desafioDiario';

/** Lo mínimo que el controlador necesita de la escena (en el navegador, la de `render.ts`). */
export type EscenaJuego = {
  /** Muestra una ronda nueva, con su lado y su configuración: la escena se redibuja entera con ellos. */
  readonly mostrarRonda: (ronda: Ronda) => void;
  /** Actualiza la banda superior, las estadísticas y el resumen del fin. */
  readonly fijarSesion: (info: InfoSesion) => void;
  /** Un aviso en la línea de información; `error` lo pinta como error. */
  readonly mostrarMensaje: (texto: string, error?: boolean) => void;
  /** Abre el panel «Cómo se juega» (con la configuración de la ronda mostrada). */
  readonly abrirAyuda: () => void;
  /**
   * Ofrece retomar una partida guardada: la escena ya muestra la ronda guardada (con `mostrarRonda`) y la tapa con un
   * panel con «Continuar» y «Nueva partida», que contesta con `alRetomar`.
   */
  readonly ofrecerReanudar: (oferta: OfertaReanudar) => void;
};

/** Lo que el controlador usa del navegador, inyectado. */
export type EntornoJuego = {
  /** Reloj en milisegundos, para la duración de cada ronda del registro. */
  readonly ahoraMs: () => number;
  /** Fecha en ISO 8601, para el cierre de cada registro. */
  readonly fechaIso: () => string;
  /** Fecha local de hoy, «AAAA-MM-DD», para el desafío diario. */
  readonly fechaLocal: () => string;
  /** Una semilla aleatoria de 32 bits, para una partida nueva u otra ronda de práctica. */
  readonly semillaAleatoria: () => number;
  /** Sustituye la semilla de la URL sin recargar la página. */
  readonly cambiarSemilla: (semilla: number) => void;
  /** Copia un texto al portapapeles. */
  readonly copiar: (texto: string) => Promise<Resultado<void, ErrorExportacion>>;
};

export type OpcionesJuego = {
  readonly parametros: Parametros;
  /** Identificador de la sesión (la página abierta). */
  readonly sesion: string;
  readonly almacen: Almacen;
  readonly entorno: EntornoJuego;
  readonly escena: EscenaJuego;
};

/** Los avisos que la escena da al controlador, más el arranque. */
export type Juego = {
  /**
   * Muestra la primera ronda y la sesión, cobra el premio de la racha si es el primer día que se abre hoy (y lo
   * avisa), y avisa una vez si el registro guardado no se pudo leer. La ayuda ya no se abre sola: la sustituyen las
   * pistas en contexto (`pistaInicio`).
   */
  readonly iniciar: () => void;
  /** Si la próxima cascada va guiada (`?guia=` o las primeras `GUIA.cascadas` cascadas vistas). */
  readonly guiaActiva: () => boolean;
  /** La pista en contexto para la línea de información mientras se coloca (las primeras tiradas), o `null`. */
  readonly pistaInicio: (entrada: 'teclado' | 'tactil') => string | null;
  /**
   * Una cascada terminó (entera o saltada). Solo cuentan las que tuvieron alguna oleada: las que solo suman los granos
   * colocados no enseñan ninguna explosión.
   */
  readonly alTerminarCascada: (conOleadas: boolean) => void;
  /**
   * Empieza una repetición de la última cascada: cuenta en las repeticiones de la ronda y su tiempo, hasta
   * `alFinRepeticion`, no cuenta para la duración de la ronda. No toca nada más: ni el estado, ni la sesión, ni la guía.
   */
  readonly alRepetir: () => void;
  readonly alFinRepeticion: () => void;
  /** La persona abrió el panel de ayuda (tecla o botón); la apertura automática de la primera visita ya la cuenta `iniciar`. */
  readonly alAbrirAyuda: () => void;
  /**
   * Una tirada confirmada, con sus eventos y el estado del núcleo tras ella. En una partida la guarda (o borra el
   * guardado si la partida terminó con ella).
   */
  readonly alConfirmar: (eventos: readonly Evento[], estado: Estado) => void;
  /** La persona contestó al panel de la partida guardada: seguir con ella o empezar una nueva (que la borra). */
  readonly alRetomar: (eleccion: 'continuar' | 'nueva') => void;
  readonly alDeshacer: () => void;
  /** La ronda en curso terminó (tras su última cascada), con su estado final. */
  readonly alFinDeRonda: (estado: Estado) => void;
  /** El jugador pulsó continuar en un fin. */
  /** Continuar tras el fin de una ronda; al pasar a la siguiente ronda de una partida, con el poder elegido. */
  readonly alContinuar: (continuacion: Continuacion, poder?: IdPoder | null) => void;
  readonly alCopiar: () => Promise<void>;
  /** Los registros en memoria (todos los leídos más los de esta sesión), para las pruebas y la depuración. */
  readonly registros: () => readonly RegistroRonda[];
  /** La ronda que se juega ahora. */
  readonly actual: () => RondaJuego;
};

/**
 * Si la continuación corresponde a la ronda en curso: otra ronda solo en práctica, la siguiente solo tras ganar una
 * ronda de la partida que no es la última, y una partida nueva solo con la partida terminada (ganada o perdida).
 */
export function continuacionValida(continuacion: Continuacion, partida: EstadoPartida | null): boolean {
  switch (continuacion) {
    case 'otraRonda':
      return partida === null;
    case 'siguienteRonda':
      return partida?.fase === 'rondaGanada';
    case 'nuevaPartida':
    case 'desafioDiario':
      return partida !== null && partidaTerminada(partida);
    case 'revivir':
      return partida !== null && puedeRevivir(partida);
  }
}

/**
 * Crea el controlador con la primera ronda de los parámetros (una partida desde `?ronda=`, o práctica con `?lado=`).
 * Si esa ronda no se puede crear, devuelve el error sin tocar la escena. Nunca lanza.
 */
export function crearJuego({ parametros, sesion, almacen, entorno, escena }: OpcionesJuego): Resultado<Juego, ErrorConfig> {
  const { modo, jugador } = parametros;
  const primera = empezarJuego(modo, parametros.semilla);
  if (!primera.ok) return primera;

  // Registro local. Si lo guardado no se puede leer, la sesión sigue sin guardar (para no sobrescribirlo) y se avisa
  // una sola vez; las estadísticas en pantalla siguen.
  const preferencias = crearPreferencias(almacen);
  const leidos = leerRegistros(almacen);
  let registros: RegistroRonda[] = leidos.ok ? leidos.valor : [];
  const guardar = leidos.ok;
  let avisado = false;
  const avisar = (texto: string): void => {
    if (avisado) return;
    avisado = true;
    escena.mostrarMensaje(texto, false);
  };
  const persistir = (): void => {
    if (!guardar) return;
    const r = guardarRegistros(almacen, registros);
    if (r.ok) registros = r.valor;
    else avisar(describirError(r.error));
  };

  // Lo que se juega ahora vive en memoria. `numero` cuenta las rondas de la sesión y `numeroPartida` sus partidas,
  // desde 1 (0 en práctica, que no tiene partidas).
  let actual: RondaJuego = primera.valor;
  let numero = 1;
  let numeroPartida = actual.partida === null ? 0 : 1;
  const nuevoSeguimiento = (r: RondaJuego): Seguimiento =>
    seguimientoNuevo({ semilla: r.semilla, lado: r.ui.estado.config.lado, inicioMs: entorno.ahoraMs() });
  let seguimiento = nuevoSeguimiento(actual);

  // Partida guardada: solo en modo partida (la práctica no se guarda). Una que no se puede leer se borra y se avisa;
  // un almacén que falla solo se avisa. Si se puede retomar, `iniciar` la ofrece.
  let pendiente: PartidaGuardada | null = null;
  let avisoGuardado: string | null = null;
  /** Si ya se avisó de un fallo del almacén al guardar o al leer: una vez por sesión basta. */
  let guardadoFallido = false;
  const guardaPartidas = modo.tipo === 'partida';
  if (guardaPartidas) {
    const g = leerPartida(almacen);
    if (g.ok) pendiente = g.valor;
    else {
      avisoGuardado = describirError(g.error);
      if (g.error.tipo === 'GuardadoInvalido') borrarPartida(almacen);
      else guardadoFallido = true;
    }
  }
  const resultadoGuardado = (r: Resultado<void, ErrorGuardado>): void => {
    if (r.ok || guardadoFallido) return;
    guardadoFallido = true;
    escena.mostrarMensaje(describirError(r.error), false);
  };
  /**
   * Tras una tirada confirmada de una partida: si la ronda sigue, se guarda tal cual; si se ganó una ronda que no es la
   * última, se guarda la partida en `rondaGanada` (al retomar se empieza la siguiente); si la partida terminó, se borra.
   */
  const guardarTras = (estado: Estado): void => {
    const { partida } = actual;
    if (!guardaPartidas || partida === null || partida.fase !== 'jugando') return;
    const tras = estado.fase === 'colocando' ? partida : terminarRonda(partida, estado.fase);
    if (tras.fase === 'jugando' || tras.fase === 'rondaGanada') {
      resultadoGuardado(guardarPartida(almacen, { partida: tras, estado, seguimiento: seguimientoAGuardar(seguimiento, entorno.ahoraMs()) }));
    } else {
      resultadoGuardado(borrarPartida(almacen));
    }
  };
  /** Lo que se cuenta de la ronda que se retoma, para el panel. */
  const oferta = (r: RondaJuego): OfertaReanudar | null => {
    if (r.partida === null) return null;
    const { estado } = r.ui;
    return {
      ronda: r.partida.ronda,
      rondas: r.partida.rondas,
      lado: estado.config.lado,
      puntos: estado.puntos,
      meta: estado.config.meta,
      tiradasRestantes: estado.tiradasRestantes,
      tiradas: estado.config.tiradas,
    };
  };
  /** Si la ronda en curso ya cerró su registro (su fin se está mostrando). */
  let cerrada = false;
  /** Instante en que empezó la repetición en curso, o `null`. */
  let repitiendoDesde: number | null = null;

  /**
   * Cuenta una repetición o una apertura de la ayuda en la ronda en curso: en su seguimiento mientras se juega o, si su
   * registro ya está cerrado (en la pantalla de fin), en ese registro, que se vuelve a guardar.
   */
  const contar = (campo: 'repeticiones' | 'ayudaAbierta'): void => {
    if (!cerrada) {
      seguimiento = campo === 'repeticiones' ? seguirRepeticion(seguimiento) : seguirAyuda(seguimiento);
      return;
    }
    const ultima = registros.at(-1);
    if (ultima === undefined || ultima.sesion !== sesion || ultima.indice !== numero) return;
    registros = [...registros.slice(0, -1), { ...ultima, [campo]: ultima[campo] + 1 }];
    persistir();
  };

  /** Monedas y racha de la persona; las monedas ganadas en la última ronda terminada, para su fin. */
  let progreso: Progreso = leerProgreso(almacen);
  let ganadasRonda = 0;
  /** Cobra el premio de la racha si aún no se cobró hoy, y lo avisa. */
  const cobrarHoy = (): void => {
    const cobro = cobrarDia(progreso, entorno.fechaLocal());
    if (cobro.premio === null) return;
    progreso = cobro.progreso;
    guardarProgreso(almacen, progreso);
    escena.mostrarMensaje(TEXTOS.premioRacha(progreso.racha, cobro.premio, premioRacha(progreso.racha + 1)), false);
    escena.fijarSesion(infoSesion());
  };

  /** Mejor resultado del desafío diario en curso, tras su última ronda terminada. */
  let mejorDiario: MejorDiario | null = null;

  const infoSesion = (): InfoSesion => {
    const deLaSesion = registros.filter((r) => r.sesion === sesion);
    const resumen = resumenSesion(deLaSesion);
    const { partida } = actual;
    const { lado } = actual.ui.estado.config;
    if (partida === null) {
      return {
        banda: TEXTOS.bandaPractica(numero, resumen.ganadas, actual.semilla, lado, jugador),
        linea: describirSesion(resumen),
        resumen: null,
      };
    }
    const diario = partida.diario === undefined ? null : (mejorDiario?.fecha === partida.diario ? mejorDiario : leerMejorDiario(almacen, partida.diario));
    return {
      banda: TEXTOS.bandaPartida({
        jugador,
        partida: numeroPartida,
        ronda: partida.ronda,
        rondas: partida.rondas,
        lado,
        mejorRonda: resumen.mejorRonda,
        diario: partida.diario !== undefined,
      }),
      linea: `${
        partida.diario === undefined ? describirSesionPartidas(resumen, partida.rondas) : TEXTOS.lineaDiario(diario?.rondasSuperadas ?? 0, partida.rondas)
      } · ${TEXTOS.lineaMonedas(ganadasRonda, progreso.monedas, progreso.racha)}`,
      resumen: resumenPartida(deLaSesion.filter((r) => r.partida === numeroPartida)),
    };
  };

  const mostrar = (): void => {
    escena.fijarSesion(infoSesion());
    escena.mostrarRonda({ ui: actual.ui, partida: actual.partida });
  };

  return {
    ok: true,
    valor: {
      iniciar: () => {
        const retomada = pendiente === null ? null : retomarPartida(pendiente, entorno.ahoraMs());
        if (retomada !== null && retomada.ok) {
          // Se muestra la ronda guardada, tapada por el panel que ofrece seguir con ella o empezar otra.
          actual = retomada.valor.ronda;
          seguimiento = retomada.valor.seguimiento;
          mostrar();
          const o = oferta(actual);
          cobrarHoy();
          if (o !== null) escena.ofrecerReanudar(o);
          if (!leidos.ok) avisar(describirError(leidos.error));
          return;
        }
        if (retomada !== null) {
          // La ronda guardada no se puede crear (no debería pasar con un guardado válido): se descarta.
          pendiente = null;
          borrarPartida(almacen);
        }
        mostrar();
        if (avisoGuardado !== null) escena.mostrarMensaje(avisoGuardado, false);
        cobrarHoy();
        if (!leidos.ok) avisar(describirError(leidos.error));
      },
      pistaInicio: (entrada) => {
        // En lugar de abrir la ayuda la primera vez, las primeras tiradas de una partida llevan una pista en contexto.
        const n = preferencias.cascadasVistas();
        const pista = TEXTOS.pistasInicio[n];
        if (parametros.guia === false || actual.partida === null || actual.ui.estado.config.horda === undefined || pista === undefined) return null;
        return pista(actual.ui.estado.config.umbral, entrada === 'tactil');
      },
      guiaActiva: () => guiaActiva(parametros.guia, preferencias.cascadasVistas()),
      alTerminarCascada: (conOleadas) => {
        if (conOleadas) preferencias.contarCascada();
      },
      alRepetir: () => {
        repitiendoDesde = entorno.ahoraMs();
        contar('repeticiones');
      },
      alFinRepeticion: () => {
        if (repitiendoDesde === null) return;
        // Si la ronda sigue en juego, el tiempo de la repetición no cuenta para su duración.
        if (!cerrada) seguimiento = excluirTiempo(seguimiento, entorno.ahoraMs() - repitiendoDesde);
        repitiendoDesde = null;
      },
      alAbrirAyuda: () => {
        contar('ayudaAbierta');
      },
      alConfirmar: (eventos, estado) => {
        seguimiento = seguirConfirmacion(seguimiento, eventos);
        guardarTras(estado);
      },
      alRetomar: (eleccion) => {
        const guardada = pendiente;
        if (guardada === null) return;
        pendiente = null;
        if (eleccion === 'continuar') {
          // La URL pasa a llevar la semilla de la partida retomada, para que recargar la identifique.
          entorno.cambiarSemilla(guardada.partida.semilla);
          return;
        }
        // Una partida nueva, como «Nueva partida» al terminar una: con semilla nueva (la de la URL puede ser la de la
        // guardada) y la URL actualizada.
        resultadoGuardado(borrarPartida(almacen));
        const semillaNueva = entorno.semillaAleatoria();
        const nueva = empezarJuego(modo, semillaNueva);
        if (!nueva.ok) {
          escena.mostrarMensaje(TEXTOS.configuracionInvalida(nueva.error.campo, nueva.error.motivo));
          return;
        }
        entorno.cambiarSemilla(semillaNueva);
        actual = nueva.valor;
        seguimiento = nuevoSeguimiento(actual);
        mostrar();
      },
      alDeshacer: () => {
        seguimiento = seguirDeshacer(seguimiento);
      },
      alFinDeRonda: (estado) => {
        const { partida } = actual;
        const registro = cerrarRegistro(seguimiento, estado, {
          sesion,
          jugador,
          indice: numero,
          finMs: entorno.ahoraMs(),
          fecha: entorno.fechaIso(),
          contexto: partida === null ? { modo: 'practica' } : { modo: 'partida', partida: numeroPartida, ronda: partida.ronda },
        });
        if (registro === null) return;
        cerrada = true;
        registros = [...registros, registro];
        persistir();
        // La partida avanza con el resultado: rondaGanada (se puede seguir), ganada o perdida.
        if (partida !== null) {
          const tras = terminarRonda(partida, registro.resultado);
          actual = { ...actual, partida: tras };
          ganadasRonda = monedasDeRonda(estado.avalancha?.derrotados ?? 0, registro.resultado === 'ganada', tras.fase === 'ganada');
          progreso = { ...progreso, monedas: progreso.monedas + ganadasRonda };
          guardarProgreso(almacen, progreso);
          // En el desafío diario, cada ronda ganada o la partida perdida actualizan el mejor resultado del día.
          if (tras.diario !== undefined) {
            const superadas = tras.fase === 'perdida' ? tras.ronda - 1 : tras.ronda;
            mejorDiario = anotarDiario(almacen, tras.diario, superadas);
          }
        }
        escena.fijarSesion(infoSesion());
      },
      alCopiar: async () => {
        const total = registros.length;
        const r = await entorno.copiar(aCsv(registros));
        escena.mostrarMensaje(r.ok ? TEXTOS.registroCopiado(total) : TEXTOS.copiaFallida(describirError(r.error)), !r.ok);
      },
      // Continuar: la ronda siguiente de la partida, con la misma semilla de partida; u otra ronda suelta (práctica) o
      // una partida nueva, con semilla nueva y la URL actualizada. Una continuación que no corresponde a la ronda en
      // curso (por ejemplo, la siguiente ronda de una partida que no se ha ganado) no hace nada.
      alContinuar: (continuacion, poder = null) => {
        const { partida } = actual;
        let siguiente: Resultado<RondaJuego, ErrorConfig>;
        let semillaNueva: number | null = null;
        if (!continuacionValida(continuacion, partida)) return;
        if (continuacion === 'siguienteRonda' && partida !== null) {
          siguiente = rondaJuegoDePartida(siguienteRonda(partida, poder));
        } else if (continuacion === 'revivir' && partida !== null) {
          siguiente = rondaJuegoDePartida(revivir(partida));
        } else if (continuacion === 'desafioDiario') {
          // La partida del día, desde la ronda 1, igual para todos; la URL no cambia (su semilla no es la de la URL).
          const fecha = entorno.fechaLocal();
          const p = crearPartida(semillaDiaria(fecha));
          siguiente = p.ok
            ? rondaJuegoDePartida({ ...p.valor, diario: fecha })
            : { ok: false, error: { campo: 'ronda', motivo: `debe ser un entero de 1 a ${p.error.rondas}` } };
        } else {
          semillaNueva = entorno.semillaAleatoria();
          siguiente = empezarJuego(modo, semillaNueva);
        }
        if (!siguiente.ok) {
          escena.mostrarMensaje(TEXTOS.configuracionInvalida(siguiente.error.campo, siguiente.error.motivo));
          return;
        }
        // La ronda que acaba de terminar es la última registrada: el jugador pulsó continuar.
        const ultima = registros.at(-1);
        if (ultima !== undefined && ultima.sesion === sesion && ultima.indice === numero) {
          registros = [...registros.slice(0, -1), marcarPidioOtra(ultima)];
          persistir();
        }
        if (continuacion === 'nuevaPartida' || continuacion === 'desafioDiario') numeroPartida++;
        if (semillaNueva !== null) entorno.cambiarSemilla(semillaNueva);
        actual = siguiente.valor;
        ganadasRonda = 0;
        numero++;
        cerrada = false;
        seguimiento = nuevoSeguimiento(actual);
        mostrar();
      },
      registros: () => registros,
      actual: () => actual,
    },
  };
}
