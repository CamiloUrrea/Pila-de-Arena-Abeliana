// Aspecto provisional del cliente: todos los colores, proporciones y tipografía están aquí. El arte definitivo
// sustituirá estos valores sin tocar la lógica de presentación.
import type { TipoGrano } from '@pila/core';

/** Aspecto de una ficha de la mano según su tipo de grano. */
export type AspectoFicha = {
  readonly forma: 'circulo' | 'estrella';
  readonly color: number;
  /** Tamaño como fracción del radio del hueco de la ficha (como mucho 1, para dejar sitio al anillo). */
  readonly escala: number;
  /** Puntos de grano dibujados dentro de la ficha, con `colores.grano`. */
  readonly puntos: number;
};

/** Colores de un estado de un botón de la banda inferior. */
export type AspectoBoton = { readonly fondo: number; readonly texto: number };

/** Curvas de aceleración disponibles para los granos en vuelo (ver `aplicarCurva` en `cascada.ts`). */
export type Curva = 'lineal' | 'entradaSalidaCuadratica' | 'entradaSalidaCubica';

/**
 * Disposición adaptable: casi todo se mide en «toques», el lado mínimo de un objetivo táctil. Con una ventana de al menos
 * `ventanaMinima` (en vertical, `corto × largo`; en horizontal, al revés) el toque no baja de `toqueMinimo` px y el texto
 * de `textoMinimo` px; en ventanas más pequeñas todo se reduce en proporción.
 */
export type ParametrosDisposicion = {
  readonly toqueMinimo: number;
  readonly textoMinimo: number;
  readonly ventanaMinima: { readonly corto: number; readonly largo: number };
  /** El toque crece con la ventana: como mínimo esta fracción del menor de sus lados. */
  readonly toquePorLado: number;
  /** El texto crece con el toque: como mínimo esta fracción de él. */
  readonly textoPorToque: number;
  /** Margen exterior y hueco entre piezas, en toques. */
  readonly margen: number;
  readonly hueco: number;
  /** Ancho medio de un carácter y alto de una línea, como fracción del tamaño de letra (para estimar el texto). */
  readonly anchoCaracter: number;
  readonly interlineado: number;
  /** En horizontal: ancho mínimo del panel de la mano, en toques. */
  readonly panelMinimo: number;
  /**
   * En horizontal: espacio libre a cada lado del tablero, como fracción de su lado, para que los puntos viajeros que
   * nacen en el borde no lleguen al panel de la mano.
   */
  readonly holguraTablero: number;
  /** Radio máximo de una ficha de la mano, en toques. */
  readonly radioFicha: number;
  /** Ancho del botón de ritmo y de la zona de las tiradas, en toques. */
  readonly anchoRitmo: number;
  readonly anchoTiradas: number;
  /** Alto de la fila del medidor, en toques. */
  readonly altoMedidor: number;
  /** Ancho máximo de un botón de la mano, en toques. */
  readonly anchoBotonMaximo: number;
};

