# Simulador por lotes (`@pila/sim`)

El simulador juega muchas rondas con un bot y guarda un registro por ronda en un archivo JSONL. Los informes de métricas (T2.4) y la calibración (T2.5) leen esos archivos. Solo usa la interfaz pública de `@pila/core` ([`api-nucleo.md`](api-nucleo.md)).

## Uso

```sh
pnpm --filter @pila/sim simular -- --bot ciclico --rondas 20000
```

| Opción | Obligatoria | Por defecto | Significado |
| --- | --- | --- | --- |
| `--bot <nombre>` | sí | — | Bot del registro `BOTS`. Si no existe, se listan los disponibles. |
| `--rondas <n>` | sí | — | Número de rondas del lote (al menos 1). |
| `--semilla <s>` | no | `1` | Semilla inicial, entero de 0 a 4294967295. |
| `--desde <i>` | no | `0` | Índice global de la primera ronda del lote. |
| `--salida <ruta>` | no | `resultados/<bot>-<semilla>-<desde>-<rondas>.jsonl` | Archivo de salida, relativo al directorio de trabajo. Se sobrescribe. Con `pnpm --filter` el directorio es `packages/sim`. |
| `--poderes <a,b>` | no | — | Aplica esos poderes (`IDS_PODER` de `@pila/core`) sobre la configuración de la ronda, como en la partida, antes de `--config` y `--set`. Un poder desconocido es un error de uso. |
| `--ronda <n>` | no | — | Parte de la configuración de la ronda `n` de la curva de la partida (`configDeRonda(n)` de `@pila/core`), en vez de `CONFIG_INICIAL`. Entero de 1 al número de rondas de la curva (5); fuera de rango es un error de uso. `--config` y `--set` se aplican después, sobre ella. |
| `--config <archivo.json>` | no | — | Anulaciones parciales de la configuración. Se fusionan en profundidad en `siembra` y `mazo` (por ejemplo `{"siembra":{"max":3}}` cambia solo el máximo). |
| `--set campo=valor` | no | — | Repetible. Cambia un campo numérico de primer nivel: `lado`, `umbral`, `tiradas`, `tamanoMano`, `meta`, `multiplicadorPorOleada` o `topeOleadas`. Se aplica después de `--config`. |

La configuración parte de `CONFIG_INICIAL` (o, con `--ronda`, de la de esa ronda de la curva), aplica `--config` y luego cada `--set`, y la configuración efectiva se valida siempre con `validarConfig`.

Códigos de salida:

- `0`: el lote terminó.
- `2`: error de uso o de configuración. Entran aquí las opciones desconocidas o mal formadas, un bot desconocido, un campo desconocido o mal tipado y una configuración que `validarConfig` rechaza.
- `1`: la simulación falló, por ejemplo porque un bot devolvió una acción ilegal.

Por pantalla se imprimen el bot, las rondas, las ganadas, las perdidas, el porcentaje de ganadas, la ruta del archivo, el tiempo y las rondas por segundo. El tiempo nunca se escribe en el archivo.

## Formato del archivo

Es JSONL: un objeto JSON por línea, con las claves siempre en el orden indicado.

**Primera línea, cabecera:**

| Campo | Contenido |
| --- | --- |
| `tipo` | `"cabecera"` |
| `formato` | `1` |
| `bot` | Nombre del bot. |
| `config` | Configuración efectiva completa, con las claves en el orden de `Config`. |
| `semillaInicial` | Semilla de la ronda de índice 0. |
| `desde` | Índice global de la primera ronda del archivo. |
| `rondas` | Número de rondas del archivo. |

**Después, una línea por ronda:**

| Campo | Contenido |
| --- | --- |
| `tipo` | `"ronda"` |
| `indice` | Índice global de la ronda. |
| `semilla` | Semilla de la ronda. |
| `fase` | `"ganada"` o `"perdida"`. |
| `puntos` | Puntos finales de la ronda, en centésimas. |
| `tiradas` | Tiradas confirmadas. |
| `porTirada` | Lista de `tiradas` elementos `{ oleadas, derrumbes, granosFuera, puntosGanados }`, en orden. |

## Magnitudes registradas

- **`oleadas`:** oleadas de la tirada (las del evento `TiradaResuelta`). La métrica de oleadas máximas en una tirada sale del máximo de este campo.
- **`derrumbes`:** derrumbes de la tirada, es decir, la suma de los de todas sus oleadas. Es el **tamaño de la avalancha** de la tirada.
- **`granosFuera`:** granos que salieron de la rejilla en la tirada.
- **`puntosGanados`:** centésimas ganadas en la tirada, con el multiplicador de cadena ya aplicado. Su suma sobre la ronda es `puntos`.
- **`puntos` y `fase`:** los finales de la ronda. `puntos >= meta` equivale a `fase` `ganada`.

Con esto se calculan las métricas de T2.4: rondas ganadas por bot, media y desviación de los puntos por ronda, distribución del tamaño de las avalanchas y oleadas máximas en una tirada.

## Semillas

La ronda de índice global `i` usa la semilla `(semillaInicial + i) mod 2^32`. Las semillas son secuenciales y no se derivan de la semilla inicial con XOR ni con un hash. Así cada ronda se identifica por su semilla y se puede repetir sola (con `reproducir` o con `--semilla <s> --rondas 1`), y un lote no depende de cómo se reparta en trozos. Con una derivación por XOR (`semillaInicial ^ i`), dos lotes cuyas semillas iniciales solo difieren en los bits bajos recorrerían las mismas semillas en otro orden: por ejemplo, con 2 rondas, las semillas iniciales 0 y 1 darían {0, 1} y {1, 0}. Lotes que parecen distintos medirían entonces las mismas rondas.

