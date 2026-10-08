// Traducción pura del teclado a gestos de la interfaz, sin DOM: `render.ts` le pasa los datos del evento.

/** Gesto de la interfaz que dispara una tecla. */
export type AccionTecla =
  | { readonly tipo: 'seleccionar'; readonly indice: number }
  | { readonly tipo: 'ciclar'; readonly direccion: 1 | -1 }
  | { readonly tipo: 'deshacer' }
  | { readonly tipo: 'aceptar' }
  | { readonly tipo: 'espacio'; readonly repetida: boolean }
  | { readonly tipo: 'ritmo'; readonly direccion: 1 | -1 }
  | { readonly tipo: 'repetir' }
  | { readonly tipo: 'ayuda' }
  | { readonly tipo: 'escape' }
  | { readonly tipo: 'copiar' };

/**
 * Lo que importa de una pulsación: la tecla (`KeyboardEvent.key`), los modificadores y si es una repetición
 * automática por mantener la tecla (`KeyboardEvent.repeat`; falso si no se indica).
 */
export type Pulsacion = {
  readonly tecla: string;
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly meta: boolean;
  readonly repetida?: boolean;
};

/**
 * Teclas `1` a `9`: seleccionar el grano de índice número − 1. Flechas izquierda y derecha: ciclar −1 y +1.
 * `z`, `Z` y Retroceso: deshacer. Intro: aceptar (confirmar, saltar la animación u otra ronda), salvo sus repeticiones
 * automáticas, para que mantenerla no encadene confirmar, saltar y otra ronda. Espacio: `espacio`, con su marca de
 * repetición, porque mantenerlo durante la cascada la acelera (ver `interpretarEspacio`). `+` (o `=`, la misma
 * tecla sin Mayúsculas en muchos teclados) y `-`: subir y bajar el ritmo. `r` y `R`: ver otra vez la última cascada (para continuar en un fin: Intro, Espacio o el botón). `c` y `C`: copiar el registro. `h`, `H` y `?`: abrir o cerrar la ayuda; Escape: cerrarla. Cualquier otra tecla, o con Ctrl, Alt o Meta pulsado (atajos del sistema y del navegador): `null`.
 * Mayúsculas no cuenta como modificador, para que `Z` y `+` (con Mayúsculas en muchos teclados) funcionen.
 */
export function accionDeTecla({ tecla, ctrl, alt, meta, repetida = false }: Pulsacion): AccionTecla | null {
  if (ctrl || alt || meta) return null;
  if (/^[1-9]$/.test(tecla)) return { tipo: 'seleccionar', indice: Number(tecla) - 1 };
  switch (tecla) {
    case 'ArrowLeft':
      return { tipo: 'ciclar', direccion: -1 };
    case 'ArrowRight':
      return { tipo: 'ciclar', direccion: 1 };
    case 'z':
    case 'Z':
    case 'Backspace':
      return { tipo: 'deshacer' };
    case 'Enter':
      return repetida ? null : { tipo: 'aceptar' };
    case ' ':
      return { tipo: 'espacio', repetida };
    case '+':
    case '=':
      return { tipo: 'ritmo', direccion: 1 };
    case '-':
      return { tipo: 'ritmo', direccion: -1 };
    case 'r':
    case 'R':
      return { tipo: 'repetir' };
    case 'c':
    case 'C':
      return { tipo: 'copiar' };
    case 'h':
    case 'H':
    case '?':
      return { tipo: 'ayuda' };
    case 'Escape':
      return { tipo: 'escape' };
    default:
      return null;
  }
}

/** Si soltar esta tecla (`KeyboardEvent.key` de un `keyup`) deja de acelerar la cascada: solo Espacio. */
export function sueltaAceleracion(tecla: string): boolean {
  return tecla === ' ';
}
