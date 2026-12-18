# Cliente web (`@pila/game`)

El cliente dibuja con PixiJS una ronda real creada con `@pila/core`: arriba, los indicadores (semilla y lado, etiqueta de cadena, ritmo, medidor de desborde y tiradas); en el centro, la rejilla con los granos de cada celda dibujados como puntos; abajo, la mano y los recuentos del mazo. El jugador elige qué grano de la mano coloca, lo coloca sobre una celda, puede deshacer y ve una vista previa de lo que sumarán los granos, también al pasar el ratón por una celda. Al confirmar la tirada, la cascada se anima oleada a oleada a partir de los eventos del núcleo (T3.3a), con puntos flotantes, una etiqueta de cadena, ritmo ajustable y aceleración progresiva (T3.3b). Desde T3.6, dentro de cada oleada las celdas caen una a una, de dentro hacia afuera, y cada grano viaja a su vecina (la cascada con impacto). Los indicadores de la ronda llegan en T3.4. Al terminar una ronda se puede jugar otra sin recargar la página (T3.5a), con estadísticas de la sesión y un registro local de cada ronda para las pruebas con personas (T3.5b). Desde T3.7 se juega una partida con rejilla creciente; desde la adaptación a móvil tiene 5 rondas (3×3, 4×4, 5×5, 6×6 y 6×6): ganar una ronda lleva a la siguiente, perder termina la partida y ganar la 5 la gana; las rondas sueltas siguen como modo práctica (`?lado=`). Desde la base móvil, la partida se guarda tras cada tirada y se puede continuar al volver a abrir el juego; se juega con el dedo (mantener para acelerar, tocar para saltar, arrastrar la vista previa, arrastrar una ficha de la mano hasta una celda), con botones de «Repetir» y de ritmo; y la pantalla tiene una disposición vertical y otra horizontal, con texto de al menos 14 px y objetivos táctiles de al menos 44 px. Al ganar una ronda de una partida que no es la última, el fin ofrece hasta 3 poderes (`ofertaPoderes`, determinista con la semilla de la partida y la ronda) en botones altos con su nombre y su descripción (`describirPoder`, generada de sus efectos); tocar uno pasa a la ronda siguiente con él, y con teclado Intro elige el primero. Los poderes elegidos se guardan con la partida y se aplican a la configuración de cada ronda siguiente (`configDeRondaActual`). Al retomar una partida guardada tras ganar una ronda, se vuelve a ese fin para elegir. Al perder, una vez por partida, el fin ofrece «Revivir» (repite la misma ronda desde su inicio, con los mismos poderes; `revivir` y `puedeRevivir` en `partida.ts`) junto a «Nueva partida»; las opciones con botón grande del fin salen de `opcionesFin` (`src/opcionesFin.ts`). Al terminar una partida, el fin ofrece también el **desafío diario**: la misma partida para todos durante el día, con la semilla derivada de la fecha local («AAAA-MM-DD», que da el entorno; `semillaDiaria` en `src/diario.ts`). La banda dice «Desafío diario», la línea del fin muestra el mejor resultado del día (rondas superadas, guardado en `localStorage` bajo `pila-arena-abeliana:diario`), se puede revivir como en cualquier partida y la URL no cambia. Desde el paquete de retención, la ayuda ya no se abre sola la primera vez: las tres primeras tiradas de una partida llevan una pista en contexto en la línea de información (`TEXTOS.pistasInicio`, una por cascada vista; el botón «?» sigue abriendo la ayuda). Hay **monedas** y una **racha de días**: al abrir el juego por primera vez cada día se cobra el premio de la racha (10, 15, 20, 25, 30, 40 y 150 el séptimo día, en ciclo; saltarse un día la reinicia) y se avisa en la línea de información; cada ronda de partida da 1 moneda por bicho derrotado, 5 si se gana y 25 más si se gana la partida. El fin muestra las monedas ganadas, el total y la racha. Todo vive en `src/progreso.ts` (puro salvo leer y guardar, bajo `pila-arena-abeliana:progreso`); las monedas aún no se gastan. **Golpe seco** (`src/golpeSeco.ts`, puro): cada golpe a un bicho durante la cascada la congela 55 ms (130 ms si cae) y da un empujón de zoom al tablero desde su centro; el bicho golpeado retrocede hacia arriba y el que cae sale despedido con un anillo blanco. El zoom se apaga con `?temblor=0`. **Compás** (`src/compas.ts`, puro): en el modo Avalancha suena un pulso (96 pulsos por minuto en la ronda 1, +8 por ronda; bombo cada 4) y los bichos saltan con él mientras se coloca. Cada ficha soltada a menos de 80 ms del pulso marca «¡PERFECTO!» (+2 de fiebre) y a menos de 160 ms «BIEN» (+1); con la barra de fiebre llena (10, sobre el tablero) la siguiente tirada se confirma en fiebre y cada derrumbe quita 2 vidas a los bichos. La fiebre dura toda la partida. **Prototipo del modo Héroe** (`?modo=heroe`, `src/modoHeroe.ts` con la parte pura en `src/heroeVista.ts`): una escena aparte. Deslizar (se dispara en cuanto el dedo recorre un cuarto de casilla) o flechas / WASD ponen en cola el movimiento del próximo pulso; cada pulso se resuelve 160 ms después de sonar, para que cuente la entrada algo tardía. Notas, fiebre (4 pasos con arena doble), golpes, cadenas y barra de pulso con marcas que llegan al centro. Tres niveles; tocar al final pasa al siguiente o reintenta. Todavía no hay sonido.

## Arrancarlo

```sh
pnpm --filter @pila/game dev       # servidor de desarrollo de Vite (por defecto en http://localhost:5173/)
pnpm --filter @pila/game build     # compilación a packages/game/dist/
pnpm --filter @pila/game preview   # sirve la compilación (por defecto en http://localhost:4173/)
pnpm --filter @pila/game preview --host   # igual, pero también para otros dispositivos de la red local
```

`pnpm check`, en la raíz, incluye la compilación del cliente después de los tipos, el linter y las pruebas.

La compilación usa una base relativa (`base: './'` en `vite.config.ts`): `dist/index.html` enlaza sus archivos como `./assets/…`, así que funciona servida desde cualquier carpeta o subruta (por ejemplo en itch.io). Una prueba lee la configuración exportada y comprueba esa base.

## Parámetros de la URL

| Parámetro | Valores | Por defecto |
| --- | --- | --- |
| `semilla` | Entero de 0 a 4294967295, escrito solo con dígitos. Identifica la **partida**: la semilla de cada ronda se deriva de ella (`semillaDeRonda`). En modo práctica es la de la ronda. | Una semilla aleatoria de 32 bits (`crypto.getRandomValues`). |
| `ronda` | Entero de 1 a 8 (el número de rondas de la curva), escrito solo con dígitos. Empieza la partida en esa ronda, con su lado y su meta; útil para ver las rejillas grandes. | 1. |
| `lado` | Entero de 1 a 9, escrito solo con dígitos. Activa el **modo práctica**: rondas sueltas con ese lado y la configuración de `CONFIG_INICIAL` (meta 5000), con «Otra ronda» y sin progresión. No se puede combinar con `ronda`. | Sin él, se juega una partida. |
| `jugador` | De 1 a 24 caracteres entre letras (también acentuadas), cifras, espacio, guion y guion bajo; no solo espacios. | Sin jugador. |
| `ritmo` | Uno de los ritmos permitidos: 0,25, 0,5, 0,75, 1, 1,5, 2, 3 o 4, con punto o con coma decimal (`0.5` o `0,5`). | 1. |
| `temblor` | `0` (apagado) o `1` (encendido): el temblor de pantalla tras las oleadas grandes. Aunque valga `1`, se apaga si el sistema pide reducir el movimiento (`prefers-reduced-motion: reduce`). | 1. |
| `guia` | `1` (siempre) o `0` (nunca): fuerza la guía de las primeras cascadas, para probarla. | Sin él, guiadas las primeras 3 cascadas que haya visto este navegador. |

Por ejemplo, `http://localhost:5173/?semilla=2026&ronda=4&ritmo=0.5` (una partida desde la ronda 4, en 6×6) o `http://localhost:5173/?lado=4` (práctica en 4×4). Un parámetro presente pero inválido (vacío, negativo, decimal donde no se admite, fuera de rango, un ritmo que no está en la lista o no numérico), o `ronda` junto a `lado`, no arranca el juego: la página muestra un mensaje en español con cada error. Los parámetros desconocidos se ignoran. En una partida, cada ronda se crea con la configuración de su ronda en la curva del núcleo (`configDeRonda`) y su semilla derivada; en práctica, con `crearRonda({ ...CONFIG_INICIAL, lado }, semilla)`. Si el núcleo rechaza la configuración, también se muestra el error.

## Controles

| Gesto | Efecto |
| --- | --- |
| Clic o toque en una ficha sin colocar | La selecciona. |
| Teclas `1` a `9` | Seleccionan la ficha con ese número (la `1` es la primera de la mano). |
| Flecha izquierda o derecha | Pasa a la ficha sin colocar anterior o siguiente, de forma circular, saltando las colocadas. |
| Clic o toque en una celda | Coloca ahí el grano seleccionado. |
| Clic o toque en «Deshacer» | Deshace la colocación más reciente y vuelve a seleccionar ese grano. |
| Clic o toque en la última ficha colocada | Lo mismo que «Deshacer». En otra ficha colocada, un mensaje explica que solo se puede deshacer la última. |
| `Z` o `Retroceso` | Lo mismo que «Deshacer». |
| Clic o toque en «Confirmar», o `Intro` o `Espacio` | Confirma la tirada, si la mano está completa. Si no, un mensaje pide colocar todos los granos. |
| Completar la mano y esperar | La tirada se confirma sola tras `AUTOCONFIRMAR.esperaMs` (1200 ms de juego), mientras un relleno oscuro avanza sobre «Confirmar» (`TEMA.autoconfirmar`). Deshacer cancela la cuenta y volver a completar la mano la reinicia. La cuenta no corre con la ayuda o el panel de la partida guardada abiertos ni con el dedo pulsado. |
| Durante la cascada: cualquier clic o toque, o `Intro` | Salta al final de la animación. Lo demás no hace nada, salvo el ritmo y `Espacio`. |
| `r` o `R` | Ver otra vez la última cascada, narrada y a cámara lenta (ver «Repetición de la última cascada»). Solo cuando hay una (la de la última tirada con alguna explosión de la ronda en curso), al jugar o en la pantalla de fin; no durante una cascada ni con la ayuda abierta. Desde T3.8b, `R` ya no continúa en el fin: para eso están `Intro`, `Espacio` y el botón. |
| Durante una repetición: mantener `Espacio` · `Intro`, `Escape` o cualquier clic | Acelera ×4 · Cancela la repetición y vuelve al estado real. |
| Durante la cascada: mantener `Espacio` | Acelera la cascada ×4 mientras se mantiene (`CASCADA.factorAcelerar`); al soltarlo, o si la ventana pierde el foco, vuelve al ritmo elegido. La línea de información lo recuerda («Resolviendo… · Mantén Espacio: ×4 · Intro o clic: saltar») y, mientras se acelera, el ritmo de la banda superior dice «ritmo ×1 · Espacio ×4». No cambia nada de lo que se muestra, solo la velocidad del reloj. |
| Con la ronda terminada: clic o toque en el botón del fin, `Intro` o `Espacio` | Continúa: «Siguiente ronda (N×N)» tras ganar una ronda de la partida, «Nueva partida» al terminarla (ganada o perdida) y «Otra ronda» en modo práctica. |
| `c` o `C` | Copia al portapapeles el registro local de todas las rondas guardadas, en CSV. Funciona en cualquier fase. |
| `h`, `H` o `?`, o clic en el botón «?» de la esquina superior derecha | Abre el panel «Cómo se juega» en cualquier fase (también durante una cascada, que se detiene). `h`, `H` o `?` lo cierran si está abierto. |
| Con la ayuda abierta: `Intro`, `Espacio`, `Escape` o cualquier clic | Cierra la ayuda. Ningún otro gesto llega a la partida. |
| `+` (o `=`) o `-` | Sube o baja el ritmo de la animación al siguiente valor permitido. `=` es un alias de `+`, porque en muchos teclados es la misma tecla sin Mayúsculas. Funciona en cualquier momento, también durante la cascada. |
| Pasar el ratón por una celda | Vista previa de la colocación candidata (ver más abajo). |
| Con el dedo o un lápiz: pulsar una celda, arrastrar y soltar | Con un grano seleccionado, al pulsar sale la vista previa en la celda más cercana bajo el dedo (también en los huecos), que lo sigue al arrastrar; al soltar sobre el tablero se coloca ahí, y al soltar fuera no se coloca nada. Un toque corto coloca igual que un clic. |
| Pulsar una ficha sin colocar de la mano, arrastrarla y soltarla sobre una celda (con cualquier puntero) | La ficha se elige al empezar a arrastrarla y se dibuja un toque por encima del dedo, algo más grande (`TEMA.fichas.escalaArrastre`), con la vista previa en la celda bajo ella; al soltar sobre el tablero se coloca ahí y al soltar fuera no se coloca nada. Si el puntero se movió menos de `GESTOS.arrastreMinimoPx` (10 px), es un toque normal sobre la ficha. |
| Durante la cascada o una repetición: mantener pulsado · toque corto | Mantener el dedo (o el botón del ratón) `GESTOS.mantenerMs` (250 ms) o más acelera ×4 mientras dure, como `Espacio`, y al soltar no salta. Un toque más corto salta al final (o cancela la repetición). El botón del ritmo y el «?» siguen funcionando. |
| Botón del ritmo («ritmo ×1», arriba a la derecha) | Pasa al siguiente de `RITMOS_BOTON` (×0,5, ×1, ×2, ×4) y vuelve al primero. Funciona en cualquier fase salvo con la ayuda o el panel de la partida guardada abiertos. |
| Botón «Repetir» (en la mano y en el fin) | Lo mismo que `R`: ver otra vez la última cascada. Se ve apagado cuando no hay ninguna; en el fin solo aparece si la hay. |