export type Tema = {
  readonly colores: {
    readonly fondo: number;
    /** Color de una celda estable según su carga: índice 0 a 3. Una carga mayor usa el último. */
    readonly carga: readonly number[];
    /** Color de una celda con `umbral` granos o más. */
    readonly inestable: number;
    /** Puntos de grano y número de respaldo, sobre cualquier celda con color. */
    readonly grano: number;
    /** Texto de la banda superior y de la descripción del grano. */
    readonly texto: number;
    /**
     * Contorno de los puntos fantasma sobre la celda vacía, donde `grano` casi no se distinguiría. Sobre las
     * demás celdas los fantasmas usan `grano`.
     */
    readonly fantasmaSobreVacia: number;
    /**
     * Mensajes de error: el de la línea de información tras una acción imposible y el que se pinta con el DOM
     * cuando la ronda no puede empezar.
     */
    readonly error: number;
  };
  readonly disposicion: ParametrosDisposicion;
  readonly proporciones: {
    /** Hueco entre celdas, como fracción del lado de una celda. */
    readonly huecoCelda: number;
    /** Radio de las esquinas, como fracción del lado de una celda. */
    readonly radioCelda: number;
    /** Tamaño del número de respaldo (10 granos o más), como fracción del lado de una celda. */
    readonly textoCelda: number;
  };
  /**
   * Puntos de grano, en fracciones del lado de la celda y medidos desde su centro. Con el desplazamiento y el radio
   * deben caber sin tocarse en la cuadrícula de 3×3: `desplazamiento >= 2 * radio` y `desplazamiento + radio <= 0.5`.
   */
  readonly granos: {
    /** Distancia del centro a cada fila o columna exterior de la disposición tipo dado. */
    readonly desplazamiento: number;
    readonly radio: number;
    /** Grosor del contorno de un punto fantasma (previsto), como fracción de su radio. */
    readonly grosorFantasma: number;
    /**
     * Fantasmas de la colocación candidata (la del puntero), más tenues que los de las colocaciones hechas: un
     * contorno más fino y con esta opacidad. El contorno de inestable prevista no se atenúa: es un aviso.
     */
    readonly candidata: { readonly grosor: number; readonly alfa: number };
  };
  /**
   * Contorno de una celda que la vista previa vuelve inestable: un trazo exterior y un filete interior. Con dos
   * colores, uno claro y otro oscuro, el contorno se distingue sobre el fondo y sobre cualquier celda.
   */
  readonly contornoPrevisto: {
    readonly exterior: number;
    readonly interior: number;
    /** Grosor de cada trazo, como fracción del lado de la celda. */
    readonly grosor: number;
  };
  /** Aspecto de la mano y de sus botones; su disposición la da `disponerMano`. */
  readonly mano: {
    /** Hueco entre fichas, como fracción del diámetro de una ficha. */
    readonly hueco: number;
    /** Radio de las esquinas de un botón, como fracción de su alto. */
    readonly radioBoton: number;
    /** Tamaño máximo del texto de un botón, como fracción de su alto (también se limita por su ancho). */
    readonly textoBoton: number;
    /** Opacidad de fichas y botones mientras la interacción está bloqueada (cascada en curso o ronda terminada). */
    readonly alfaBloqueada: number;
  };
  readonly fichas: {
    readonly tipos: Readonly<Record<TipoGrano, AspectoFicha>>;
    /** Opacidad de una ficha ya colocada en el tablero. */
    readonly alfaColocada: number;
    /** Tamaño de la ficha que se arrastra desde la mano, relativo a su hueco (algo mayor, para que se note en la mano). */
    readonly escalaArrastre: number;
    /** Anillo de la ficha seleccionada; el grosor es fracción del radio del hueco. */
    readonly anillo: { readonly color: number; readonly grosor: number };
    /** Estrella: número de puntas y radio interior como fracción del exterior. */
    readonly estrella: { readonly puntas: number; readonly radioInterior: number };
  };
  /**
   * Relleno que avanza sobre el botón Confirmar durante la cuenta atrás de la confirmación automática: color y opacidad
   * (oscuro y translúcido, para que el texto del botón se siga leyendo).
   */
  readonly autoconfirmar: { readonly color: number; readonly alfa: number };
  /** Deshacer, el botón secundario. */
  readonly boton: { readonly activo: AspectoBoton; readonly desactivado: AspectoBoton };
  /** Confirmar, el botón primario. */
  readonly botonPrimario: { readonly activo: AspectoBoton; readonly desactivado: AspectoBoton };
  /** Animación de la cascada de una tirada (ver `cascada.ts`). */
  readonly animacion: {
    /**
     * Duración del paso de adición al ritmo 1, en milisegundos. Los tiempos de las oleadas (anticipación, derrumbes,
     * vuelo, pausas y presupuesto) están en `CASCADA`, en `parametros.ts`.
     */
    readonly duraciones: { readonly adicion: number };
    /** Curva de aceleración de los granos en vuelo. */
    readonly curva: Curva;
    /**
     * Pulsos de intensidad de la anticipación de una oleada, y opacidad máxima del parpadeo (en el color de
     * inestable), que usan también las celdas que alcanzan el umbral durante la cascada.
     */
    readonly pulsosAlerta: number;
    readonly opacidadAlerta: number;
    /** Destello de la celda que se derrumba: color y opacidad al empezar el pulso de impacto (baja hasta 0). */
    readonly destelloImpacto: { readonly color: number; readonly opacidad: number };
    /**
     * Estallido de cada derrumbe: una onda que se abre desde la celda y chispas que salen disparadas. Las medidas van
     * en lados de celda; el color de las chispas cambia con la oleada (la última del arreglo vale para las siguientes).
     */
    readonly estallido: {
      readonly onda: { readonly color: number; readonly radioMaximo: number; readonly grosor: number; readonly opacidad: number };
      readonly chispas: {
        readonly colores: readonly number[];
        readonly base: number;
        readonly porOleada: number;
        readonly maximo: number;
        readonly distancia: number;
        readonly radio: number;
      };
      /** Texto de cadena grande en el centro del tablero desde esta oleada; su tamaño en lados de celda. */
      readonly cadena: { readonly desdeOleada: number; readonly tamano: number; readonly color: number; readonly contorno: number };
    };
    /** Distancia que recorre un grano que sale del tablero, en lados de celda desde el centro de su origen. */
    readonly distanciaFuera: number;
    /** Último tramo del vuelo, como fracción de su duración, en el que se desvanece un grano que sale del tablero. */
    readonly tramoDesvanecer: number;
    /** Aumento máximo de tamaño de una celda que recibe granos en el paso de adición. */
    readonly escalaAparicion: number;
    /** Granos en vuelo: radio en fracción del lado de la celda, relleno claro y contorno oscuro (fracción del radio). */
    readonly granoVuelo: {
      readonly radio: number;
      readonly relleno: number;
      readonly contorno: number;
      readonly grosorContorno: number;
    };
    /**
     * Aceleración progresiva: todos los tiempos de la oleada `k` (los de `CASCADA`) se multiplican por
     * `max(minimo, razon^(k − 1))`. La adición no se acelera.
     */
    readonly aceleracion: { readonly razon: number; readonly minimo: number };
    /** Puntos viajeros: uno por derrumbe con granos que salen, del tablero al medidor (ver `trayectoPunto`). */
    readonly popups: {
      readonly relleno: number;
      readonly contorno: number;
      /** Grosor del contorno, como fracción del tamaño del texto. */
      readonly grosorContorno: number;
      /** Tamaño del texto, como fracción del lado de la celda (antes de la escala por oleada). */
      readonly tamano: number;
      /** Escala por oleada: `min(escalaMaxima, 1 + crecimientoPorOleada × (k − 1))`. */
      readonly crecimientoPorOleada: number;
      readonly escalaMaxima: number;
      /** Tamaño de letra de un punto viajero al llegar al medidor, como fracción del alto de la barra. */
      readonly tamanoLlegada: number;
    };
  };
  /** Banda superior: la etiqueta de cadena y el ritmo. Su disposición la da `disponerIndicadores`. */
  readonly bandaSuperior: {
    readonly etiqueta: {
      /** Tamaño del texto, como fracción del alto de su rectángulo (ver `disponerIndicadores`). */
      readonly tamano: number;
      readonly color: number;
      /** Color del multiplicador, resaltado. */
      readonly resaltado: number;
    };
    /** Tamaño como fracción del alto de su rectángulo, y color. */
    readonly ritmo: { readonly tamano: number; readonly color: number };
  };
  /** Indicadores de la ronda: medidor de desborde, tiradas, mazo y celdas cargadas. */
  readonly indicadores: {
    readonly medidor: {
      /** Fondo de la barra. */
      readonly barra: number;
      /** Relleno por tramos: menos de la mitad, de la mitad a la meta, y meta alcanzada. */
      readonly relleno: { readonly bajo: number; readonly medio: number; readonly lleno: number };
      /** Texto «P / M», fuera de la barra. */
      readonly texto: number;
      /** Constante de tiempo del suavizado del relleno, en milisegundos al ritmo 1. */
      readonly constanteMs: number;
    };
    /** Fichas de tiradas: llenas las que quedan; vacías (solo contorno) las gastadas. */
    readonly tiradas: { readonly llena: number; readonly vacia: number; readonly grosorVacia: number };
    readonly mazo: { readonly texto: number };
    /**
     * Contorno de las celdas a un grano de caer, por fuera de la celda (en el hueco): color, grosor como fracción
     * del hueco entre celdas, y opacidad que pulsa entre `alfaMinima` y `alfaMaxima` con el período dado.
     */
    readonly cargada: {
      readonly color: number;
      readonly grosor: number;
      readonly periodoMs: number;
      readonly alfaMinima: number;
      readonly alfaMaxima: number;
    };
  };
  /** Fin de ronda: un velo sobre el tablero con el resultado y el botón «Otra ronda» (primario, `botonPrimario`). */
  readonly finDeRonda: {
    readonly velo: { readonly color: number; readonly opacidad: number };
    readonly titulo: { readonly ganada: number; readonly perdida: number };
    readonly texto: number;
    /** Texto secundario: las estadísticas de la sesión y la pista de copiar. */
    readonly secundario: number;
  };
  /**
   * Panel «Cómo se juega» (sobre el mismo velo que el fin de ronda), botón «?» de la esquina y línea de la narración
   * guiada de las primeras cascadas.
   */
  readonly ayuda: {
    readonly titulo: number;
    readonly texto: number;
    /** La pista de cierre. */
    readonly cierre: number;
    /** El botón «?»: discreto, del color de la celda vacía, con el signo claro. */
    readonly boton: AspectoBoton;
    /** La frase de la narración guiada, bajo la mano. */
    readonly narracion: number;
  };
  /** Enemigos del modo Avalancha: cuerpo por tipo, ojos, vida, destello al recibir un golpe y aviso de peligro. */
  /** El compás: colores de las notas y de la barra de fiebre, y lo que tarda una nota en desvanecerse. */
  readonly ritmo: {
    readonly perfecto: number;
    readonly bien: number;
    readonly carga: number;
    readonly fiebre: number;
    readonly fondoBarra: number;
    readonly notaMs: number;
  };
  readonly enemigos: {
    readonly tipos: Readonly<Record<'escarabajo' | 'caparazon' | 'avispa', { readonly cuerpo: number; readonly borde: number }>>;
    /** Tamaño del cuerpo, en fracción del lado de la celda. */
    readonly escala: number;
    readonly ojos: { readonly blanco: number; readonly pupila: number };
    readonly vida: { readonly llena: number; readonly vacia: number };
    readonly golpe: number;
    /** Color del aviso de los enemigos de la fila de abajo, que escapan en la próxima tirada si avanzan. */
    readonly peligro: number;
    readonly periodoPeligroMs: number;
  };
  readonly tipografia: {
    /** Fuente del sistema. */
    readonly familia: string;
    /** Peso del número de respaldo de una celda. */
    readonly pesoCarga: 'normal' | 'bold';
    /** Peso del texto de la banda superior. */
    readonly pesoInformacion: 'normal' | 'bold';
  };
};