El bot tiene su propio flujo de azar por ronda: `derivarFlujo(semillaDelBot(semilla), 'mazo')`, donde `semillaDelBot` multiplica, suma una constante y aplica el finalizador de MurmurHash3 (todo con `Math.imul`). Así el azar del bot es independiente en la práctica de los flujos `siembra` y `mazo` del juego. Como `derivarFlujo` combina la semilla con el nombre del flujo mediante un XOR, una semilla del bot de la forma `semilla ^ c` daría exactamente el flujo `siembra` de la ronda con semilla `semilla ^ c ^ hash('mazo') ^ hash('siembra')`: el bot quedaría correlacionado con otra ronda del mismo lote.

## Lotes en paralelo

Para repartir un lote grande entre varios procesos, cada uno simula un trozo con la misma `--semilla` y un `--desde` distinto:

```sh
pnpm --filter @pila/sim simular -- --bot ciclico --semilla 1 --desde 0     --rondas 50000 --salida resultados/t0.jsonl &
pnpm --filter @pila/sim simular -- --bot ciclico --semilla 1 --desde 50000 --rondas 50000 --salida resultados/t1.jsonl &
wait
```

Las líneas de ronda de los trozos, una detrás de otra, son idénticas a las de un único lote de 100000 rondas. Cada trozo lleva su propia cabecera, con su `desde` y sus `rondas`.

## Determinismo

Los mismos argumentos producen el mismo archivo byte a byte: el núcleo es determinista, el bot es una función pura de su flujo de azar, las semillas son secuenciales y el archivo no contiene marcas de tiempo ni ningún otro dato que cambie entre ejecuciones.

## Contrato de un bot

```ts
type Bot = {
  readonly nombre: string;
  elegir(estado: Estado, acciones: readonly Accion[], azar: EstadoFlujo): readonly [Accion, EstadoFlujo];
};
```

- `elegir` es una función pura. Recibe el estado, las acciones legales (`accionesLegales(estado)`, nunca vacías) y el estado de su flujo de azar, y devuelve la acción elegida y el flujo siguiente. Para su azar debe usar las funciones de azar del núcleo (`siguienteU32`, `enteroEnRango`, `barajar`) sobre ese flujo.
- No guarda estado entre llamadas: lo que necesite recordar lo deduce del estado de la ronda o de su flujo.
- Si devuelve una acción que `aplicar` rechaza, o si la ronda supera `maxAcciones` (10 000 por defecto), la simulación se detiene con un error que incluye la semilla y el nombre del bot.
- Los bots se registran por nombre en `BOTS` (`packages/sim/src/bots/index.ts`).

## Bots

Ningún bot de esta lista usa `Deshacer`. Todos colocan primero el grano sin colocar de menor índice y eligen `Confirmar` cuando ya no queda ningún `Colocar` legal. Todos salvo `ciclico` eligen siempre de la lista de acciones que reciben, así que son legales por construcción. Solo `aleatorio` consume azar.

| Bot | Qué hace | Qué mide | Límites |
| --- | --- | --- | --- |
| `ciclico` | Coloca cada grano en la siguiente celda de un recorrido cíclico por filas, que continúa entre tiradas. Sin azar. | Una referencia determinista y reproducible, la del ejemplo de `ejemplo-ronda.ts`. | No mira la rejilla. Deduce su cursor del estado suponiendo manos de `tamanoMano` granos, cierto en H1. |
| `aleatorio` | Coloca el grano en una celda uniforme entre sus `Colocar` legales, con `enteroEnRango` sobre su flujo de azar. | El suelo de dificultad: lo que consigue alguien que juega sin criterio. Si gana casi siempre, la ronda es demasiado fácil. | Ninguna estrategia; su varianza es la del juego más la de sus elecciones. |
| `borde` | Coloca el grano en la celda del perímetro (`x` o `y` en el límite) con más granos actuales. En empate prefiere esquina a borde y, dentro de la misma categoría, la primera por filas. Sin azar: devuelve el flujo sin consumirlo. | Fuerza bruta voraz: empuja la rejilla a derrumbarse cerca del borde, donde los granos salen y puntúan. | Solo mira la carga actual, no anticipa cascadas ni el orden de la mano. En 3×3 el perímetro cubre 8 de las 9 celdas, así que se parece mucho a «la celda más cargada»; en rejillas mayores el interior pesa más. En lados 1 y 2 todas las celdas son perímetro. |
| `avaro` | Coloca el grano en la celda con más granos actuales, interior incluido; en empate, la primera por filas. Sin azar. | La voracidad pura: cargar la celda más llena para provocar derrumbes cuanto antes. | Solo mira la carga actual, no el tipo de grano ni el efecto en los vecinos, y no espera a acumular. Al incluir el interior, sus cascadas suelen empezar lejos del borde. |
| `cargador` | «Llena celdas hasta 3 y detona al final». En la última tirada coloca cada grano en la celda más cercana al centro (mínimo de `\|2x − (lado−1)\| + \|2y − (lado−1)\|`, empate por filas). En las demás proyecta el efecto del grano con `DEFINICIONES_GRANOS`, contando las colocaciones provisionales de la tirada, y entre las celdas donde nadie llega al umbral elige la de mayor carga proyectada en la propia celda (empate por filas). Si no hay ninguna, detona en la más cercana al centro. Sin azar. | Una estrategia de acumulación: cargar sin derrumbar para provocar una gran avalancha final. Mide si el multiplicador de cadena premia esperar. | Solo mira una tirada de profundidad: proyecta las adiciones, no resuelve oleadas ni anticipa la mano siguiente. La detonación es una heurística sencilla: el centro y la última tirada, sin buscar la celda que más cascada provoca. Si una detonación forzada deja una celda provisional en el umbral, el resto de la tirada ya no encuentra celdas válidas y también detona. |