Las teclas no hacen nada con Ctrl, Alt o Cmd pulsados, para no interferir con los atajos del sistema y del navegador; Mayúsculas sí se admite, para que `Z` funcione. Las repeticiones automáticas de `Intro` (tecla mantenida) se ignoran, y las de `Espacio` solo aceleran: así, mantener `Espacio` tras confirmar acelera la cascada sin continuar al llegar al final.

**Regla de selección.** Al empezar se selecciona el primer grano de la mano. Tras colocar el grano `i` se selecciona el siguiente sin colocar con índice mayor que `i`; si no hay ninguno, el de menor índice sin colocar; y ninguno si la mano está completa. Tras deshacer se selecciona el grano deshecho. Así, colocar en orden recorre la mano de izquierda a derecha, y elegir una ficha a mano no hace volver al principio.

**Mensajes.** Una acción imposible (elegir una ficha colocada, deshacer sin nada colocado, tocar una celda con la mano completa, tocar una ficha colocada que no es la última…) no cambia nada, y la línea de información muestra en rojo claro por qué hasta la siguiente acción. Los mensajes los da `describirError`.

El cursor es una mano sobre las celdas cuando hay un grano seleccionado, sobre las fichas sin colocar y la última colocada, y sobre el botón cuando está activo.

**Vista previa al pasar el ratón.** Con un grano seleccionado, al pasar el ratón por una celda se dibuja lo que sumaría colocarlo ahí: sus puntos fantasma, más finos y tenues que los de los granos ya colocados, y el doble contorno si esa colocación volvería inestable alguna celda. Al salir del tablero o del lienzo, la vista previa desaparece. Con un dedo o un lápiz no hay «pasar por encima»: la vista previa sale mientras se mantiene el dedo sobre el tablero y se coloca al soltar (ver «Controles»).

**Pistas de teclado o táctiles.** La escena muestra las pistas del último puntero usado (`Entrada`, en `textos.ts`): con un ratón, las de teclado; con un dedo o un lápiz, las de toques. Empieza con las táctiles si el puntero principal es grueso (`(pointer: coarse)`, la opción `tactil` de `crearEscena`). Con táctil, la línea de la cascada dice «Resolviendo… · Mantén pulsado: ×4 · Toca: saltar», la repetición «Repetición · Toca para salir», el ritmo acelerado «ritmo ×1 · ×4», los botones del fin no llevan «(Enter)», no se menciona la tecla `R` (está el botón «Repetir»), la ayuda habla de tocar y no se muestra la pista de copiar el registro.

**Confirmar y cascada.** El botón «Confirmar» solo está activo con la mano completa, y con ella la tirada se confirma sola tras una espera corta (`src/autoconfirmar.ts`). Al confirmar, la rejilla se anima con lo que pasa en el núcleo: primero aparecen los granos colocados, y después cada oleada en cuatro fases (ver «La cascada con impacto», más abajo): las celdas que van a caer pulsan y crecen un poco (anticipación); luego caen una a una, de dentro hacia afuera, cada una con un pulso de impacto (escala y destello) en el que su contador baja 4; sus cuatro granos vuelan a las vecinas, cuyo contador sube al llegar cada uno, o salen del tablero desvaneciéndose; y una pausa breve antes de la oleada siguiente. Una celda que alcanza el umbral en pantalla pulsa en el color de inestable hasta que cae. Tras las oleadas grandes, la pantalla tiembla levemente. Mientras tanto, las fichas y los botones se ven atenuados y la línea de información dice «Resolviendo… · Mantén Espacio: ×4 · Intro o clic: saltar». Al terminar se dibuja el estado nuevo, con la mano nueva.

**Puntos que viajan al medidor (T3.8b).** Por cada derrumbe, los granos que salen del tablero se agrupan en un solo punto flotante con la suma de sus puntos (por ejemplo «+2» en una esquina de la oleada 1, o «+1,5» por un grano de la oleada 2, con el multiplicador 50): un `GrupoPuntos` de la línea de tiempo. Nace en el centro de su celda cuando sus granos terminan de salir (la animación de los granos no cambia), espera `CASCADA.puntosViajeros.esperaMs` (200 ms) y viaja hasta el centro de la barra del medidor en `viajeMs` (450 ms) con la curva `curva` (`entradaSalidaCuadratica`), todo por el factor de su oleada. Mientras viaja encoge, del tamaño de los puntos flotantes (que crece con la oleada: `1 + 0,15 × (k − 1)`, con tope 2) al alto de la barra (`TEMA.animacion.popups.tamanoLlegada`), para entrar en la fila del medidor sin tocar la etiqueta de cadena. **La puntuación de la tirada y el medidor suben cuando el punto llega, no cuando sale el grano**, y la cascada no termina hasta que llega el último. La posición de cada instante la da `trayectoPunto(tablero, indicadores, celda, escala, avance)`, pura; una prueba comprueba, para los lados 3 a 6, cualquier celda y escala y varias ventanas, que en todo su trayecto no toca la etiqueta de cadena ni la línea de la narración. Los puntos pueden seguir viajando al empezar la oleada siguiente; el temblor no los mueve.

**Etiqueta de cadena.** Durante toda la oleada `k`, el centro de la banda superior muestra «Oleada k · ×m · +P»: el multiplicador `m` de los granos de esa oleada (`(100 + multiplicadorPorOleada × (k − 1)) / 100`, por ejemplo «×1», «×1,5», «×2») resaltado en amarillo, y los puntos `P` de la tirada hasta ese momento. Los puntos suben cuando cada punto viajero llega al medidor; al final de la cascada suman exactamente los `puntosGanados` de `TiradaResuelta` (el núcleo los suma al terminar cada oleada, pero el total es el mismo). Fuera de las oleadas la etiqueta no aparece.

**Indicadores (T3.4).** `indicadores.ts` los calcula del estado del núcleo, sin PixiJS:

- **Medidor de desborde:** una barra con el progreso de los puntos hacia la meta (`proporcionMedidor(puntos, meta)`, acotado a `[0, 1]`) y, fuera de la barra, el texto «P / M» con `formatearPuntos`, para no depender del contraste con el relleno. El relleno cambia de color por tramos (`colorMedidor`): cian por debajo de la mitad, amarillo de la mitad a la meta y rosa con la meta alcanzada, con la barra llena. Durante una cascada muestra `puntosMostrados`: los puntos de antes más los de la tirada, que suben al llegar cada punto viajero. El relleno no salta: se acerca a su objetivo con `suavizar`, un suavizado exponencial determinista que el render llama con el `deltaMS` del ticker multiplicado por el ritmo (por 4 más mientras se mantiene Espacio).
- **Tiradas:** fichas pequeñas, llenas las que quedan y solo con contorno las gastadas (`fichasTiradas`). Al confirmar se descuenta enseguida, porque el estado nuevo ya trae el valor nuevo.
- **Mazo:** el texto de `describirMazo`, una línea por recuento («Mazo 17», «Normal 12», «Pesado 3», «Explosivo 2»), a la izquierda de la fila de fichas. Solo revela recuentos: `describirIndicadores` devuelve una estructura de números por tipo, nunca el orden de robo, y su resultado es el mismo para cualquier orden del mazo. Durante una cascada se muestra el mazo del estado de antes, coherente con la mano confirmada que sigue a la vista.
- **Celdas cargadas:** las celdas estables a un grano de caer (`cargada`, con carga `umbral − 1`; con el umbral 4, las de 3) llevan un contorno casi blanco y fino por fuera de la celda, en el hueco, cuya opacidad pulsa entre 0,5 y 1 (`intensidadPulso`, con el tiempo del ticker). Solo mientras se coloca y sin animación en curso.

`describirIndicadores(estado)` devuelve `{ medidor: { puntos, meta, proporcion, texto, metaAlcanzada }, tiradas: { total, restantes }, mazo: { total, porTipo } }`; `describirTiradas` da «Tiradas 3/5».

**Ritmo.** El ritmo multiplica el tiempo de la animación: con ×2 dura la mitad y con ×0,5, el doble. Empieza en el de la URL (`?ritmo=`, 1 por defecto) y cambia con `+` y `-` entre los valores permitidos (0,25, 0,5, 0,75, 1, 1,5, 2, 3 y 4); en los extremos se queda. Se muestra siempre en un botón arriba a la derecha («ritmo ×1»), que al tocarlo pasa al siguiente de `RITMOS_BOTON` (`siguienteRitmoBoton`).

**Aceleración progresiva.** Las cascadas largas van acelerando: todos los tiempos de la oleada `k` (anticipación, intervalo entre celdas, vuelo, impacto, pausa, presupuesto, vida de los puntos flotantes y temblor) se multiplican por `max(0,4; 0,9^(k − 1))`. La oleada 1 va a la duración base, cada oleada dura un 10 % menos que la anterior y desde la décima ninguna baja del 40 %. La adición no se acelera. El ritmo, y el ×4 de Espacio, se aplican además, sobre el reloj.

**Ayuda «Cómo se juega» (T3.8a).** Un panel sobre el tablero, con el mismo velo que el fin de ronda, explica las reglas en seis frases. Las genera `describirAyuda(config)` (en `textos.ts`) con la configuración de la ronda mostrada: el tamaño de la mano, el umbral, el valor de los granos que salen en cada oleada (con `valorGranoFuera`, la fórmula del núcleo), la meta y las tiradas salen de la configuración, nunca escritos a mano. Con la configuración de la ronda 1:

1. «Arrastra los 5 granos de tu mano a las celdas; con la mano completa, la tirada se confirma sola.»
2. «Una celda con 4 granos o más explota: da 1 grano a cada una de sus 4 vecinas (arriba, abajo, izquierda y derecha).»
3. «Los granos que caen fuera de la rejilla suman puntos: 1 cada uno en la primera oleada.»
4. «Si una vecina llega a 4, explota en la oleada siguiente: ¡cadena! Cada oleada vale más: ×1, ×1,5, ×2…»
5. «Ganas la ronda si al terminar una tirada llevas 50 puntos o más. Tienes 5 tiradas.»
6. «Pulsa R para ver otra vez la última cascada, más despacio.» (T3.8b)

Debajo, la pista «Intro, Escape o clic: cerrar · H o ?: volver a abrir». Se abre sola la primera vez que se abre el juego en este navegador (la bandera `pila-arena-abeliana:ayudaVista` en `localStorage`; si el almacén falla, una vez por sesión), y siempre con `H`, `?` o el botón «?» de la esquina superior derecha. Mientras está abierto, la cascada en curso se detiene y la partida no recibe ningún otro gesto. Su disposición la da `disponerAyuda(ventana, textos)`: un velo sobre toda la ventana y una columna en la que cada frase tiene las líneas que ocupa a su ancho; la del botón, `disponerIndicadores(ventana).ayuda`, un cuadrado de un toque en la esquina. Los colores están en `TEMA.ayuda` y entran en las pruebas de contraste.

**Primeras cascadas guiadas (T3.8a).** Mientras este navegador haya visto menos de `GUIA.cascadas` cascadas (3; el contador `pila-arena-abeliana:cascadasVistas` en `localStorage`, o en memoria si el almacén falla), la cascada va guiada:

- **Más lenta:** todos sus tiempos (la adición, y en cada oleada la anticipación, los intervalos, los vuelos, los impactos, la pausa, el presupuesto, los puntos flotantes y el temblor) se dividen por `GUIA.factorRitmo` (0,6), además de la aceleración por oleada; el ritmo de `?ritmo=` y el ×4 de Espacio se siguen aplicando sobre el reloj.
- **Narrada:** una línea en amarillo bajo la mano (donde fuera de la guía va la pista «Resolviendo… · Mantén Espacio…») cuenta lo que pasa. La narración forma parte de la línea de tiempo pura de la cascada (`Cascada.narraciones`, con instantes de inicio y fin; `Cuadro.narracion` en cada instante), y cada frase sale como mucho una vez por cascada: al empezar la primera oleada, «Estas celdas tienen 4 granos o más: van a explotar»; en el primer derrumbe, «Cada una da 1 grano a cada vecina»; cuando el primer grano sale del tablero, «Los granos que salen del tablero suman puntos: +1 cada uno» (con el valor de la oleada en que sale); y al empezar la segunda oleada, si la hay, «Otra vez hay celdas con 4 o más: segunda oleada, ¡cadena! Ahora cada grano que sale vale ×1,5». Las genera `textosNarracion(umbral, multiplicadorPorOleada)`. Si una frase llega antes de que la anterior lleve `GUIA.narracionMinimaMs` (1400 ms de la cascada) a la vista, espera; cada frase dura hasta la siguiente y la última, `GUIA.narracionFinalMs` (2200 ms), lo que puede alargar la cascada un poco tras su última oleada.

La línea de la narración (`disponerNarracion(ventana)`) es la línea de información bajo la mano: está fuera del tablero y de la zona que pueden ocupar los puntos flotantes con el temblor (`zonaPopups`), en otra banda que la etiqueta de cadena, y no se mueve con el temblor; una prueba lo comprueba para los lados 3 a 6 y varias ventanas. Cada cascada con alguna oleada, entera o saltada, suma una al contador al terminar; las que solo suman los granos colocados no cuentan, porque no enseñan ninguna explosión. `?guia=1` y `?guia=0` fuerzan o quitan la guía (`guiaActiva`). Las preferencias se leen y se escriben con `crearPreferencias(almacen)` (`preferencias.ts`), que nunca lanza: un valor corrupto cuenta como 0.

| Parámetro (`GUIA`, en `parametros.ts`) | Valor | Qué controla |
| --- | --- | --- |
| `cascadas` | 3 | Cascadas guiadas al empezar. |
| `factorRitmo` | 0,6 | Velocidad de las cascadas guiadas (duran 1/0,6 ≈ 1,67 veces más). |
| `narracionMinimaMs` | 1400 | Lo mínimo que se ve cada frase antes de la siguiente. |
| `narracionFinalMs` | 2200 | Lo que se ve la última frase. |

**Repetición de la última cascada (T3.8b).** Con `R` se ve otra vez la última cascada de la ronda en curso que tuvo alguna explosión: desde que termina (entera o saltada) hasta que se confirma la tirada siguiente, también en la pantalla de fin de ronda o de partida. No se puede en la primera tirada antes de confirmar, durante una cascada ni con la ayuda abierta, y al empezar una ronda nueva se descarta. La línea de información lo recuerda («… · R: ver otra vez la última cascada») solo cuando está libre: sin narración, sin «Resolviendo…» y sin el mensaje de una acción imposible (`lineaInformacion`).

Se ve la misma línea de tiempo de la tirada, desde lo que se veía justo antes de confirmar (con los granos colocados), siempre narrada (las frases de la guía de T3.8a, aunque ya se hayan visto las cascadas guiadas) y a cámara lenta: todos sus tiempos se dividen por `REPETICION.factorRitmo` (0,5), además de la aceleración por oleada, y el ritmo de `?ritmo=` y el ×4 de Espacio se siguen aplicando. Mientras dura, la banda superior dice «Repetición · Intro, Escape o clic: salir», en el sitio del texto de la partida, y el medidor y la puntuación se animan desde el valor de antes de la tirada. `Intro`, `Escape` o un clic la cancelan.

**Es solo visual.** `repeticion.ts` guarda en memoria solo la última cascada (`ultimaCascada`: el estado de interfaz visible antes de confirmar y los eventos de la tirada; nada en el almacén). `empezarRepeticion(ultima, real)` reconstruye la cascada en modo repetición y guarda el estado real, y `terminarRepeticion` lo devuelve tal cual: al terminar o cancelar, la escena vuelve a mostrar exactamente el mismo estado que antes, que nunca se ha tocado. Una propiedad lo comprueba con muchas semillas y lados 3 a 6, cancelando en cualquier instante. La repetición no cambia el estado del juego, las tiradas, el mazo, la puntuación, `cascadasVistas` ni el fin de ronda: la escena no avisa de ella como cascada (`alTerminarCascada`) ni como fin. Para el registro avisa con `alRepetir` y `alFinRepeticion`: se cuenta en `repeticiones` de la ronda (si la ronda ya terminó, en su registro guardado) y, si la ronda sigue en juego, su tiempo no cuenta para `duracionMs`.

| Parámetro (`REPETICION`, en `parametros.ts`) | Valor | Qué controla |
| --- | --- | --- |
| `factorRitmo` | 0,5 | Velocidad de la repetición (dura el doble que la cascada a su ritmo normal). |

**Partida.** Una partida tiene las rondas de la curva del núcleo (`CURVA_PARTIDA`: 8, con lados 3, 4, 5, 6, 6, 6, 6 y 6 y la meta de cada una; ver [`simulador.md`](simulador.md)). El cliente lee de la curva el número de rondas, el lado y la configuración de cada ronda; no supone 8 en ninguna parte. Cuando acaba la cascada de la tirada que termina la ronda, un velo sobre el tablero muestra el fin:

- **Ronda ganada (de la 1 a la 4):** título «RONDA k GANADA» en amarillo, los puntos sobre la meta («P / M»), las tiradas usadas, la ronda siguiente («Siguiente: ronda 4 de 5 · 6×6 · meta 77»), «Elige un poder para el resto de la partida:» y un botón por poder ofrecido. Al tocar uno se juega la ronda siguiente con la misma semilla de partida; la URL no cambia.
- **Ronda perdida (cualquiera):** la partida termina. Título «PARTIDA PERDIDA» en rosa, el resultado de la ronda («Ronda 3 de 5: P / M»), el resumen de la partida («Rondas superadas: 2 de 5» y «Puntos acumulados: X · mayor avalancha: N derrumbes»), las estadísticas de la sesión y el botón «Nueva partida (Enter)». Una derrota nunca ofrece la ronda siguiente.
- **Ronda 8 ganada:** la partida se gana. Título «PARTIDA GANADA» en amarillo, el mismo resumen y «Nueva partida (Enter)».
- **Modo práctica:** como antes, «RONDA GANADA» o «RONDA PERDIDA», los puntos, las tiradas usadas, las estadísticas y «Otra ronda (Enter)».

Debajo del botón va la pista «C: copiar registro». El botón, `Intro` y `Espacio` continúan sin recargar la página (`R`, en el fin, vuelve a ver la última cascada). «Nueva partida» y «Otra ronda» usan una semilla nueva (`semillaAleatoria`, de `crypto.getRandomValues`) y actualizan la URL con `history.replaceState` y `urlConSemilla`: la semilla nueva sustituye a la anterior y se conservan los demás parámetros (también `ronda`, así que una partida nueva empieza en la misma ronda que la anterior), en su orden. En todos los casos se mantiene el ritmo, el medidor vuelve a 0 sin animación y se borra cualquier cascada o mensaje pendiente. Al cambiar de lado entre rondas, el tablero se redibuja con el lado nuevo (la disposición se calcula en cada dibujo con el lado de la ronda), sin animación propia. Si la ronda no se pudiera crear, se muestra el error en la línea de información.

**Partida guardada.** Tras cada tirada confirmada, `juego.ts` guarda la partida en el almacén (`guardado.ts`, clave `pila-arena-abeliana:partida`): el estado de la partida, el de la ronda con `serializar` del núcleo y el seguimiento del registro (con el tiempo jugado, no la hora). Si la tirada gana una ronda que no es la última, se guarda ya la partida avanzada, de modo que al volver se empieza la ronda siguiente; si gana la última o pierde, el guardado se borra. Al abrir el juego en modo partida, si hay una partida guardada que se puede retomar, un panel «Partida guardada» la resume («Ronda r de n · L×L» y «P / M puntos · quedan x de y tiradas») con dos botones: «Continuar» (o `Intro`/`Espacio`) la retoma y «Nueva partida» la borra y empieza otra con semilla nueva. Mientras está abierto, solo responden sus botones (la fase de flujo `reanudar`). Si se cerró en mitad de una cascada, al volver se ve el resultado de la tirada, sin animación. La última cascada no se guarda, así que tras retomar no se puede repetir hasta la siguiente tirada.

`leerPartida` valida todo antes de ofrecerla (el formato, la partida con la curva de `CURVA_PARTIDA`, `deserializar`, que la configuración sea la de su ronda, la fase y la semilla): un guardado inválido se borra y la línea de información lo avisa; un almacén que no funciona lo avisa una vez y el juego sigue sin guardar. El modo práctica (`?lado=`) no se guarda.

**Banda superior.** En una partida: «Partida P · Ronda r/5 · 6×6 · mejor m/5», precedido del jugador si lo hay. P es el número de la partida en la sesión (las partidas jugadas, contando la actual) y «mejor» la mayor ronda alcanzada en la sesión, que no aparece hasta terminar la primera ronda. En modo práctica: «Práctica · Ronda N · X ganadas · semilla S · lado L». Las estadísticas del fin, en una partida, son «Sesión: 2 partidas · mejor ronda 4 de 5»; en práctica, las de siempre («Sesión: 2 de 3 ganadas · racha 1 · mejor racha 2»).