export const TEMA: Tema = {
  colores: {
    fondo: 0x0a0420,
    // Vacía, cian, amarillo eléctrico y rosa intenso. La vacía es #22144D y no #1A0F3D: así se distingue del fondo.
    carga: [0x22144d, 0x00e5ff, 0xffe600, 0xff2e93],
    inestable: 0xff3d00,
    grano: 0x0a0420,
    texto: 0xf5f0ff,
    fantasmaSobreVacia: 0xf5f0ff,
    error: 0xf1a08a,
  },
  disposicion: {
    toqueMinimo: 44,
    textoMinimo: 14,
    ventanaMinima: { corto: 320, largo: 480 },
    toquePorLado: 0.075,
    textoPorToque: 0.32,
    margen: 0.25,
    hueco: 0.15,
    anchoCaracter: 0.6,
    interlineado: 1.3,
    panelMinimo: 6.8,
    holguraTablero: 0.2,
    radioFicha: 0.575,
    anchoRitmo: 2.4,
    anchoTiradas: 2.2,
    altoMedidor: 0.6,
    anchoBotonMaximo: 4,
  },
  proporciones: {
    huecoCelda: 0.08,
    radioCelda: 0.14,
    textoCelda: 0.42,
  },
  granos: { desplazamiento: 0.25, radio: 0.085, grosorFantasma: 0.3, candidata: { grosor: 0.2, alfa: 0.65 } },
  contornoPrevisto: { exterior: 0xff3d00, interior: 0x0a0420, grosor: 0.045 },
  mano: {
    hueco: 0.3,
    radioBoton: 0.25,
    textoBoton: 0.42,
    alfaBloqueada: 0.4,
  },
  fichas: {
    tipos: {
      normal: { forma: 'circulo', color: 0xf5f0ff, escala: 0.62, puntos: 0 },
      pesado: { forma: 'circulo', color: 0xb388ff, escala: 0.84, puntos: 2 },
      explosivo: { forma: 'estrella', color: 0xff1744, escala: 0.88, puntos: 0 },
    },
    alfaColocada: 0.28,
    escalaArrastre: 1.25,
    anillo: { color: 0xf5f0ff, grosor: 0.09 },
    estrella: { puntas: 5, radioInterior: 0.5 },
  },
  autoconfirmar: { color: 0x0a0420, alfa: 0.3 },
  boton: {
    activo: { fondo: 0xf5f0ff, texto: 0x0a0420 },
    desactivado: { fondo: 0x22144d, texto: 0x6f6596 },
  },
  botonPrimario: {
    activo: { fondo: 0x00e5ff, texto: 0x0a0420 },
    desactivado: { fondo: 0x22144d, texto: 0x6f6596 },
  },
  animacion: {
    duraciones: { adicion: 300 },
    curva: 'entradaSalidaCubica',
    pulsosAlerta: 1,
    opacidadAlerta: 0.85,
    destelloImpacto: { color: 0xffffff, opacidad: 0.95 },
    estallido: {
      onda: { color: 0xf5f0ff, radioMaximo: 0.95, grosor: 0.08, opacidad: 0.9 },
      chispas: { colores: [0xf5f0ff, 0x00e5ff, 0xffe600, 0xff9100, 0xff2e93], base: 6, porOleada: 1, maximo: 12, distancia: 0.85, radio: 0.075 },
      cadena: { desdeOleada: 2, tamano: 0.75, color: 0xffe600, contorno: 0x0a0420 },
    },
    distanciaFuera: 1.1,
    tramoDesvanecer: 0.4,
    escalaAparicion: 0.12,
    granoVuelo: { radio: 0.11, relleno: 0xf5f0ff, contorno: 0x0a0420, grosorContorno: 0.3 },
    aceleracion: { razon: 0.9, minimo: 0.4 },
    popups: {
      relleno: 0xffe600,
      contorno: 0x0a0420,
      grosorContorno: 0.18,
      tamano: 0.3,
      crecimientoPorOleada: 0.15,
      escalaMaxima: 2,
      tamanoLlegada: 1,
    },
  },
  bandaSuperior: {
    etiqueta: { tamano: 0.85, color: 0xf5f0ff, resaltado: 0xffe600 },
    ritmo: { tamano: 0.6, color: 0xb8aee0 },
  },
  indicadores: {
    medidor: {
      barra: 0x22144d,
      relleno: { bajo: 0x00e5ff, medio: 0xffe600, lleno: 0xff2e93 },
      texto: 0xf5f0ff,
      constanteMs: 180,
    },
    tiradas: { llena: 0xf5f0ff, vacia: 0x6f6596, grosorVacia: 0.25 },
    mazo: { texto: 0xb8aee0 },
    cargada: { color: 0xf5f0ff, grosor: 0.5, periodoMs: 1200, alfaMinima: 0.5, alfaMaxima: 1 },
  },
  finDeRonda: {
    velo: { color: 0x0a0420, opacidad: 0.92 },
    titulo: { ganada: 0xffe600, perdida: 0xff2e93 },
    texto: 0xf5f0ff,
    secundario: 0xb8aee0,
  },
  ayuda: {
    titulo: 0xffe600,
    texto: 0xf5f0ff,
    cierre: 0xb8aee0,
    boton: { fondo: 0x22144d, texto: 0xf5f0ff },
    narracion: 0xffe600,
  },
  ritmo: { perfecto: 0xffe14d, bien: 0x7fe8ff, carga: 0xff9f43, fiebre: 0xff4d6d, fondoBarra: 0x2a2350, notaMs: 650 },
  enemigos: {
    tipos: {
      escarabajo: { cuerpo: 0x2b1b5e, borde: 0xb388ff },
      caparazon: { cuerpo: 0x123d3a, borde: 0x1de9b6 },
      avispa: { cuerpo: 0x4a1a00, borde: 0xff9100 },
    },
    escala: 0.66,
    ojos: { blanco: 0xf5f0ff, pupila: 0x0a0420 },
    vida: { llena: 0xff2e93, vacia: 0x3a2a66 },
    golpe: 0xffffff,
    peligro: 0xff1744,
    periodoPeligroMs: 700,
  },
  tipografia: {
    familia: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    pesoCarga: 'bold',
    pesoInformacion: 'bold',
  },
};