Con `CONFIG_INICIAL` (multiplicador 50, meta 5000, calibrados en T2.5) y 20000 rondas con semilla inicial 1, el aleatorio gana el 50,35 % de las rondas, el cargador el 68,83 % y el borde el 41,39 %. Los detalles están en «Calibración provisional de las rondas 1 a 3 (T2.5)».

## Informe de métricas de balance

```sh
pnpm --filter @pila/sim informe -- resultados/a.jsonl resultados/b.jsonl [--salida informe.md] [--estricto]
```

Lee uno o varios archivos JSONL del simulador, línea a línea (sin cargarlos enteros en memoria), y escribe por pantalla un informe en Markdown. Con `--salida` también lo guarda en ese archivo y crea la carpeta si falta.

- **Códigos de salida:** `0` si todo fue bien; `1` con `--estricto` si salta alguna alarma; `2` si un archivo no se puede leer, está vacío, no empieza por la cabecera, tiene un `formato` distinto de 1 o contiene una línea mal formada (el mensaje indica el archivo y la línea), y también ante un error de uso.
- **Determinismo:** el informe no lleva marcas de tiempo y usa los nombres de archivo, no sus rutas, así que los mismos archivos dan el mismo texto.

**Agrupación.** Las rondas se agrupan por bot y configuración, la de la cabecera. Una semilla repetida dentro de un mismo grupo (por ejemplo, dos lotes que se solapan) es un error, porque contaría dos veces la misma ronda. Cada configuración se etiqueta con los campos que distinguen a los grupos (por ejemplo `meta`) más `lado`, `tiradas`, `tamanoMano` y `multiplicadorPorOleada`. Los grupos se ordenan por configuración y, dentro de ella, por nombre de bot.

### Métricas

| Sección | Métrica | Definición |
| --- | --- | --- |
| Resumen | Archivos y rondas | Archivos leídos con su bot y sus rondas, y rondas por grupo. |
| Victorias | Victorias e intervalo | Ganadas entre rondas, con su intervalo de Wilson al 95 %. Si hay más de una configuración y más de un bot, también una tabla cruzada de victorias: bots en filas y configuraciones en columnas. |
| Ventaja del cargador sobre el borde | Diferencia por pares | En cada configuración con los dos bots, se emparejan las rondas por `semilla` (solo la intersección, cuyo tamaño se indica si los conjuntos difieren). Para cada semilla, `d = ganaCargador − ganaBorde` (1, 0 o −1). Se informa la media de `d` con su intervalo al 95 %. |
| Ventaja de habilidad | Diferencia por pares | En cada configuración con el bot `aleatorio` y al menos uno de `avaro` o `cargador`, se toma el mejor de esos dos (el de mayor tasa de victoria en la configuración; en empate, `avaro`) y se calcula la diferencia de victorias `ganaMejor − ganaAleatorio`, emparejada por semilla igual que la del cargador sobre el borde, con su intervalo al 95 % y la marca de la alarma (f). |
| Puntos de desborde | Media, desviación, mínimo y máximo | De los puntos finales de cada ronda, en puntos (centésimas entre 100). Los grupos con rondas ganadas llevan la nota: **los puntos de las rondas ganadas están truncados por la victoria; para medir la varianza real usa una meta inalcanzable** (por ejemplo `--set meta=1000000`). |
| Avalanchas | Tamaño | Derrumbes de una tirada. Sobre las tiradas con al menos un derrumbe: número, media, desviación, mediana, percentil 90, máximo, histograma en los tramos 1–2, 3–5, 6–10, 11–20 y 21 o más, y la parte del total de derrumbes que causa el 10 % de avalanchas más grandes (las ⌈0,1·n⌉ mayores). También el porcentaje de tiradas sin ningún derrumbe. Todo se calcula con un recuento por tamaño, sin guardar cada tirada. |
| Oleadas máximas | Máximo y tope | El máximo de oleadas en una sola tirada y su fracción de `topeOleadas`. |
| Bonus | — | No disponible hasta H5. |

### Fórmulas

- **Intervalo de Wilson al 95 %**, con `p = ganadas / n` y `z = 1,96`: centro `(p + z²/2n) / (1 + z²/n)` y semiancho `z / (1 + z²/n) · √(p(1−p)/n + z²/4n²)`. A diferencia del intervalo simple de Wald (`p ± z·√(p(1−p)/n)`), no se sale de [0, 1] y no degenera cuando `p` es 0 o 1.
- **Diferencia por pares:** media `d̄` de las diferencias e intervalo `d̄ ± z · s/√n`, con `s` la desviación muestral de las diferencias y `n` el número de pares (aproximación normal; con menos de 2 pares no hay intervalo).
- **Desviación muestral:** `s = √(Σ(xᵢ − x̄)² / (n − 1))`, acumulada en streaming con el algoritmo de Welford.
- **Percentil por rango más cercano:** el percentil `q` es el elemento de posición `⌈q·n⌉` (desde 1) de los valores ordenados. La mediana es el percentil 0,5 con la misma regla.

### Alarmas

Los umbrales son constantes con nombre en `UMBRALES_ALARMA` (`packages/sim/src/informe.ts`).