`partida.ts` es el flujo puro de una partida, sin PixiJS:

- `crearPartida(semilla, rondaInicial = 1, curva)` da `{ semilla, ronda, rondas, fase: 'jugando' }`, o `RondaFueraDeCurva` si la ronda inicial no existe.
- `terminarRonda(p, resultado)`: ganar una ronda que no es la última lleva a `rondaGanada`, ganar la última a `ganada` y perder cualquiera a `perdida`. `siguienteRonda(p)` pasa de `rondaGanada` a la ronda siguiente, `jugando`. Fuera de su fase, ninguna de las dos cambia nada.
- `configDeRondaActual`, `configSiguiente` (para anunciar la ronda siguiente; `null` tras la última) y `partidaTerminada`.
- `semillaDeRonda(semillaPartida, ronda)`: la semilla de cada ronda, una función pura de 32 bits independiente de los flujos de azar del núcleo: suma a la semilla de la partida la ronda por la constante áurea (`0x9E3779B9`) y aplica el finalizador de MurmurHash3. Como ese finalizador es una biyección de 32 bits, con la misma partida dos rondas distintas nunca comparten semilla. El registro guarda la semilla de cada ronda, con la que la ronda se reproduce sola.
- `resumenPartida(registros)`: rondas superadas, ronda alcanzada, puntos acumulados (suma de los puntos finales de cada ronda) y mayor avalancha, calculado de los registros de la partida.

**Controlador del juego (`juego.ts`).** Qué pasa al terminar una ronda y al continuar en cada fase vive en un módulo sin PixiJS ni DOM, probado en Node con una escena falsa (`test/juego.test.ts`). `crearJuego({ parametros, sesion, almacen, entorno, escena })` crea la primera ronda de los parámetros (o devuelve su error sin tocar la escena) y da los avisos que la escena le pasa:

- `iniciar()`: muestra la primera ronda y la sesión, y avisa una vez si el registro guardado no se pudo leer.
- `alConfirmar(eventos, estado)` y `alDeshacer()`: el seguimiento de la ronda para el registro; tras cada confirmación, además, guarda la partida (ver «Partida guardada»).
- `alRetomar(eleccion)`: la respuesta al panel de la partida guardada, `continuar` o `nueva`.
- `alFinDeRonda(estado)`: cierra y guarda el registro de la ronda (con `partida`, `rondaPartida` y `modo`), avanza la partida con `terminarRonda` y actualiza la sesión.
- `alContinuar(continuacion)`: `siguienteRonda` crea la ronda siguiente de la partida (su lado, su configuración de la curva y su semilla derivada, sin tocar la URL); `nuevaPartida` y `otraRonda` empiezan un juego nuevo con semilla nueva y la cambian en la URL. Antes marca `pidioOtra` en el último registro. Una continuación que no corresponde a la situación (`continuacionValida`: otra ronda solo en práctica, la siguiente solo tras ganar una ronda que no es la última, una partida nueva solo con la partida terminada) no hace nada.
- `alCopiar()`: copia el CSV del registro y avisa del resultado.

El controlador habla con la escena solo por la **interfaz de escena** `EscenaJuego`, que la escena de PixiJS cumple:

| Método | Qué hace la escena |
| --- | --- |
| `mostrarRonda({ ui, partida })` | Empieza a mostrar la ronda: su estado (con su configuración, y con ella su lado) y su partida (`null` en práctica). Borra cualquier cascada o mensaje pendiente, pone el medidor sin animación y lo redibuja todo con el lado de la ronda. |
| `fijarSesion({ banda, linea, resumen })` | El texto de la banda superior, la línea de estadísticas del fin y el resumen de la partida. |
| `mostrarMensaje(texto, error?)` | Un aviso en la línea de información. |
| `abrirAyuda()` | Abre el panel «Cómo se juega» con la configuración de la ronda mostrada. |
| `ofrecerReanudar(oferta)` | Muestra el panel «Partida guardada» con el resumen de la oferta; la respuesta llega por `alRetomar`. |

Lo que necesita del navegador lo recibe inyectado: el `Almacen` (en el navegador, `localStorage`) y el `EntornoJuego` (reloj, fecha, semilla aleatoria, cambiar la semilla de la URL y copiar al portapapeles). `main.ts` es solo el pegamento: lee los parámetros, crea el controlador con esos dobles reales, crea la escena con sus avisos y llama a `iniciar`.

**Cuándo termina una ronda.** La escena avisa del fin (`alFinDeRonda`) una sola vez por ronda, cuando la fase del flujo es un fin: `esFinDeRonda(fase)` en `flujo.ts`, cierto en `fin`, `rondaGanada`, `partidaPerdida` y `partidaGanada` (exactamente cuando hay algo con lo que continuar). En T3.7 la escena solo avisaba en `fin`, la fase del modo práctica: en una partida el controlador nunca se enteraba de que la ronda había terminado, la partida no avanzaba y «Siguiente ronda» volvía a crear la ronda 1 con la misma semilla (T3.7b).

**Cambio de lado entre rondas.** La escena no guarda nada que dependa del lado entre dibujos: en cada dibujo calcula toda la disposición del estado mostrado con `disponerPantalla(ventana, lado, fichas)` (el tablero con el lado de la ronda; la mano, el mazo, los indicadores y el fin no dependen de él), vacía y destruye los objetos de PixiJS de cada capa antes de volver a dibujarla, y la reserva de puntos flotantes está dimensionada para el lado máximo y coloca cada texto con la disposición del cuadro. Las pruebas comprueban en Node que `disponerPantalla` rehace el tablero con cada lado de 3 a 6 y deja igual lo demás; lo que dibuja PixiJS no se puede probar en Node.

`rondas.ts` crea las rondas sin efectos: `empezarJuego(modo, semilla)` da la primera ronda de un juego nuevo (la ronda inicial de una partida o una ronda suelta de práctica), `rondaJuegoDePartida(partida)` la ronda en curso de una partida, y `nuevaRonda({ lado, semilla })` la de práctica. Devuelven el estado de interfaz inicial o el error de configuración sin lanzar, también con una semilla inválida.

**Fases del flujo.** `flujo.ts` es la única fuente de verdad de qué entrada se acepta. `faseDeFlujo({ animando, estado, partida })` da `animando` si hay una cascada en curso; si no, `jugando` mientras la ronda está en `colocando`. Con la ronda terminada: `fin` en modo práctica (sin partida) y, en una partida, `rondaGanada`, `partidaPerdida` o `partidaGanada`, según `terminarRonda` (así la fase es correcta aunque la partida aún no se haya actualizado con el resultado). El render traduce cada tecla y cada clic a una acción y la pasa por `permitida(fase, accion)`:

| Acción | `jugando` | `animando` | `fin` | `rondaGanada` | `partidaPerdida` | `partidaGanada` | `ayuda` | `repeticion` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Seleccionar, ciclar, colocar, deshacer, confirmar | Sí | No | No | No | No | No | No | No |
| Saltar la animación | No | Sí | No | No | No | No | No | No |
| Acelerar (mantener Espacio) | No | Sí | No | No | No | No | No | Sí |
| Otra ronda | No | No | Sí | No | No | No | No | No |
| Siguiente ronda | No | No | No | Sí | No | No | No | No |
| Nueva partida | No | No | No | No | Sí | Sí | No | No |
| Ritmo | Sí | Sí | Sí | Sí | Sí | Sí | No | Sí |
| Copiar el registro | Sí | Sí | Sí | Sí | Sí | Sí | No | No |
| Abrir la ayuda | Sí | Sí | Sí | Sí | Sí | Sí | No | No |
| Cerrar la ayuda | No | No | No | No | No | No | Sí | No |
| Repetir la última cascada (R) | Sí | No | Sí | Sí | Sí | Sí | No | No |
| Cancelar la repetición (Intro, Escape, clic) | No | No | No | No | No | No | No | Sí |

Con el panel de ayuda abierto, `faseDeFlujo({ …, ayuda: true })` es `ayuda` pase lo que pase debajo, y solo se acepta cerrarla. `interpretarAyuda(fase, tecla)` traduce `H`/`?` (abrir, o cerrar si está abierta) y `Escape` (cerrar la ayuda o cancelar una repetición). Repitiendo, `faseDeFlujo({ …, repeticion: true })` es `repeticion` (salvo con la ayuda abierta); `Intro` y `Escape` la cancelan, `Espacio` acelera y un clic la cancela esté donde esté. Que se pueda repetir depende además de que haya una última cascada: `repeticionDisponible(fase, ultima)`.

`accionContinuar(fase)` es lo que hacen el botón del fin, `Intro` y `Espacio` en un fin: otra ronda en `fin`, siguiente ronda en `rondaGanada` y nueva partida en `partidaPerdida` y `partidaGanada` (`null` fuera de un fin). `interpretarAceptar(fase)` decide qué significa `Intro`: confirmar en `jugando`, saltar en `animando` y continuar en un fin. `interpretarEspacio(fase, repetida)` hace lo mismo con `Espacio`, salvo en `animando`, donde significa acelerar (también en sus repeticiones automáticas); fuera de la cascada una repetición automática no significa nada. Un clic durante la cascada es «saltar» esté donde esté; con la ronda terminada, solo responde el botón del fin.

**Mano.** Las fichas de la mano van en una fila centrada, en el orden de la mano: el normal es un círculo casi blanco, el pesado un círculo mayor violeta con dos puntos y el explosivo una estrella roja. Una ficha ya colocada se atenúa y la seleccionada lleva un anillo. Debajo, la línea de información (hasta dos líneas) describe el grano seleccionado («Explosivo: +1 en la celda y +1 en cada vecina»), dice «Mano completa: se confirma sola (o deshaz)» o muestra el mensaje de la última acción imposible. Debajo, una fila con «Deshacer», «Repetir» y el primario «Confirmar»; cada uno se ve apagado cuando no se puede usar. Al final, el mazo («Mazo 25 · Normal 17 · …»).

## Arquitectura

La lógica de presentación son funciones puras, sin PixiJS ni DOM, que se prueban en Node con Vitest y fast-check. PixiJS solo dibuja lo que esas funciones describen.

