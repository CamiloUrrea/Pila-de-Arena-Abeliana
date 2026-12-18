// Punto de entrada del cliente: pegamento delgado. Lee la URL, crea el controlador del juego (`juego.ts`, que decide
// qué pasa al terminar cada ronda y al continuar, y lleva el registro local) y lo conecta con la escena de PixiJS
// (`render.ts`), el almacenamiento del navegador, el portapapeles, la URL y el reloj. La partida se guarda tras cada
// tirada (`guardado.ts`): al volver a abrir el juego se ofrece continuarla.
import type { Almacen } from './almacenamiento.ts';
import { copiarAlPortapapeles } from './exportacion.ts';
import { crearJuego } from './juego.ts';
import { arrancarDuelo } from './modoDuelo.ts';
import { arrancarHeroe } from './modoHeroe.ts';
import type { EscenaJuego } from './juego.ts';
import { fechaDiaria } from './diario.ts';
import { leerParametros, semillaAleatoria, temblorActivo, urlConSemilla } from './parametros.ts';
import { idSesion } from './registro.ts';
import { crearEscena } from './render.ts';
import type { Escena } from './render.ts';
import { TEMA } from './tema.ts';
import { TEXTOS } from './textos.ts';
import { crearSonido } from './sonido.ts';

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
  removeItem: (clave) => window.localStorage.removeItem(clave),
};

async function arrancar(): Promise<void> {
  // Prototipo del modo Héroe: `?modo=heroe` abre su propia escena, sin el resto del juego.
  if (new URLSearchParams(window.location.search).get('modo') === 'heroe') {
    const sonido = crearSonido(window);
    sonido.silenciar(new URLSearchParams(window.location.search).get('sonido') === '0');
    await arrancarHeroe(document.getElementById('juego') ?? document.body, sonido, semillaAleatoria());
    return;
  }
  // Modo Duelo: `?modo=duelo`, tú contra cinco rivales por la arena.
  if (new URLSearchParams(window.location.search).get('modo') === 'duelo') {
    const sonido = crearSonido(window);
    sonido.silenciar(new URLSearchParams(window.location.search).get('sonido') === '0');
    await arrancarDuelo(document.getElementById('juego') ?? document.body, sonido, almacenNavegador, semillaAleatoria());
    return;
  }
  const parametros = leerParametros(window.location.search, semillaAleatoria);
  if (!parametros.ok) {
    mostrarError(
      TEXTOS.errorInicio,
      parametros.errores.map((e) => e.mensaje),
    );
    return;
  }

  // El controlador habla con la escena por esta interfaz mínima; la escena de verdad se crea después, porque necesita
  // los avisos del controlador. Hasta entonces el controlador no llama a la escena.
  const conectada: { escena?: Escena } = {};
  const puente: EscenaJuego = {
    mostrarRonda: (ronda) => conectada.escena?.mostrarRonda(ronda),
    fijarSesion: (info) => conectada.escena?.fijarSesion(info),
    mostrarMensaje: (texto, error) => conectada.escena?.mostrarMensaje(texto, error),
    abrirAyuda: () => conectada.escena?.abrirAyuda(),
    ofrecerReanudar: (oferta) => conectada.escena?.ofrecerReanudar(oferta),
  };
  const juego = crearJuego({
    parametros: parametros.valor,
    sesion: idSesion(semillaAleatoria()),
    almacen: almacenNavegador,
    escena: puente,
    entorno: {
      ahoraMs: () => Date.now(),
      fechaIso: () => new Date().toISOString(),
      fechaLocal: () => {
        const hoy = new Date();
        return fechaDiaria(hoy.getFullYear(), hoy.getMonth() + 1, hoy.getDate());
      },
      semillaAleatoria,
      cambiarSemilla: (semilla) => {
        const { pathname, search, hash } = window.location;
        window.history.replaceState(null, '', `${pathname}${urlConSemilla(search, semilla)}${hash}`);
      },
      copiar: (texto) => copiarAlPortapapeles(texto, navigator),
    },
  });
  if (!juego.ok) {
    mostrarError(TEXTOS.errorInicio, [TEXTOS.configuracionInvalida(juego.error.campo, juego.error.motivo)]);
    return;
  }

  const { ritmo, temblor } = parametros.valor;
  const j = juego.valor;
  const sonido = crearSonido(window);
  // «?sonido=0» lo silencia; el botón ♪ o la M lo activan o silencian, y la elección se recuerda.
  const CLAVE_SONIDO = 'pila.sonido';
  const leerSilencio = (): boolean => {
    try {
      return window.localStorage.getItem(CLAVE_SONIDO) === 'no';
    } catch {
      return false;
    }
  };
  const alternarSonido = (): void => {
    sonido.silenciar(!sonido.silenciado());
    try {
      window.localStorage.setItem(CLAVE_SONIDO, sonido.silenciado() ? 'no' : 'si');
    } catch {
      // Sin almacenamiento, la elección dura la sesión.
    }
  };
  sonido.silenciar(new URLSearchParams(window.location.search).get('sonido') === '0' || leerSilencio());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') alternarSonido();
  });
  conectada.escena = await crearEscena(document.getElementById('juego') ?? document.body, {
    ritmo,
    // El temblor se apaga con ?temblor=0 o si el sistema pide reducir el movimiento.
    temblor: temblorActivo(temblor, window.matchMedia('(prefers-reduced-motion: reduce)').matches),
    // Con una pantalla táctil como puntero principal, se empieza con las pistas de toques.
    tactil: window.matchMedia('(pointer: coarse)').matches,
    alConfirmar: j.alConfirmar,
    alRetomar: j.alRetomar,
    alDeshacer: j.alDeshacer,
    alFinDeRonda: (estado) => {
      sonido.fin(estado.fase === 'ganada');
      j.alFinDeRonda(estado);
    },
    alSenal: (senal) => sonido.tocar(senal),
    alColocar: () => sonido.colocar(),
    alPulso: (fuerte, fiebre) => sonido.pulso(fuerte, fiebre),
    alNota: (n) => sonido.nota(n),
    sonido: { silenciado: sonido.silenciado, alternar: alternarSonido },
    alContinuar: j.alContinuar,
    alCopiar: () => void j.alCopiar(),
    guiaActiva: j.guiaActiva,
    pistaInicio: j.pistaInicio,
    alTerminarCascada: j.alTerminarCascada,
    alRepetir: j.alRepetir,
    alFinRepeticion: j.alFinRepeticion,
    alAbrirAyuda: j.alAbrirAyuda,
  });
  j.iniciar();
}

void arrancar();