| Alarma | Se activa cuando | Umbral |
| --- | --- | --- |
| (a) | El bot `aleatorio` gana más del 90 % o menos del 10 % de las rondas de una configuración: es demasiado fácil o demasiado difícil para el suelo de dificultad. | `aleatorioMaximo` 0,9 y `aleatorioMinimo` 0,1 |
| (b) | La ventaja del cargador sobre el borde no es significativa: el extremo inferior del intervalo de la diferencia por pares es ≤ 0, o no hay pares suficientes para calcularlo. | 0 |
| (c) | La desviación de los puntos es mayor que la media en un grupo. | — |
| (d) | Las avalanchas son casi todas del mismo tamaño: coeficiente de variación (desviación entre media) menor que el umbral. | `coeficienteVariacionMinimo` 0,3 |
| (e) | Las oleadas máximas llegan a una fracción de `topeOleadas` o más. | `fraccionTopeOleadas` 0,5 |
| (f) | La ventaja de habilidad es pequeña: la diferencia media de victorias entre el mejor de `avaro` y `cargador` y el `aleatorio` es menor que el umbral. Un juego en el que la estrategia apenas gana al azar no premia la habilidad. | `ventajaHabilidadMinimaPp` 10 pp (umbral inicial, revisable) |

**Configuraciones en las que nadie gana.** Si ningún grupo de una configuración gana ninguna ronda (por ejemplo, con una meta inalcanzable), las alarmas (a), (b) y (f) no se evalúan: no tienen sentido cuando todas las tasas de victoria son 0. En su lugar, la sección de alarmas muestra «no evaluada: meta inalcanzable (nadie gana)». Estas líneas no son alarmas y no cuentan para `--estricto`.

## Barrido de configuraciones

```sh
pnpm --filter @pila/sim barrido -- --lados 3,4,5 --multiplicadores 10,25,50,100 --rondas 20000 [--semilla 1] [--objetivos 0.7,0.5,0.3] [--salida barrido.md]
```

Para cada combinación de `lado` y `multiplicadorPorOleada` parte de `CONFIG_INICIAL` (el resto de campos fijo), pone `meta` a 1 000 000, valida la configuración con `validarConfig` y simula los cinco bots una vez, en memoria, con las semillas del simulador (`semillaInicial + i`). Escribe por pantalla un informe en Markdown y, con `--salida`, también lo guarda. El progreso y los tiempos van a la salida de error y nunca al informe, que es determinista.

| Opción | Obligatoria | Por defecto | Significado |
| --- | --- | --- | --- |
| `--lados` | sí | — | Lista separada por comas de enteros de 1 a 8. |
| `--multiplicadores` | sí | — | Lista de enteros mayores o iguales que 0, en centésimas. |
| `--rondas <n>` | sí | — | Rondas por bot y combinación (al menos 1). |
| `--semilla <s>` | no | `1` | Semilla inicial, entero de 0 a 4294967295. |
| `--objetivos` | no | `0.7,0.5,0.3` | Tasas de victoria objetivo del aleatorio, cada una estrictamente entre 0 y 1. |
| `--salida <ruta>` | no | — | Archivo donde guardar también el informe. |

Códigos de salida: `0` si terminó; `2` ante un error de uso (opción desconocida, valor fuera de rango, no entero o repetido en una lista, opción obligatoria ausente) o una configuración que `validarConfig` rechaza; `1` si la simulación falla, incluido el caso de que alguna ronda alcance la meta de 1 000 000.

### Propiedad del potencial

El **potencial** de una semilla es el número de puntos finales de su ronda jugada con una meta inalcanzable. Ningún bot actual mira la meta (sus decisiones no cambian con ella) y los puntos nunca bajan durante la ronda. La ronda de esa semilla con meta M recorre por tanto las mismas tiradas hasta que, al final de una, los puntos llegan a M; como los puntos solo suben, eso ocurre en alguna tirada si y solo si ocurre al final de la última. Así, **la ronda se gana con meta M si y solo si su potencial es mayor o igual que M**, y una sola simulación con meta inalcanzable por configuración y bot da la tasa de victoria con cualquier meta. Una prueba lo comprueba: para cada bot, lados 3 y 4 y multiplicadores 10 y 50, las victorias derivadas coinciden exactamente con las de simular con cinco metas distintas.

**Límite.** Solo vale para bots que no miran la meta (ni los puntos que faltan para ella). Si un bot futuro la usa, sus decisiones cambian con la meta y hay que simular con la meta real.

### Meta objetivo

Para un objetivo `o` y los `n` potenciales del aleatorio, la meta objetivo es el mayor entero M (en centésimas) para el que la tasa de victoria del aleatorio es mayor o igual que `o`. Es exactamente el elemento de posición `⌈o·n⌉` (desde 1) de los potenciales ordenados de mayor a menor: con esa meta ganan al menos esas `⌈o·n⌉` semillas, y con una unidad más ganan solo las de potencial estrictamente mayor, que son menos de `⌈o·n⌉`. La posición se calcula con aritmética entera sobre la escritura decimal del objetivo, para que, por ejemplo, `0,7 · 20000` dé 14000 y no 14001 por el redondeo binario. Por ejemplo, con los potenciales [1000, 2000, 3000, 4000, 5000], el objetivo 0,5 da la posición 3 y la meta 3000.

### Tablas

- **A) Potencial:** por lado, multiplicador y bot, media y desviación de los potenciales, en puntos.
- **B) Metas objetivo:** por lado, multiplicador y objetivo, la meta objetivo, en puntos.
- **C) Habilidad:** por lado, multiplicador y objetivo, la tasa de victoria de los cinco bots con la meta objetivo (derivada de los potenciales) y la ventaja de habilidad del mejor de `avaro` y `cargador` sobre el aleatorio, con su intervalo emparejado y la marca de la alarma (f). Usa las mismas funciones que el informe.
- **D) Avalanchas:** por lado, con el primer multiplicador de la lista (el multiplicador no cambia las avalanchas, porque los bots no miran los puntos), por bot: tamaño medio, mediana, percentil 90, máximo, parte del total de derrumbes del 10 % mayor y oleadas máximas en una tirada.