| Módulo | Qué hace | ¿Puro? |
| --- | --- | --- |
| `src/parametros.ts` | `leerParametros(busqueda, generarSemilla)`: parsea la URL (semilla, lado, ritmo, jugador y temblor) y devuelve los parámetros o una lista de errores tipados con su mensaje. `CASCADA`: los tiempos y efectos de la cascada con impacto. `temblorActivo(url, reducirMovimiento)`: si la pantalla puede temblar. `urlConSemilla(busqueda, semilla)`: la consulta con la semilla nueva. `semillaAleatoria()`: la semilla del navegador, que se inyecta. La semilla por defecto la da la función inyectada. | Sí |
| `src/tema.ts` | Datos del aspecto: colores, disposición adaptable, proporciones, tipografía, fichas, vista previa y botón. | Sí (solo datos) |
| `src/textos.ts` | `TEXTOS`, los textos de la interfaz; `describirGrano(tipo)`, la descripción de un grano generada de `DEFINICIONES_GRANOS`; y `describirError(error)`, el mensaje de cada error del controlador y del núcleo. | Sí |
| `src/entrada.ts` | `accionDeTecla({ tecla, ctrl, alt, meta, repetida })`: qué gesto dispara una tecla, o `null`. `sueltaAceleracion(tecla)`: si soltar esa tecla deja de acelerar (solo Espacio). | Sí |
| `src/controlador.ts` | `iniciarControlador`, `seleccionar`, `ciclar`, `colocar`, `deshacer`, `deshacerDesdeFicha` y `confirmar` sobre un estado de interfaz `{ estado, seleccionado }`. | Sí |
| `src/cascada.ts` | `construirCascada(celdasAntes, eventos, lado, umbral, multiplicadorPorOleada)`: los pasos de la animación de una tirada, con su línea de tiempo. `muestrear(cascada, tMs)`: el cuadro de un instante. `ordenDerrumbe(celdas, rejilla)`: el orden de los derrumbes dentro de una oleada. `intervaloOleada(n)` y `duracionOleada(n)`: los tiempos de una oleada de `n` celdas. `factorAceleracion`, `valorGranoFuera` y `escalaPopup`: las fórmulas de la aceleración, del valor de un grano y de la escala de los puntos flotantes. | Sí |
| `src/ritmo.ts` | `RITMOS`, los ritmos permitidos; `siguienteRitmo(actual, direccion)` y `formatearRitmo(ritmo)`. `RITMOS_BOTON` y `siguienteRitmoBoton(actual)`: los del botón del ritmo. | Sí |
| `src/gestos.ts` | Los gestos de puntero como máquina de estados: `empezarGesto`, `avanzarGesto`, `moverGesto`, `moverFicha`, `soltarGesto`, `acelera`, `celdaDeGesto` y `fichaArrastrada`. Mantener o tocar durante una cascada; arrastrar la vista previa al colocar con el dedo; arrastrar una ficha de la mano hasta una celda. `GESTOS.mantenerMs` y `GESTOS.arrastreMinimoPx`. | Sí |
| `src/autoconfirmar.ts` | La confirmación automática como cuenta atrás pura: `programarAutoconfirmacion`, `avanzarAutoconfirmacion` y `progresoAutoconfirmacion`. `AUTOCONFIRMAR.esperaMs`. | Sí |
| `src/compas.ts` | `pulso`, `salto`, `notaDe`, `sumarFiebre`, `bpmDeRonda`: el compás, la nota de cada ficha soltada y la barra de fiebre. | Sí |
| `src/golpeSeco.ts` | `registrarGolpes`, `pasarTiempo` y `zoomActual`: congelado (hit-stop) y empujón de zoom por golpe y por caída. | Sí |
| `src/progreso.ts` | Monedas y racha: `cobrarDia`, `premioRacha`, `monedasDeRonda`, `diaCivil` (días de calendario sin `Date`), `leerProgreso` y `guardarProgreso`. | Sí |
| `src/diario.ts` | `semillaDiaria(fecha)`, `fechaDiaria`, `leerMejorDiario` y `anotarDiario`: la semilla del día y el mejor resultado guardado. | Sí |
| `src/opcionesFin.ts` | `opcionesFin(estado, partida)`: los botones grandes del fin (poderes al ganar; «Revivir» y «Nueva partida» al perder sin haber revivido), cada uno con su continuación. | Sí |
| `src/partida.ts` (poderes) | `ofertaPoderes(partida)`, `siguienteRonda(partida, poder)` y `configDeRondaActual`, que aplica `aplicarPoderes` del núcleo. `PODERES_OFRECIDOS` (3). | Sí |
| `src/guardado.ts` | `guardarPartida`, `leerPartida`, `borrarPartida` y `retomarPartida`: la partida guardada en el `Almacen`, con `serializar`/`deserializar` del núcleo y validada al leer. Nunca lanzan. | Sí (con el almacén inyectado) |
| `src/flujo.ts` | `faseDeFlujo`, `permitida`, `accionContinuar`, `esFinDeRonda`, `interpretarAceptar` e `interpretarEspacio`: las fases del flujo, qué entrada acepta cada una y cuándo termina una ronda. | Sí |
| `src/registro.ts` | `RegistroRonda` (versión 3) y el seguimiento de la ronda en curso: `seguimientoNuevo`, `seguirConfirmacion`, `seguirDeshacer`, `seguirRepeticion`, `seguirAyuda`, `excluirTiempo`, `cerrarRegistro`, `marcarPidioOtra`, `idSesion`, `esRegistro` y `leerRegistro` (que también lee los de las versiones 1 y 2). | Sí |
| `src/sesion.ts` | `resumenSesion(registros)`: rondas, ganadas, perdidas, rachas, cuántas pulsaron continuar, partidas jugadas y mejor ronda alcanzada. | Sí |
| `src/partida.ts` | El flujo de una partida: `crearPartida`, `terminarRonda`, `siguienteRonda`, `partidaTerminada`, `configDeRondaActual`, `configSiguiente`, `semillaDeRonda` y `resumenPartida`. | Sí |
| `src/almacenamiento.ts` | `leerRegistros` y `guardarRegistros` sobre un `Almacen` inyectado (en el navegador, `localStorage`). Nunca lanzan. | Sí (con el almacén inyectado) |
| `src/exportacion.ts` | `aCsv(registros)` y `copiarAlPortapapeles(texto, navegador)`, con el navegador inyectado. | Sí (con el navegador inyectado) |
| `src/rondas.ts` | `empezarJuego(modo, semilla)`, `rondaJuegoDePartida(partida)`, `rondaDePartida(partida)` y `nuevaRonda({ lado, semilla })`: una ronda nueva con su estado de interfaz inicial, o el error. | Sí |
| `src/indicadores.ts` | `proporcionMedidor`, `colorMedidor`, `puntosMostrados`, `describirIndicadores`, `fichasTiradas`, `suavizar` e `intensidadPulso`. | Sí |
| `src/reproductor.ts` | `crearReproductor`, `avanzar`, `saltar`, `cuadroActual` y `terminado`: el tiempo de una cascada, inmutable. `ritmoEfectivo(ritmo, acelerando)`: el ritmo del reloj, ×4 mientras se mantiene Espacio. | Sí |
| `src/previsualizacion.ts` | `calcularPrevistas(estado)`: la rejilla proyectada y los granos previstos por celda. `calcularPrevistasConCandidata(estado, indice, celda)`: lo mismo con una colocación hipotética más, y aparte lo que añade solo ella. | Sí |
| `src/disposicion.ts` | `medidas(ventana)` y `orientacionDe(ventana)`: el toque, el texto y la orientación. `disponer(ancho, alto, lado)`: el tablero y cada celda. `disponerMano(ventana, n)`, `disponerIndicadores`, `disponerFinDeRonda`, `disponerReanudar` y `disponerAyuda`: las demás piezas. `disponerPantalla(ventana, lado, fichas, conRepetir)`: toda la disposición de una ronda. `lineasEstimadas`, `tamanoTexto` y `tamanoLinea`: el tamaño de letra que cabe. `celdaEn`, `celdaCercanaEn`, `fichaEn` y `boton…En`: qué hay bajo un punto. | Sí |
| `src/vista.ts` | `describirCeldas(celdas, umbral, previstas?, candidatas?)`: posición lógica, carga, puntos sólidos, fantasma y de la candidata, número de respaldo, colores e inestabilidad actual, prevista y prevista solo por la candidata de cada celda. Recibe matrices, no el estado, para reutilizarla en las animaciones. | Sí |
| `src/repeticion.ts` | `ultimaCascada`, `repeticionDisponible`, `empezarRepeticion`, `avanzarRepeticion`, `cancelarRepeticion` y `terminarRepeticion`: la repetición de la última cascada, solo visual. | Sí |
| `src/preferencias.ts` | `crearPreferencias(almacen)`: si ya se vio la ayuda y cuántas cascadas se han visto, guardadas en el almacén o, si falla, en memoria. `leerContador`. | Sí (con el almacén inyectado) |
| `src/juego.ts` | `crearJuego`: el controlador del juego (fin de ronda, continuar, registro, sesión, ayuda de la primera visita y guía de las primeras cascadas) sobre la interfaz de escena `EscenaJuego`, un `Almacen` y un `EntornoJuego` inyectados. `continuacionValida`. Los tipos `Ronda`, `InfoSesion` y `Continuacion`. | Sí (con la escena, el almacén y el entorno inyectados) |
| `src/render.ts` | `crearEscena(contenedor, opciones)`: crea la aplicación de PixiJS ajustada al contenedor (que descuenta las zonas seguras) y a la densidad de píxeles, cumple `EscenaJuego` (`mostrarRonda`, `fijarSesion`, `mostrarMensaje`, `abrirAyuda` y `ofrecerReanudar`), atiende el puntero (con `gestos.ts`) y el teclado, reproduce las cascadas con el ticker y redibuja tras cada acción, en cada cuadro de una cascada y al redimensionar. Es el único módulo que importa PixiJS. | No |
| `src/main.ts` | Punto de entrada y pegamento: lee los parámetros, crea el controlador del juego y la escena y los conecta, o muestra el error. | No |

**Controlador puro y dibujo.** `controlador.ts` decide qué acción del núcleo dispara cada gesto y qué grano queda seleccionado; `entrada.ts` traduce las teclas a gestos; `render.ts` solo pasa el puntero y el teclado a esas funciones, muestra el mensaje de los errores y vuelve a dibujar. El controlador usa solo la interfaz pública de `core`, nunca lanza ni muta, y todas sus funciones salvo `iniciarControlador` devuelven un `Resultado` con el nuevo estado de interfaz y los eventos del núcleo:

- `iniciarControlador(estado)` devuelve directamente `{ estado, seleccionado }` con el primer grano sin colocar (o `null`), porque no puede fallar.
- `seleccionar(ui, indice)` selecciona un grano de la mano sin colocar; con un índice colocado, fuera de rango o no entero devuelve `GranoNoSeleccionable`. No cambia el estado del núcleo.
- `ciclar(ui, direccion)` pasa a la ficha sin colocar siguiente (`+1`) o anterior (`−1`), de forma circular. Sin granos sin colocar no hace nada; nunca falla.
- `colocar(ui, x, y)` aplica `Colocar` con el grano seleccionado y sigue la regla de selección. Sin grano seleccionado devuelve `SinGranoSeleccionado`; los errores del núcleo (`CeldaFueraDeRejilla`, `FaseIncorrecta`…) se devuelven tal cual.
- `deshacer(ui)` aplica `Deshacer` y selecciona el grano que acaba de quedar libre; sin colocaciones devuelve `NadaQueDeshacer` del núcleo.
- `deshacerDesdeFicha(ui, indice)` equivale a `deshacer` si ese grano es el último colocado (el último de `ordenColocacion`); si está colocado pero no es el último, devuelve `NoEsLaUltimaColocacion`; si no está colocado, `GranoNoColocado`.
- `confirmar(ui)` aplica `Confirmar` y devuelve además `estadoAntes`, cuya rejilla es el punto de partida de la cascada. En el estado de interfaz nuevo se selecciona el primer grano de la mano nueva, o ninguno si la ronda terminó. Con la mano incompleta devuelve `ManoIncompleta` del núcleo.
 Las pruebas comprueban que cualquier secuencia de gestos deja el mismo estado que aplicar a mano las acciones del núcleo equivalentes, que ese estado pasa `validarEstado` y que `seleccionado` es siempre `null` (solo con la mano completa) o un grano sin colocar.

`describirError` es exhaustiva sobre los errores del controlador y del núcleo: un `switch` con comprobación `never` y una tabla `Record<MotivoIlegal, string>`, así que un error nuevo no compila hasta tener su mensaje.

**Vista previa.** En el núcleo, `Colocar` es provisional: asigna una celda al grano, pero la rejilla no cambia hasta `Confirmar`. `calcularPrevistas(estado)` toma las colocaciones de la mano y llama a `aplicarAdiciones`, la misma función del núcleo que usa `Confirmar`, así que no duplica ninguna regla de los granos (los vecinos del explosivo, lo que cae fuera…). Devuelve la rejilla proyectada y los granos previstos por celda (proyectada menos actual). Las pruebas la comparan celda a celda con los `AdicionAplicada` de un `Confirmar` real. La vista previa no incluye los derrumbes, que se verán con las animaciones.

