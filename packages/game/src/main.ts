// Punto de entrada del cliente: lee la URL, empieza una partida (o el modo práctica) y muestra su ronda, lista para
// colocar granos; al continuar, crea la ronda siguiente, otra ronda suelta o una partida nueva sin recargar la página.
// Lleva el registro local de las rondas. La partida vive en memoria: recargar empieza una nueva.
import { guardarRegistros, leerRegistros } from './almacenamiento.ts';
import type { Almacen } from './almacenamiento.ts';
import { aCsv, copiarAlPortapapeles } from './exportacion.ts';
import type { ErrorConfig, Resultado } from '@pila/core';
import { leerParametros, semillaAleatoria, temblorActivo, urlConSemilla } from './parametros.ts';
import { resumenPartida, siguienteRonda, terminarRonda } from './partida.ts';
import { cerrarRegistro, idSesion, marcarPidioOtra, seguimientoNuevo, seguirConfirmacion, seguirDeshacer } from './registro.ts';
import type { RegistroRonda } from './registro.ts';
import { crearEscena } from './render.ts';
import type { InfoSesion } from './render.ts';
import { empezarJuego, rondaJuegoDePartida } from './rondas.ts';
import type { RondaJuego } from './rondas.ts';
import { resumenSesion } from './sesion.ts';
import { TEMA } from './tema.ts';
import { TEXTOS, describirError, describirSesion, describirSesionPartidas } from './textos.ts';

/** Muestra un error legible en lugar del juego. */
function mostrarError(titulo: string, lineas: readonly string[]): void {
  const caja = document.createElement('div');
  caja.setAttribute('role', 'alert');
  Object.assign(caja.style, {
    color: `#${TEMA.colores.error.toString(16).padStart(6, '0')}`,
    fontFamily: TEMA.tipografia.familia,
    fontSize: '18px',
    lineHeight: '1.5',
    maxWidth: '40em',
    margin: '15vh auto',
    padding: '0 16px',
  });
  const cabecera = document.createElement('h1');
  cabecera.textContent = titulo;
  cabecera.style.fontSize = '22px';
  caja.appendChild(cabecera);
  for (const linea of lineas) {
    const p = document.createElement('p');
    p.textContent = linea;
    caja.appendChild(p);
  }
  document.body.appendChild(caja);
}

/**
 * `localStorage` como `Almacen`. El acceso va dentro de cada llamada, así que un navegador que lo bloquee lanza dentro
 * de `getItem` o `setItem`, donde `leerRegistros` y `guardarRegistros` lo convierten en un error.
 */
const almacenNavegador: Almacen = {
  getItem: (clave) => window.localStorage.getItem(clave),
  setItem: (clave, valor) => window.localStorage.setItem(clave, valor),
};


async function arrancar(): Promise<void> {
  const parametros = leerParametros(window.location.search, semillaAleatoria);
  if (!parametros.ok) {
    mostrarError(
      TEXTOS.errorInicio,
      parametros.errores.map((e) => e.mensaje),
    );
    return;
  }
  const { semilla, modo, ritmo, jugador, temblor } = parametros.valor;
  const primera = empezarJuego(modo, semilla);
  if (!primera.ok) {
    mostrarError(TEXTOS.errorInicio, [TEXTOS.configuracionInvalida(primera.error.campo, primera.error.motivo)]);
    return;
  }

  // Registro local: solo en este navegador, nunca sale del dispositivo. Si lo guardado no se puede leer, la sesión
  // sigue sin guardar (para no sobrescribirlo) y se avisa una sola vez; las estadísticas en pantalla siguen.
  const sesion = idSesion(semillaAleatoria());
  const leidos = leerRegistros(almacenNavegador);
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
    const r = guardarRegistros(almacenNavegador, registros);
    if (r.ok) registros = r.valor;
    else avisar(describirError(r.error));
  };

  // Lo que se juega ahora vive en memoria: recargar la página empieza una partida nueva. `numero` cuenta las rondas
  // de la sesión y `numeroPartida` sus partidas, desde 1 (0 en práctica, que no tiene partidas).
  let actual: RondaJuego = primera.valor;
  let numero = 1;
  let numeroPartida = actual.partida === null ? 0 : 1;
  let seguimiento = seguimientoNuevo({ semilla: actual.semilla, lado: actual.ui.estado.config.lado, inicioMs: Date.now() });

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
    return {
      banda: TEXTOS.bandaPartida({ jugador, partida: numeroPartida, ronda: partida.ronda, rondas: partida.rondas, lado, mejorRonda: resumen.mejorRonda }),
      linea: describirSesionPartidas(resumen, partida.rondas),
      resumen: resumenPartida(deLaSesion.filter((r) => r.partida === numeroPartida)),
    };
  };

  /** Sustituye la semilla de la URL sin recargar la página. */
  const cambiarUrl = (nueva: number): void => {
    const { pathname, search, hash } = window.location;
    window.history.replaceState(null, '', `${pathname}${urlConSemilla(search, nueva)}${hash}`);
  };

  const contenedor = document.getElementById('juego') ?? document.body;
  const escena = await crearEscena(contenedor, {
    ritmo,
    // El temblor se apaga con ?temblor=0 o si el sistema pide reducir el movimiento.
    temblor: temblorActivo(temblor, window.matchMedia('(prefers-reduced-motion: reduce)').matches),
    alConfirmar: (eventos) => {
      seguimiento = seguirConfirmacion(seguimiento, eventos);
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
        finMs: Date.now(),
        fecha: new Date().toISOString(),
        contexto: partida === null ? { modo: 'practica' } : { modo: 'partida', partida: numeroPartida, ronda: partida.ronda },
      });
      if (registro === null) return;
      registros = [...registros, registro];
      persistir();
      if (partida !== null) actual = { ...actual, partida: terminarRonda(partida, registro.resultado) };
      escena.fijarSesion(infoSesion());
    },
    alCopiar: () => {
      const total = registros.length;
      void copiarAlPortapapeles(aCsv(registros), navigator).then((r) => {
        escena.mostrarMensaje(r.ok ? TEXTOS.registroCopiado(total) : TEXTOS.copiaFallida(describirError(r.error)), !r.ok);
      });
    },
    // Continuar: la ronda siguiente de la partida, con la misma semilla de partida; u otra ronda suelta (práctica) o
    // una partida nueva, con semilla nueva y la URL actualizada sin recargar. El ritmo lo conserva la escena.
    alContinuar: (continuacion) => {
      let siguiente: Resultado<RondaJuego, ErrorConfig>;
      let semillaNueva: number | null = null;
      if (continuacion === 'siguienteRonda') {
        if (actual.partida === null) return;
        siguiente = rondaJuegoDePartida(siguienteRonda(actual.partida));
      } else {
        semillaNueva = semillaAleatoria();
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
      if (continuacion === 'nuevaPartida') numeroPartida++;
      if (semillaNueva !== null) cambiarUrl(semillaNueva);
      actual = siguiente.valor;
      numero++;
      seguimiento = seguimientoNuevo({ semilla: actual.semilla, lado: actual.ui.estado.config.lado, inicioMs: Date.now() });
      escena.fijarSesion(infoSesion());
      escena.mostrarRonda({ ui: actual.ui, partida: actual.partida });
    },
  });
  escena.fijarSesion(infoSesion());
  escena.mostrarRonda({ ui: actual.ui, partida: actual.partida });
  if (!leidos.ok) avisar(describirError(leidos.error));
}

void arrancar();