## Calibración provisional de las rondas 1 a 3 (T2.5)

El barrido de T2.5a mostró que el multiplicador de cadena es la palanca de habilidad. La ronda 1 fija `multiplicadorPorOleada` en 50 y `meta` en 5000 en `CONFIG_INICIAL`; el resto de campos no cambia (lado 3, umbral 4, tiradas 5, tamanoMano 5, siembra 0 a 2, mazo 20/6/4, topeOleadas 1000). La prueba `packages/sim/test/calibracion.test.ts` protege esta calibración: si falla tras un cambio de reglas, hay que recalibrar con `barrido`, no relajar sus umbrales.

| Ronda | Lado | Meta (centésimas) | Multiplicador | Aleatorio | Avaro | Borde | Cargador | Cíclico |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 5000 | 50 | 50,35 % | 65,97 % | 41,39 % | 68,83 % | 50,84 % |
| 2 (provisional) | 4 | 4650 | 50 | 51,26 % | 46,71 % | 30,26 % | 85,35 % | 56,49 % |
| 3 (provisional) | 5 | 4250 | 50 | 30,09 % | 45,37 % | 39,18 % | 70,99 % | 32,00 % |

Tasas de victoria con 20000 rondas y semilla inicial 1, medidas con `simular`; coinciden exactamente con las que deriva el barrido. Para reproducir cada ronda, con `<bot>` uno de `aleatorio`, `avaro`, `borde`, `cargador` o `ciclico`:

```sh
# Ronda 1
pnpm --filter @pila/sim simular -- --bot <bot> --rondas 20000 --semilla 1 --salida resultados/t25b-r1-<bot>.jsonl
# Ronda 2 (provisional)
pnpm --filter @pila/sim simular -- --bot <bot> --rondas 20000 --semilla 1 --set lado=4 --set meta=4650 --salida resultados/t25b-r2-<bot>.jsonl
# Ronda 3 (provisional)
pnpm --filter @pila/sim simular -- --bot <bot> --rondas 20000 --semilla 1 --set lado=5 --set meta=4250 --salida resultados/t25b-r3-<bot>.jsonl
# Informe de los 15 archivos
pnpm --filter @pila/sim informe -- resultados/t25b-*.jsonl --estricto
```

Las metas de las rondas 2 y 3 son provisionales y no suben con el lado: con mano y tiradas fijas, los puntos bajan al crecer la rejilla, porque hay más celdas que cargar y los granos tardan más en llegar al borde. T6.2 definirá la curva real de dificultad entre rondas.

Desde T3.7 estas tres configuraciones son las rondas 1 a 3 de la curva de la partida (`CURVA_PARTIDA`, en el núcleo), y se reproducen igual con `--ronda 1`, `--ronda 2` y `--ronda 3`. La prueba `packages/sim/test/calibracion.test.ts` comprueba que la curva coincide exactamente con ellas, para que haya una sola fuente de verdad.

## Curva de la partida (T3.7, sustituida)

> Histórico: desde la adaptación a móvil la curva tiene 5 rondas calibradas con poderes (ver «Curva de la partida con poderes», al final). Lo que sigue describe la curva de 8 rondas sin poderes de T3.7.

La partida del MVP tenía 8 rondas con rejilla creciente: lados 3, 4, 5, 6, 6, 6, 6 y 6. La rejilla crece con cada victoria hasta 6×6 en la ronda 4 y ahí se queda; desde entonces el reto sube por la meta. Es contenido de balance, no una regla del núcleo: vive en `packages/core/src/data/curva.ts` (`CURVA_PARTIDA` y `configDeRonda`, ver [`api-nucleo.md`](api-nucleo.md)) y no en la especificación. En todas las rondas la mano (5 granos), las tiradas (5), la siembra (0 a 2), el mazo (20/6/4) y el multiplicador (50) son los de `CONFIG_INICIAL`; solo cambian el lado y la meta. La prueba `packages/core/test/curva.test.ts` protege los valores (no las tasas): si cambian, debe ser con una nueva corrida del simulador y esta tabla.

### Criterio de calibración

- **Rondas 1 a 3:** las de T2.5, sin cambios.
- **Ronda 4 (6×6), el mismo criterio que las rondas 2 y 3:** la meta es la **meta objetivo del aleatorio** que da `barrido` (el mayor entero M con el que el aleatorio gana al menos la fracción objetivo de las rondas; ver «Meta objetivo»), con 20000 rondas, semilla inicial 1 y los objetivos 0,7, 0,5 y 0,3. La ronda 2 tomó el objetivo 0,5 y la ronda 3 el 0,3; la ronda 4 toma el 0,3, el último usado, para que el suelo de dificultad (la tasa del aleatorio) no vuelva a subir. Con el barrido de lado 6 y multiplicador 50, esa meta es 23,5 puntos (2350 centésimas).
- **Rondas 5 a 8 (6×6), provisionales:** la meta sube para que la tasa de victoria del **bot más fuerte** (el de mayor tasa entre los cinco) baje en pasos aproximadamente iguales desde su valor en la ronda 4 (99,92 %, el borde) hasta ≈25 % en la ronda 8. Los objetivos son 81,19 %, 62,46 %, 43,73 % y 25,00 %; para cada uno se elige, entre las metas múltiplo de 50 centésimas (como las de las rondas 1 a 3), la que deja la tasa del más fuerte más cerca del objetivo. Las tasas se derivan de los potenciales de cada bot (20000 rondas con meta inalcanzable, semilla inicial 1; ver «Propiedad del potencial») y después se comprueban simulando con la meta real.