`describirCeldas` dibuja en cada celda `carga + previstos` puntos con la disposición tipo dado de ese total: los primeros `carga` son sólidos y el resto son fantasma (solo el contorno). Desde 10 en total vuelve el número de respaldo, con el total. Una celda estable que la vista previa llevaría a `umbral` o más se marca `inestablePrevista` y lleva un doble contorno.

**Candidata.** `calcularPrevistasConCandidata(estado, indice, celda)` añade a las colocaciones ya hechas una colocación hipotética del grano seleccionado en la celda del ratón y llama otra vez a `aplicarAdiciones`, sin pasar por `aplicar` ni tocar el estado. Devuelve la proyección, las previstas totales y, aparte, las que añade solo la candidata. Sin grano seleccionado (o si ya está colocado) o con la celda fuera de la rejilla, devuelve lo mismo que `calcularPrevistas`. Las pruebas la comparan con colocar de verdad ese grano y calcular las previstas. En `describirCeldas`, los últimos fantasmas de cada celda son los de la candidata (`candidata: true`), y `inestablePorCandidata` marca las celdas que solo la candidata vuelve inestables.

**La animación como función pura del tiempo.** La cascada no se anima con estado mutable ni con temporizadores: se describe con datos y se muestrea.

1. **Pasos.** `construirCascada(celdasAntes, eventos, lado, umbral, multiplicadorPorOleada)` recorre los eventos de `Confirmar` en el orden de la especificación y devuelve los pasos, cada uno con su instante de inicio y su duración al ritmo 1:
   - `adicion` (300 ms, del tema), si hay `AdicionAplicada`: la rejilla antes y después de sumar los granos colocados, y las celdas afectadas;
   - una `oleada` por cada oleada del núcleo, con su línea de tiempo (ver «La cascada con impacto»): la rejilla al empezar y al terminar, las celdas en el orden de `ordenDerrumbe`, un derrumbe por celda con su instante y sus cuatro vuelos (`{ desde, hacia, fuera, direccion, salida, llegada }`, en el orden arriba, derecha, abajo, izquierda), los `GranoFuera` de la oleada y, aparte, sus salidas con el instante en que cuentan (`llegada`) y la vida de su punto flotante.

   Para reconstruir las rejillas solo usa la geometría y lo que dicen los eventos: cada celda de la oleada pierde 4 y envía 1 en cada dirección, y los granos que caen fuera son los de sus `GranoFuera`. La rejilla al terminar cada oleada es la del calendario paralelo del núcleo: por la propiedad abeliana, el orden de los derrumbes dentro de una oleada no la cambia. Si los eventos no cuadran (un `GranoFuera` que no vale `100 + multiplicadorPorOleada × (k − 1)`, unos totales de `OleadaTerminada` o `TiradaResuelta` que no coinciden con sus `GranoFuera`, un `Derrumbe` fuera de su `OleadaIniciada`, una dirección desconocida, un `GranoFuera` que falta o sobra, una cascada que acaba con celdas inestables…) devuelve el error `CascadaInvalida`, sin lanzar. La duración total es el final del último paso o, si es más tarde, el de los puntos flotantes y temblores que siguen tras él.
2. **Cuadros.** `muestrear(cascada, tMs)` es una función pura del instante (acotado a `[0, duración total]`; NaN cuenta como 0). Devuelve la carga que se muestra en cada celda, los granos en vuelo (posición en unidades de celda, si salen del tablero y su opacidad), las alertas de la anticipación (celda e intensidad de 0 a 1), los impactos (celda y avance de su pulso), las celdas que alcanzan el umbral (`inestables`, con la intensidad de su pulso), las apariciones de la adición, los puntos flotantes, la etiqueta de la oleada en curso (o `null`), los puntos de la tirada hasta ese instante (`puntosTirada`, que al final valen los `puntosGanados` de `TiradaResuelta`) y el desplazamiento del temblor. En la adición la carga sube grano a grano. En una oleada, la carga de cada celda es «la de al empezar la oleada − 4 por su derrumbe si ya ocurrió + 1 por cada grano que ya le llegó»; los granos vuelan con la curva de aceleración del tema hasta el centro de la vecina, o hasta algo más allá del borde, desvaneciéndose en el último tramo. Cada suceso cuenta desde su instante inclusive, y un instante en la frontera entre dos pasos pertenece al que empieza. En 0 el cuadro es la rejilla anterior y en la duración total, exactamente la final. Los granos no se crean ni se pierden en vuelo: en una oleada, las cargas mostradas más los granos en vuelo más los que ya salieron suman lo de al empezar.
3. **Reproductor.** `crearReproductor(cascada)` empieza en 0; `avanzar(rep, dtMs, ritmo = 1)` suma `dtMs × ritmo` (un valor negativo, NaN o infinito cuenta como 0); `saltar(rep)` lo lleva al final; `cuadroActual(rep)` y `terminado(rep)` lo leen. Cada operación devuelve un reproductor nuevo. El render le pasa el `deltaMS` del ticker de PixiJS y `ritmoEfectivo(ritmo, acelerando)` (el ritmo actual, por 4 mientras se mantiene Espacio), y dibuja el cuadro actual. Un ritmo inválido (0, negativo, NaN o infinito) no avanza.

**La cascada con impacto (T3.6).** Dentro de cada oleada `k` la línea de tiempo es, con todos los tiempos de `CASCADA` multiplicados por `factorAceleracion(k)`:

1. **Anticipación** (`anticipacionMs`, 260 ms): la rejilla no cambia y las celdas que van a caer pulsan en el color de inestable y crecen hasta un `escalaAnticipacion` (8 %).
2. **Derrumbes, de dentro hacia afuera.** `ordenDerrumbe` pone primero la celda más cercana al centro geométrico de la rejilla (distancia euclídea; con lado par el centro cae entre las cuatro celdas centrales), en empate la que tiene más granos al empezar la oleada, y si aún empatan, por filas y columnas. Las distancias se comparan en enteros (el doble de cada coordenada), así que el orden es exacto. El primer derrumbe cae al acabar la anticipación y cada uno empieza un intervalo después del anterior (`intervaloCeldasMs`, 110 ms); los vuelos de derrumbes seguidos se solapan.
3. **Cada derrumbe:** la celda pierde sus 4 granos en ese instante y hace un pulso de impacto (`pulsoImpactoMs`, 200 ms: crece hasta un `escalaImpacto`, 18 %, y lanza un destello claro que se apaga). Sus cuatro granos vuelan (`vueloGranoMs`, 260 ms) a cada vecina; los que salen del tablero viajan hacia fuera y se desvanecen.
4. **Llegada:** al llegar un grano a su vecina, su contador sube en ese instante; si alcanza el umbral, la celda empieza a pulsar en el color de inestable (`periodoInestableMs`, 500 ms). Los granos que salen del tablero en un derrumbe forman un punto viajero cuando terminan de salir; sus puntos suben al marcador de la tirada y al medidor cuando llega.
5. **Pausa** (`pausaEntreOleadasMs`, 160 ms) tras el último vuelo, antes de la anticipación de la oleada siguiente.

Cada oleada tiene un presupuesto (`presupuestoOleadaMs`, 2400 ms) para todo lo anterior. Si con el intervalo base no cabe, `intervaloOleada(n)` lo comprime a `(presupuesto − anticipación − vuelo − pausa) / (n − 1)`, sin bajar de `intervaloCeldasMinimoMs` (20 ms). Una prueba comprueba que con ese mínimo cabe la oleada más grande posible (las 81 celdas del lado 9).

**Temblor.** Al llegar el último grano de una oleada con `temblor.umbralDerrumbes` (6) derrumbes o más, el tablero y los puntos flotantes tiemblan durante `temblor.duracionMs` (260 ms, por el factor de la oleada): una oscilación de `temblor.frecuenciaHz` (28 Hz) en los dos ejes, desfasados, que se amortigua desde `temblor.amplitud` (0,06 celdas) hasta 0. `muestrear` da siempre el desplazamiento; el render solo lo aplica si `temblorActivo` lo permite: `?temblor=0` o `prefers-reduced-motion: reduce` lo apagan.

**Parámetros de la cascada.** Todos están en `CASCADA`, en `src/parametros.ts`, con un comentario sobre qué se nota al subirlos o bajarlos:

| Parámetro | Valor | Qué controla |
| --- | --- | --- |
| `anticipacionMs` | 260 | Pausa con las celdas marcadas antes del primer derrumbe. |
| `intervaloCeldasMs` | 110 | Tiempo entre el inicio de dos derrumbes seguidos. |
| `intervaloCeldasMinimoMs` | 20 | Mínimo de ese intervalo al comprimir una oleada grande. |
| `vueloGranoMs` | 260 | Vuelo de un grano hasta la vecina o fuera del tablero. |
| `pulsoImpactoMs` | 200 | Duración del pulso de impacto. |
| `escalaImpacto` | 0,18 | Aumento máximo de la celda en el impacto. |
| `escalaAnticipacion` | 0,08 | Aumento máximo de las celdas marcadas en la anticipación. |
| `pausaEntreOleadasMs` | 160 | Pausa tras el último vuelo de una oleada. |
| `presupuestoOleadaMs` | 2400 | Duración máxima de una oleada. |
| `puntosViajeros.esperaMs` | 200 | Lo que espera un punto en su celda antes de viajar. |
| `puntosViajeros.viajeMs` | 450 | Lo que tarda en llegar al medidor. |
| `puntosViajeros.curva` | `entradaSalidaCuadratica` | Curva del viaje. |
| `periodoInestableMs` | 500 | Período del pulso de las celdas que alcanzan el umbral. |
| `factorAcelerar` | 4 | Multiplicador del reloj mientras se mantiene Espacio. |
| `temblor.umbralDerrumbes` | 6 | Derrumbes mínimos de una oleada para temblar. |
| `temblor.amplitud` | 0,06 | Desplazamiento máximo, en lados de celda. |
| `temblor.duracionMs` | 260 | Duración del temblor. |
| `temblor.frecuenciaHz` | 28 | Oscilaciones por segundo. |

Una oleada de una sola celda dura 680 ms al ritmo 1 (frente a 480 ms antes de T3.6, con la alerta y el derrumbe de todas las celdas a la vez); una de 5 celdas, 1120 ms.

**Objetos persistentes.** Durante una cascada solo se redibuja el tablero en cada cuadro; la mano se dibuja una vez al empezar. Los puntos viajeros usan una reserva de objetos de texto: se crean la primera vez que hacen falta, como mucho `cotaPuntosVivos(9)` (64), y se reutilizan cambiando su texto, posición y escala. La cota se calcula, no se elige a ojo: en una oleada nace como mucho un punto por celda del perímetro (`4 × lado − 4`), y un punto vive `espera + viaje` por el factor de su oleada; como cada oleada dura al menos `anticipación + vuelo + pausa` por su factor y cada factor es al menos 0,9 veces el anterior, solo pueden coincidir los puntos de `m` oleadas seguidas, con `m` el menor número para el que el hueco hasta la oleada `m` supera esa vida (2 con los valores actuales). Una propiedad lo comprueba con partidas de los lados 3 a 6, rejillas densas aleatorias de hasta 9 × 9 y los tres modos (normal, guiada y repetición). Los textos de la banda superior (semilla, etiqueta y ritmo) también son persistentes.

Mientras se anima, las celdas se dibujan con el color de su carga (aunque tengan 4 o más) y los puntos tipo dado de la carga mostrada; lo inestable se ve con el parpadeo (el de la anticipación o el de las celdas que alcanzan el umbral, el mayor de los dos). Las celdas que crecen (aparición, anticipación o impacto) se dibujan por encima de sus vecinas. Los granos en vuelo son círculos claros con contorno oscuro y las celdas que reciben granos en la adición crecen un poco y vuelven a su tamaño. Si la cascada no se pudiera construir, se muestra el estado nuevo sin animación y un mensaje de error interno.

**Disposición.** Hay dos disposiciones, según la orientación de la ventana (`orientacionDe`: horizontal si es más ancha que alta, también en escritorio). Casi todo se mide en «toques» (`medidas(ventana)`): el toque crece con el menor lado de la ventana y no baja de 44 px, y el texto no baja de 14 px, con cualquier ventana de al menos 320×480 (o 480×320 en horizontal); en una más pequeña todo se reduce en proporción. Los márgenes y huecos también son fracciones del toque.

- **Vertical:** arriba, los indicadores en tres filas (el texto de la partida, en hasta dos líneas, y el «?»; la etiqueta de cadena y el botón del ritmo; la barra del medidor, su texto «P / M» y las tiradas). Abajo, la mano: la fila de fichas, la descripción en dos líneas, la fila de botones (Deshacer, Repetir y Confirmar, de un toque de alto) y el mazo en dos líneas. El tablero, en medio, es el mayor cuadrado que cabe.
- **Horizontal:** arriba, los indicadores en dos filas (el texto, la etiqueta, el ritmo y el «?»; debajo, el medidor, con la barra solo sobre el tablero). Debajo, el tablero a la izquierda, con una holgura a cada lado (`holguraTablero`, 0,2 de su lado) para que los puntos viajeros que nacen en el borde no lleguen al panel, y el panel de la mano a la derecha, con la misma pila que en vertical, centrada.

Las celdas son cuadradas e iguales, con un hueco proporcional a su tamaño, y el tablero queda centrado en su zona. Con una ventana de tamaño 0 todo mide 0, nunca NaN. Las celdas se indexan `celdas[y][x]`, igual que la rejilla del núcleo. El radio de las fichas es como mucho `radioFicha` toques y menor si no caben. `celdaEn`, `fichaEn` y `boton…En` usan los mismos rectángulos que se dibujan; para el dedo, `celdaCercanaEn` da la celda más cercana dentro del tablero, también en los huecos.

**Texto.** Los textos largos (el de la partida, la descripción, el mazo, la narración y los paneles) se parten en líneas al ancho de su rectángulo (`wordWrap` de PixiJS) con el mayor tamaño hasta el del tema que cabe según `lineasEstimadas`, una estimación conservadora (caracteres de 0,6 veces el tamaño). Los paneles (fin, partida guardada y ayuda) se disponen en columnas centradas con piezas de alto en píxeles (título, líneas y botones de un toque); si no caben, todo se reduce en proporción y el tamaño del texto con ello. Las pruebas comprueban, en varias ventanas de móvil, tableta y escritorio y con propiedades, que todo cabe sin solaparse y que se cumplen los mínimos desde 320×480 y 480×320.

**Celdas.** Cada celda es un rectángulo redondeado con un color según su carga (0 a 3; una carga mayor pero estable usa el de 3). Una celda con `umbral` granos o más se marca como inestable y usa su propio color. Fuera de una animación no debería verse ninguna, porque el núcleo siempre deja la rejilla estable.

**Granos.** Cada grano es un punto dentro de la celda, con una disposición tipo dado. `describirCeldas` da los centros relativos al centro de la celda y en fracciones de su lado (entre −0,5 y 0,5), más un radio común; `render.ts` solo los escala al tamaño de la celda. Con `d` el desplazamiento del tema (0,25):

| Granos | Puntos |
| --- | --- |
| 0 | Ninguno. |
| 1 | Centro. |
| 2 | Diagonal: `(−d, −d)` y `(d, d)`. |
| 3 | La diagonal y el centro. |
| 4 | Las cuatro esquinas `(±d, ±d)`. |
| 5 | Las cuatro esquinas y el centro. |
| 6 | Dos columnas de tres, en `x = ±d`. |
| 7 | Las dos columnas y el centro. |
| 8 | La cuadrícula de 3×3 sin el centro. |
| 9 | La cuadrícula de 3×3 completa. |
| 10 o más | Sin puntos: la carga va como número de respaldo, centrado y del color de los puntos. |

Todas las disposiciones son simétricas respecto al centro (no cambian al girarlas 180 grados). Con `d = 0,25` y radio 0,085 la cuadrícula de 3×3 cabe sin que los puntos se toquen (separación 0,25 ≥ 2 × 0,085) ni se salgan (0,25 + 0,085 ≤ 0,5), así que de 7 a 9 no hace falta un desplazamiento menor. Las pruebas comprueban estas condiciones para 0 a 9 granos con los valores del tema.

## Cambiar el aspecto

Todo el aspecto vive en `src/tema.ts`, en el objeto `TEMA`:

- **`colores`:** fondo, celdas por carga, celda inestable, puntos de grano, texto, contorno de los fantasmas sobre la celda vacía y color del mensaje de error. La paleta vívida inicial:

  | Uso | Color |
  | --- | --- |
  | Fondo | `#0A0420` |
  | Celda vacía (carga 0) | `#22144D` (la propuesta era `#1A0F3D`, pero su contraste con el fondo, 1,12, no llegaba al mínimo de 1,2) |
  | Carga 1 | `#00E5FF` (cian) |
  | Carga 2 | `#FFE600` (amarillo eléctrico) |
  | Carga 3 | `#FF2E93` (rosa intenso) |
  | Inestable | `#FF3D00` (naranja rojizo) |
  | Puntos de grano y número de respaldo | `#0A0420` |
  | Texto de la banda superior y de la descripción | `#F5F0FF` (en negrita arriba) |
  | Puntos fantasma | Contorno `#0A0420`; sobre la celda vacía, `#F5F0FF` |
  | Contorno de inestable prevista | Trazo `#FF3D00` y filete interior `#0A0420` |
  | Ficha normal, pesada y explosiva | `#F5F0FF`, `#B388FF` y `#FF1744` |
  | Botón Deshacer activo | Fondo `#F5F0FF` y texto `#0A0420` |
  | Botón Confirmar activo (primario) | Fondo `#00E5FF` y texto `#0A0420` |
  | Botones desactivados | Fondo `#22144D` y texto `#6F6596` |
  | Granos en vuelo | Relleno `#F5F0FF` con contorno `#0A0420` |
  | Parpadeo de alerta | `#FF3D00` (el de inestable), con opacidad hasta 0,85 |
  | Destello de impacto | `#F5F0FF`, con opacidad de 0,7 que baja hasta 0 |
  | Mensajes de error | `#F1A08A`, en la línea de información y en la página de error de inicio |
- **`granos`:** el desplazamiento de la disposición tipo dado y el radio de los puntos, en fracciones del lado de la celda, el grosor del contorno de los fantasmas, en fracción de su radio, y el estilo de los fantasmas de la candidata: un contorno más fino (0,2 frente a 0,3) con opacidad 0,65. El contorno de inestable prevista no se atenúa con la candidata, porque es un aviso.
- **`contornoPrevisto`:** los dos colores del contorno de una celda inestable prevista y su grosor.
- **`mano`:** hueco entre fichas, radio de las esquinas de los botones, tamaño máximo de su texto (relativo a su alto) y opacidad de la mano bloqueada.
- **`fichas`:** forma (`circulo` o `estrella`), color, escala y puntos de cada tipo; opacidad de las colocadas, anillo de la seleccionada y forma de la estrella.
- **`boton`** y **`botonPrimario`:** colores de Deshacer y de Confirmar, activos y desactivados. `mano.alfaBloqueada` es la opacidad de fichas y botones durante la cascada y con la ronda terminada.
- **`animacion`:** duración de la adición (300 ms; los tiempos de las oleadas están en `CASCADA`, en `parametros.ts`), curva de aceleración del vuelo (`lineal`, `entradaSalidaCuadratica` o `entradaSalidaCubica`), pulsos y opacidad del parpadeo, color y opacidad del destello de impacto, distancia que recorren los granos que salen (1,1 celdas) y tramo final en que se desvanecen, aumento de las celdas que reciben granos, y radio, relleno y contorno de los granos en vuelo.
- **`animacion.aceleracion`:** `razon` (0,9) y `minimo` (0,4) de la aceleración progresiva, que multiplica todos los tiempos de cada oleada.
- **`animacion.popups`:** relleno amarillo `#FFE600` y contorno oscuro `#0A0420` de los puntos viajeros, tamaño del texto al nacer relativo a la celda (0,3), crecimiento por oleada (0,15) con su tope (2) y tamaño al llegar, relativo al alto de la barra del medidor (`tamanoLlegada`, 1).
- **`bandaSuperior`:** tamaño y colores de la etiqueta de cadena (`#F5F0FF`, con el multiplicador en `#FFE600`) y tamaño y color del texto de ritmo (`#B8AEE0`), relativos al alto de su rectángulo.
- **`indicadores`:** el medidor (barra `#22144D`, relleno por tramos `#00E5FF`, `#FFE600` y `#FF2E93`, texto `#F5F0FF` y constante del suavizado, 180 ms); las fichas de tiradas (llenas `#F5F0FF`, vacías con contorno `#6F6596`); el texto del mazo (`#B8AEE0`); y el contorno de celda cargada (`#F5F0FF`, la mitad del hueco entre celdas, opacidad de 0,5 a 1 con un período de 1200 ms).
- **`finDeRonda`:** el velo (`#0A0420` con opacidad 0,92), el color del título (ganada `#FFE600`, perdida `#FF2E93`) y el del texto del resultado (`#F5F0FF`). El botón de continuar («Otra ronda», «Siguiente ronda» o «Nueva partida») usa `botonPrimario`. Las estadísticas de la sesión y la pista de copiar usan el texto secundario (`#B8AEE0`). Su disposición la da `disponerFinDeRonda(ventana, { conRepetir, conPista, lineas })`: el velo cubre todo lo que hay bajo los indicadores (el tablero y la mano) y, dentro, una columna centrada con el título, las cuatro líneas del resultado (la primera en negrita y la de la sesión con el texto secundario; cada una con las líneas que ocupa y una vacía, ninguna), el botón de continuar, el de «Repetir» si hay una última cascada (debajo en vertical; a su izquierda en horizontal) y, con teclado, la pista de copiar. `botonContinuarEn` y `botonRepetirFinEn` dicen si un punto cae en cada botón. El panel de la partida guardada (`disponerReanudar`) usa el mismo velo y la misma columna.

Los ritmos permitidos están en `RITMOS`, en `src/ritmo.ts`.
- **`disposicion`:** la disposición adaptable (`ParametrosDisposicion`): el toque mínimo (44 px) y el texto mínimo (14 px), garantizados desde la ventana mínima (320×480 o 480×320); cuánto crecen con la ventana (el toque, 0,075 del menor lado; el texto, 0,32 del toque); el margen (0,25 toques) y el hueco (0,15); el ancho de carácter (0,6) y el interlineado (1,3) con que se estima el texto; en horizontal, el ancho mínimo del panel de la mano (6,8 toques) y la holgura del tablero (0,2); y los tamaños en toques del radio de las fichas (0,575), el botón del ritmo (2,4), las tiradas (2,2), la fila del medidor (0,6) y el ancho máximo de un botón de la mano (4).
- **`proporciones`:** hueco y radio de las celdas y tamaño del número de respaldo, relativos al lado de la celda.
- **`tipografia`:** la fuente del sistema y el peso del número de respaldo y del texto de la banda superior.

La disposición de los puntos (qué posiciones ocupa cada cantidad de granos) está en `PATRONES_GRANOS`, en `src/vista.ts`, en unidades del desplazamiento.