Las rondas 5 a 8 son **provisionales**: los poderes (H5) harán más fuertes al jugador y T6.2 recalibrará toda la curva con ellos.

### Tabla de la curva

Tasas de victoria con 20000 rondas por bot y ronda, semilla inicial 1, medidas con `simular --ronda n` (coinciden exactamente con las derivadas de los potenciales). En negrita, el bot más fuerte de cada ronda.

| Ronda | Lado | Meta (centésimas) | Aleatorio | Avaro | Borde | Cargador | Cíclico | Más fuerte |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 5000 | 50,35 % | 65,97 % | 41,39 % | **68,83 %** | 50,84 % | cargador |
| 2 | 4 | 4650 | 51,26 % | 46,71 % | 30,26 % | **85,35 %** | 56,49 % | cargador |
| 3 | 5 | 4250 | 30,09 % | 45,37 % | 39,18 % | **70,99 %** | 32,00 % | cargador |
| 4 | 6 | 2350 | 31,44 % | 99,28 % | **99,92 %** | 81,48 % | 54,84 % | borde |
| 5 (provisional) | 6 | 3450 | 12,03 % | 79,88 % | **81,69 %** | 57,66 % | 24,88 % | borde |
| 6 (provisional) | 6 | 3800 | 8,82 % | **62,98 %** | 62,29 % | 49,55 % | 18,09 % | avaro |
| 7 (provisional) | 6 | 4150 | 6,46 % | **44,04 %** | 40,97 % | 41,52 % | 12,70 % | avaro |
| 8 (provisional) | 6 | 5000 | 2,96 % | 11,48 % | 7,83 % | **25,29 %** | 4,71 % | cargador |

En 6×6, los potenciales (puntos con meta inalcanzable) son muy distintos de los de las rejillas pequeñas: el borde y el avaro tienen una media de unos 40 puntos con poca desviación (6,6 y 7,7), el cargador una media parecida (39,2) con mucha más (18,4), y el aleatorio solo 20,1 (desviación 12,4). Por eso la meta de la ronda 4, puesta para el aleatorio, deja ganar casi siempre a los voraces, y a partir de unos 43 puntos el cargador, que apuesta a una gran avalancha final, pasa a ser el más fuerte.

### Informe estricto y alarmas

El informe estricto de las 8 configuraciones × 5 bots × 20000 rondas termina con **código 1: saltan 7 alarmas**. No se silencian; son consecuencia directa del criterio y de no tocar la mano ni las tiradas:

- **(a) en las rondas 6, 7 y 8:** el aleatorio gana el 8,82 %, el 6,46 % y el 2,96 %, por debajo del 10 %. Es lo esperado al bajar el bot más fuerte hasta el 25 %: el suelo de dificultad queda muy por debajo. En las rondas finales de una partida es aceptable que jugar sin criterio casi nunca gane, pero hay que vigilarlo cuando lleguen los poderes.
- **(b) en las rondas 4, 5, 6 y 7:** en 6×6 el cargador no supera al borde (diferencia emparejada de −18,4, −24,0, −12,8 y +0,6 pp, con el extremo inferior del intervalo ≤ 0). Con metas moderadas, cargar las celdas del perímetro y dejar que se derrumben pronto es más fiable que acumular para una sola gran avalancha. En la ronda 8 (meta 5000) el cargador vuelve a ganar al borde por 17,5 pp. La alarma (b) mide una estrategia concreta del bot, no la habilidad: la ventaja de habilidad (alarma f, mejor de avaro y cargador sobre el aleatorio) es de 22 a 68 pp en todas las rondas, muy por encima de los 10 pp.

Ninguna otra alarma salta: ni (c) desviación mayor que la media, ni (d) avalanchas uniformes, ni (e) oleadas cerca del tope, ni (f).

Para reproducir la tabla y el informe (unos 3 minutos; no entra en `pnpm check`), con `<bot>` cada uno de `aleatorio`, `avaro`, `borde`, `cargador` y `ciclico`, y `<n>` de 1 a 8:

```sh
# Barrido de la ronda 4: meta objetivo del aleatorio en 6×6
pnpm --filter @pila/sim barrido -- --lados 6 --multiplicadores 50 --rondas 20000 --semilla 1
# Cada ronda de la curva con cada bot
pnpm --filter @pila/sim simular -- --bot <bot> --rondas 20000 --semilla 1 --ronda <n> --salida resultados/t37-r<n>-<bot>.jsonl
# Informe estricto de los 40 archivos (sale con código 1 por las 7 alarmas descritas)
pnpm --filter @pila/sim informe -- resultados/t37-r*.jsonl --estricto
```

Con mano y tiradas fijas el objetivo de las rondas 5 a 8 se alcanza sin escalar nada más: basta con subir la meta. Lo que no se consigue es que el aleatorio siga por encima del 10 % (alarma a) ni que el cargador supere al borde en 6×6 con metas moderadas (alarma b).

## Poderes

Los poderes son datos del núcleo (`PODERES`, en `packages/core/src/data/poderes.ts`): cada uno cambia la configuración de la ronda (más tiradas, mano más grande, más multiplicador o más granos de un tipo en el mazo), no las reglas. El jugador elige uno de hasta tres al ganar cada ronda de la partida y lo conserva hasta el final.

### Efecto de cada poder, solo

Tasa de victoria con un solo poder, 20000 rondas por bot, semilla inicial 1, `simular --ronda n --poderes <id>` sobre la curva de 8 rondas de T3.7 (rondas 1, 3 y 5: 3×3, 5×5 y 6×6), antes de cambiarla.