Los textos de la interfaz están en `src/textos.ts`. La descripción de cada grano no se escribe a mano: `describirGrano` la genera de sus adiciones (la celda, las cuatro vecinas, las cuatro diagonales y cada vecina suelta por su dirección), con un respaldo genérico («+3 granos repartidos en 2 celdas») si no sabe nombrar algún desplazamiento. Así, un tipo nuevo tiene texto sin tocar código.

Los colores son provisionales: el arte definitivo sustituirá el tema sin tocar la lógica. Para que no pueda dejar una paleta ilegible sin que salte un fallo, `test/contraste.test.ts` comprueba con la razón de contraste de WCAG:

- los puntos contra cada celda con color (cargas 1 a 3 e inestable): al menos 4,5;
- esas celdas contra el fondo: al menos 3; la celda vacía contra el fondo: al menos 1,2;
- el texto de la banda superior contra el fondo: al menos 7;
- el doble contorno de una inestable prevista contra el fondo y contra cada celda estable: al menos 3 con uno de sus dos trazos (ningún color único puede contrastar a la vez con el fondo oscuro, el amarillo y el rosa);
- los puntos fantasma contra la celda en la que se dibujan, de carga 0 a 5: al menos 3 (nunca se dibujan sobre el fondo);
- cada ficha contra el fondo: al menos 3; el botón Deshacer activo contra el fondo, al menos 3, y su texto, al menos 4,5;
- los fantasmas de la candidata, mezclados con su opacidad sobre la celda en la que se dibujan, de carga 0 a 5: al menos 3;
- el mensaje de error contra el fondo: al menos 4,5;
- los granos en vuelo contra el fondo y contra cada color de celda: en el peor caso, el relleno o el contorno llega a 3;
- el botón Confirmar activo contra el fondo y su texto: al menos 4,5;
- el relleno de los puntos flotantes contra el fondo: al menos 4,5; con su contorno, contra cada color de celda: en el peor caso, 3;
- la etiqueta de cadena (y su multiplicador resaltado) contra el fondo: al menos 7; el texto de ritmo: al menos 4,5;
- cada relleno del medidor contra la barra: al menos 3; la barra contra el fondo: al menos 1,2; los textos del medidor y del mazo contra el fondo: al menos 4,5; las fichas de tiradas contra el fondo: al menos 3;
- el contorno de celda cargada contra la celda de carga 3 y contra el fondo: al menos 3; y, en el punto más tenue del pulso, mezclado sobre el fondo donde se dibuja, también 3;
- en el fin de ronda, contra el velo mezclado sobre el fondo y sobre cada color de celda (peor caso): los títulos de ganada y perdida, el texto del resultado y el secundario (estadísticas y pista), al menos 4,5; el botón de continuar, al menos 3, y su texto sobre el botón, al menos 4,5.

## Registro local y pruebas con personas

Para medir las pruebas con personas (la puerta de H3: 10 rondas seguidas sin bonus y al menos 2 personas más que pidan otra ronda), el cliente guarda un registro de cada ronda terminada. **Es solo local:** se guarda en el `localStorage` de este navegador y nunca sale del dispositivo. No hay red, servidores ni analítica; lo único que se guarda es este registro.

**Campos de cada ronda** (`RegistroRonda`, versión 3), en el orden de las columnas del CSV:

| Campo | Qué es |
| --- | --- |
| `version` | Versión del formato del registro (3). |
| `sesion` | Identificador de la sesión: 8 caracteres hexadecimales aleatorios (`crypto.getRandomValues`) generados al cargar la página. |
| `jugador` | La etiqueta de `?jugador=`, o vacío. |
| `indice` | Número de la ronda en la sesión, desde 1, contando todas las partidas. |
| `semilla`, `lado` | Los de la ronda (en una partida, la semilla derivada de la de la partida): con ellos, la meta y las mismas jugadas se reproduce. |
| `resultado` | `ganada` o `perdida`. |
| `puntos`, `meta` | En centésimas, del estado final. |
| `tiradasUsadas`, `tiradasTotales` | Confirmaciones hechas y tiradas de la ronda. |
| `oleadasMax` | La mayor cantidad de oleadas en una sola tirada. |
| `avalanchaMax` | El mayor número de derrumbes en una sola tirada (sumando todas sus oleadas). |
| `deshacer` | Cuántas veces se usó Deshacer, también desde una ficha. |
| `duracionMs` | Desde que empieza la ronda hasta que se llega al fin de ronda (tras la última cascada). |
| `pidioOtra` | `true` si, al terminar, el jugador **pulsó continuar** (botón, `Intro` o `Espacio`; hasta T3.8b, también `R`): otra ronda en práctica, siguiente ronda o nueva partida. Conserva el nombre de la versión 1, en la que solo existía «otra ronda». La última ronda de cada sesión queda en `false` porque el jugador se fue. |
| `fecha` | Fecha del cierre, en ISO 8601. |
| `partida` | Índice de la partida dentro de la sesión, desde 1; vacío en modo práctica. (Nuevo en la versión 2.) |
| `rondaPartida` | Número de la ronda dentro de su partida, de 1 a 8; vacío en modo práctica. (Nuevo en la versión 2.) |
| `modo` | `partida` o `practica`. (Nuevo en la versión 2.) |
| `repeticiones` | Cuántas veces se vio otra vez la última cascada (`R`) durante la ronda, también en su pantalla de fin. (Nuevo en la versión 3.) |
| `ayudaAbierta` | Cuántas veces se abrió el panel de ayuda durante la ronda, también en su pantalla de fin, contando la apertura automática de la primera visita. (Nuevo en la versión 3.) |

Al llegar al fin de ronda se cierra su registro (`cerrarRegistro`, con `pidioOtra` en `false`), se añade a la lista y se guarda. Al continuar desde el fin (otra ronda, siguiente ronda o nueva partida), el último registro se marca con `pidioOtra` (`marcarPidioOtra`) y se vuelve a guardar. Las estadísticas en pantalla (`resumenSesion`) solo cuentan los registros de la sesión actual; el CSV incluye todos los guardados.

**Versiones.** Los registros de las versiones 1 (de antes de T3.7) y 2 (de antes de T3.8b) guardados en el navegador se siguen leyendo (`leerRegistro`): los de la 1 como rondas de práctica, sin partida ni ronda de partida, y los dos con 0 repeticiones y 0 aperturas de la ayuda, que no se contaban; al volver a guardar se escriben ya como versión 3. `duracionMs` no cuenta el tiempo de las repeticiones hechas mientras la ronda seguía en juego. Las columnas nuevas van al final del CSV, que sigue con líneas CRLF y el mismo escapado.

**Almacenamiento.** Un objeto `{ version: 1, registros: [...] }` (la versión de la envoltura, que no cambia; cada registro lleva la suya) bajo la clave única `pila-arena-abeliana:registro`, con los 2000 registros más recientes como mucho. `leerRegistros` y `guardarRegistros` nunca lanzan: un JSON ilegible, una versión o estructura incorrectas o un almacén bloqueado dan un error tipado. Los registros mal formados se descartan al leer sin perder los buenos. Si lo guardado no se puede leer, la sesión sigue sin guardar (para no sobrescribir esos datos) y la línea de información lo avisa una sola vez; las estadísticas en pantalla siguen funcionando.

**Etiquetar al jugador.** Añade `?jugador=Ana` a la URL (por ejemplo `http://localhost:4173/?jugador=Ana`). La etiqueta se conserva al pasar de ronda y de partida.

**Copiar el registro.** Pulsa `C` en cualquier momento: el CSV de todos los registros guardados va al portapapeles (`navigator.clipboard.writeText`) y la línea de información dice «Registro copiado: N rondas» o por qué no se pudo. El CSV tiene una cabecera, una fila por ronda, números sin formato regional, `true` y `false`, y los textos con comas, comillas o saltos de línea entre comillas (RFC 4180, líneas CRLF). Se puede pegar en una hoja de cálculo. En algunos navegadores el portapapeles solo funciona con `https` o en `localhost`.

**Borrar los datos.** Desde las herramientas del navegador (consola de la página): `localStorage.removeItem('pila-arena-abeliana:registro')`. También se borran al borrar los datos del sitio.

**Servir el juego para las pruebas.**

```sh
pnpm --filter @pila/game build
pnpm --filter @pila/game preview --host
```

`preview --host` sirve `dist/` y muestra las direcciones de la red local («Network: http://192.168.…:4173/»): ábrela desde otro dispositivo de la misma red. Con pnpm, `--host` va directamente detrás de `preview`. Con `preview -- --host`, pnpm pasa el `--` literal a Vite, que ignora `--host` y solo sirve en `localhost`. Abrir `dist/index.html` con doble clic (`file://`) no funciona, porque el navegador no carga módulos desde archivos: hay que servirlo. Cada dispositivo guarda su propio registro; para reunirlos, copia el CSV en cada uno.

## Reglas de importación

- `game` solo importa `@pila/core` por su interfaz pública, igual que `sim`. Una regla de ESLint prohíbe `@pila/core/...` y las rutas relativas a `core`.
- `game` no puede importar `@pila/sim`, ni por nombre ni por ruta relativa: los bots y las herramientas de balance no forman parte del juego. También lo prohíbe ESLint.
- Solo `src/render.ts` importa `pixi.js`. Los módulos puros no importan PixiJS ni usan el DOM, para que sus pruebas corran en Node.

## Modo Avalancha en pantalla (2026-12)

La partida usa `CURVA_AVALANCHA` (`CURVA_PARTIDA` de `partida.ts`); la práctica con `?lado=` sigue siendo la ronda
clásica. `enemigos.ts` describe a cada bicho (vida mostrada, destello de golpe, caído, peligro) a partir del estado y
del cuadro de la cascada: el cuadro lleva `golpes`, los derrumbes de cada celda hasta ese instante, así que la vida
baja y el bicho cae en mitad de la cascada. El render los dibuja en una capa propia que tiembla con el tablero; los de
la fila de abajo a punto de escapar laten en rojo. La banda superior muestra «Horda d / total» en el medidor y las
vidas como corazones. Al ganar una ronda se ofrecen `PODERES_AVALANCHA` (Corazón, Mano grande, Pólvora y Plomo).

## Sonido, vibración y marcha (2026-12)

- Tras la cascada, la **marcha** (`Cascada.marcha`, `CASCADA.marchaMs`): los bichos bajan con un saltito, los nuevos
  entran desde arriba y los que escapan caen por abajo desvaneciéndose (`describirMarcha` en `enemigos.ts`). La celda a
  la que entra un bicho se vacía en `marcha.aplanadoEn`, y el último cuadro es exactamente la rejilla del estado nuevo.
- `partitura.ts` (pura) dice qué suena y vibra y cuándo, en el reloj de la cascada: una nota por derrumbe que sube por
  una escala pentatónica con la oleada (con 35 ms de separación mínima), golpe y caída de los bichos, marcha, llegada y
  escape. `sonido.ts` la sintetiza con Web Audio (sin archivos) y vibra con `navigator.vibrate`.
- Botón ♪ junto al ritmo (o tecla M) para silenciar; se recuerda en `localStorage` (`pila.sonido`). `?sonido=0` arranca
  en silencio.

## Modo Duelo en pantalla (2026-12-18)

`?modo=duelo` (`game/src/modoDuelo.ts`, parte pura en `dueloVista.ts`). Una presentación del rival (nombre, lema, tablero con barriles), y después: tocas una casilla vacía o tuya; la cadena se anima oleada a oleada, cada vez más rápido (`duracionOleada`), con destellos, chispas, temblor y «CADENA ×N»; las conquistas disparan el golpe seco (parón + zoom). El rival piensa 650 ms y marca la casilla antes de jugar. Arriba, la barra del tira y afloja del territorio; abajo, el botón de la bomba con su carga y el recuento. Ganar desbloquea el siguiente rival (`pila-arena-abeliana:duelo` en `localStorage`).