| Ronda | Poder | Aleatorio | Avaro | Cargador | Borde |
| --- | --- | --- | --- | --- | --- |
| 1 | ninguno | 50,35 % | 65,97 % | 68,83 % | 41,39 % |
| 1 | `tiradaExtra` (+1 tirada) | 92,22 % | 96,42 % | 95,53 % | 88,32 % |
| 1 | `manoGrande` (+1 grano por mano) | 92,94 % | 98,21 % | 95,71 % | 94,50 % |
| 1 | `olaDorada` (+25 al multiplicador) | 76,49 % | 85,97 % | 92,11 % | 69,75 % |
| 1 | `polvora` (+3 explosivos) | 79,58 % | 86,22 % | 88,32 % | 69,03 % |
| 1 | `plomo` (+10 pesados) | 67,41 % | 84,83 % | 85,47 % | 71,67 % |
| 3 | ninguno | 30,09 % | 45,37 % | 70,99 % | 39,18 % |
| 3 | `tiradaExtra` | 70,50 % | 92,98 % | 96,92 % | 91,55 % |
| 3 | `manoGrande` | 71,13 % | 97,16 % | 97,18 % | 97,34 % |
| 3 | `olaDorada` | 46,59 % | 78,05 % | 88,60 % | 73,99 % |
| 3 | `polvora` | 59,63 % | 76,35 % | 91,39 % | 70,17 % |
| 3 | `plomo` | 38,78 % | 74,72 % | 83,36 % | 74,14 % |
| 5 | ninguno | 12,03 % | 79,89 % | 57,66 % | 81,69 % |
| 5 | `tiradaExtra` | 41,29 % | 99,22 % | 88,71 % | 99,69 % |
| 5 | `manoGrande` | 42,16 % | 99,61 % | 89,64 % | 99,96 % |
| 5 | `olaDorada` | 21,61 % | 94,44 % | 76,53 % | 95,77 % |
| 5 | `polvora` | 35,59 % | 94,77 % | 80,40 % | 95,34 % |
| 5 | `plomo` | 17,32 % | 93,57 % | 69,47 % | 96,44 % |

Todos ayudan a todos los bots. `tiradaExtra` y `manoGrande` son los más fuertes (unos +40 pp para el aleatorio en 3×3); `olaDorada`, `polvora` y `plomo` dan algo menos y favorecen estrategias distintas (cadenas largas, explosivos, granos pesados). Se midieron y descartaron dos variantes: **arena previa** (+1 al mínimo de la siembra) era demasiado fuerte (el aleatorio pasaba del 12 % al 88 % en la ronda 5) y **plomo con +4 pesados**, demasiado débil (+4 pp para el aleatorio en la ronda 3); se dejó en +10.

Para reproducir una fila, con `<bot>`, `<n>` y `<id>`:

```sh
pnpm --filter @pila/sim simular -- --bot <bot> --rondas 20000 --semilla 1 --ronda <n> --poderes <id>
```

## Curva de la partida con poderes

Para móvil, la partida es corta: **5 rondas** con lados 3, 4, 5, 6 y 6, y un poder nuevo al ganar cada una de las 4 primeras. La ronda 1 es `CONFIG_INICIAL` (meta 50 puntos, T2.5). La meta de cada ronda siguiente se calibra con `curva-poderes`:

- En la ronda n el jugador lleva n − 1 poderes distintos. Como la oferta es al azar, se simulan **todas las combinaciones** de n − 1 poderes del catálogo, con las mismas rondas cada una, y se juntan sus potenciales (puntos con meta inalcanzable; ver «Propiedad del potencial»).
- La meta es el múltiplo de 50 centésimas con el que la **media** de avaro, borde y cargador queda más cerca del objetivo: 70, 60, 50 y 40 % en las rondas 2 a 5. Se usa la media, y no el bot más fuerte como en T3.7, porque con el más fuerte solo el cargador ganaba (en la ronda 3, 70 % frente a 4 % del borde): una sola estrategia marcaba la dificultad.

| Ronda | Lado | Poderes | Combinaciones | Meta (centésimas) | Avaro | Borde | Cargador | Cíclico | Aleatorio |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 0 | 1 | 5000 | 65,40 % | 40,77 % | 68,30 % | 49,37 % | 50,40 % |
| 2 | 4 | 1 | 5 | 5200 | 66,01 % | 51,16 % | 94,15 % | 72,02 % | 67,11 % |
| 3 | 5 | 2 | 10 | 6300 | 52,39 % | 40,15 % | 88,98 % | 44,25 % | 46,34 % |
| 4 | 6 | 3 | 10 | 7700 | 43,59 % | 32,88 % | 72,06 % | 28,34 % | 24,22 % |
| 5 | 6 | 4 | 5 | 10100 | 28,23 % | 16,43 % | 75,88 % | 25,49 % | 23,93 % |

3000 rondas por combinación y bot, semilla inicial 1. El cargador sigue siendo el más fuerte, pero las demás estrategias ganan a menudo y el aleatorio no baja del 24 %: para un público de móvil, perder casi siempre sin una estrategia concreta sería frustrante. Las metas crecen con los poderes: sin ellos, la ronda 5 (101 puntos en 6×6) sería casi imposible.

Para reproducirla (unos 10 minutos; no entra en `pnpm check`):

```sh
pnpm --filter @pila/sim curva-poderes -- --rondas 3000 --semilla 1
```

Opciones: `--lados` (por defecto `3,4,5,6,6`), `--objetivos` (`0.6,0.7,0.6,0.5,0.4`; el de la ronda 1 no se usa, porque conserva la meta de `CONFIG_INICIAL`), `--criterio` (`media` o `fuerte`) y `--bots` (los que deciden la meta; por defecto `avaro,borde,cargador`).


## Curva de Avalancha (2026-12)

El modo Avalancha (ver la especificación del núcleo) se gana acabando con la horda. `pnpm --filter @pila/sim
avalancha [partidas]` juega la curva `CURVA_AVALANCHA` con el bot **cazador** (codicioso: coloca cada grano donde la
tirada, resuelta con las reglas reales, más daña a los enemigos, sobre todo a los cercanos al fondo) y con bots que no
apuntan, como referencia. Objetivo de diseño: el cazador gana casi siempre las primeras rondas y alrededor de la mitad
de la última; los que no apuntan pierden. Hordas como texto (`leerHorda`): `e` escarabajo, `c` caparazón, `a`
avispa, `.` nadie, `|` separa tiradas.

Prototipo previo (100 partidas, lado 5, mano 5): sin aplanado, apilar en el centro ganaba el 88 %; con aplanado, el 0 %.

Resultado con 200 partidas por ronda:

| Ronda | Bot | Gana | Derrota enemigos | Vidas al ganar |
|---|---|---|---|---|
| 1 | cazador | 100 % | 100 % | 3.0 |
| 1 | cargador | 12 % | 15 % | 1.1 |
| 1 | avaro | 0 % | 1 % | 0.0 |
| 1 | aleatorio | 1 % | 2 % | 1.0 |
| 2 | cazador | 100 % | 100 % | 3.0 |
| 2 | cargador | 0 % | 5 % | 0.0 |
| 2 | avaro | 0 % | 3 % | 0.0 |
| 2 | aleatorio | 0 % | 2 % | 0.0 |
| 3 | cazador | 94 % | 94 % | 2.4 |
| 3 | cargador | 0 % | 2 % | 0.0 |
| 3 | avaro | 0 % | 4 % | 0.0 |
| 3 | aleatorio | 0 % | 1 % | 0.0 |
| 4 | cazador | 66 % | 84 % | 1.9 |
| 4 | cargador | 0 % | 0 % | 0.0 |
| 4 | avaro | 0 % | 2 % | 0.0 |
| 4 | aleatorio | 0 % | 0 % | 0.0 |
| 5 | cazador | 45 % | 78 % | 1.8 |
| 5 | cargador | 0 % | 0 % | 0.0 |
| 5 | avaro | 0 % | 2 % | 0.0 |
| 5 | aleatorio | 0 % | 0 % | 0.0 |

**Fiebre (2026-12-16).** `Confirmar` acepta `fiebre: true`, que dobla el daño de los derrumbes a los bichos (`DANO_FIEBRE`). La fiebre la gana la persona soltando fichas al compás, en el cliente; los bots no la usan, así que la corrida de `avalancha` da exactamente la tabla de arriba (cazador 100/100/94/66/45 %). La fiebre hace las rondas más fáciles para quien juega a ritmo; si las rondas 4 y 5 resultan cortas en las pruebas con personas, se puede subir su horda.


## Modo Héroe (prototipo, 2026-12-16)

`pnpm --filter @pila/sim heroe [partidas]` juega los `NIVELES_HEROE` con cuatro bots: `quieto` (no se mueve), `aleatorio`, y `buscadorN`, que prueba todas las secuencias de N pulsos y valora vidas, derrotados, la vida de los bichos y la arena cargada a su alrededor. Quedarse quieto o moverse al azar no debe ganar; pensar unos pulsos sí.

Modo Héroe: 100 partidas por nivel y bot (semillas 1..100)

| Nivel | Bot | Gana | Derrotados | Vidas al ganar | Pulsos |
| --- | --- | --- | --- | --- | --- |
| 1 | quieto | 0 % | 0 % | - | 43 |
| 1 | aleatorio | 0 % | 8 % | - | 48 |
| 1 | buscador1 | 25 % | 49 % | 1.6 | 69 |
| 1 | buscador3 | 100 % | 82 % | 1.7 | 80 |
| 2 | quieto | 0 % | 0 % | - | 31 |
| 2 | aleatorio | 0 % | 5 % | - | 39 |
| 2 | buscador1 | 0 % | 23 % | - | 53 |
| 2 | buscador3 | 70 % | 81 % | 1.2 | 93 |
| 3 | quieto | 0 % | 0 % | - | 25 |
| 3 | aleatorio | 0 % | 2 % | - | 29 |
| 3 | buscador1 | 0 % | 14 % | - | 41 |
| 3 | buscador3 | 21 % | 70 % | 1.0 | 81 |

## Modo Duelo (2026-12-18)

`pnpm --filter @pila/sim duelo [partidas]` enfrenta a cada rival de `RIVALES_DUELO` con cuatro tipos de jugador: `al azar`, `novata` (mira 1 jugada y se despista un 35 %), `atenta` (mira 1 jugada) y `buena` (mira 2). La persona empieza. Criterio: jugar al azar casi nunca gana; quien piensa gana a los primeros rivales; el jefe exige pensar dos jugadas. Corrida con 30 duelos:

| Rival | al azar | novata | atenta | buena | Jugadas por duelo | Rival piensa (ms, máx.) |
| --- | --- | --- | --- | --- | --- | --- |
| Grano | 3 % | 77 % | 77 % | 100 % | 59–70 | 0,1 (4) |
| Duna | 7 % | 53 % | 57 % | 100 % | 62–66 | 0,0 (1) |
| Pólvora | 13 % | 50 % | 37 % | 93 % | 47–49 | 0,0 (1) |
| Ciclón | 0 % | 10 % | 20 % | 57 % | 62–71 | 0,7 (8) |
| Volcán | 0 % | 7 % | 10 % | 43 % | 71–85 | 2,6 (25) |

Casi todos los duelos acaban por eliminación (antes del tope de turnos), con cadenas de 10 oleadas o más al final, cuando el tablero está lleno.
