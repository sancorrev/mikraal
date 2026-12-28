# Animación de la bienvenida

El mosaico de teselas es lo primero que ve una familia y tiene que **moverse exactamente así**. No es una imagen ni un vídeo: se dibuja con SVG y se anima con CSS.

| Archivo | Para qué |
|---|---|
| [teselas.json](teselas.json) | Los datos: posición, forma, color y tiempos de las 14 baldosas. **Es la fuente**: no copies valores a mano |
| [bienvenida.html](bienvenida.html) | La animación funcionando. `fotograma(3.4)` en la consola la congela en el segundo 3,4 |
| [fotogramas.png](fotogramas.png) | Doce instantes, para comparar |

## Geometría

- 4 columnas × 5 filas, pegada arriba y a los dos lados, también por debajo de la barra de estado. Lado de la baldosa = ancho de pantalla ÷ 4.
- Es una escalera: las posiciones que no están en `teselas.json` son fondo blanco. En ese hueco va el logotipo, a 24 del borde izquierdo, 30 de alto y siempre fuera de la barra de estado.
- Cada baldosa es un lienzo de 100 × 100 que **recorta** su forma: al girar, la forma se sale y se corta en el borde. El fondo de la baldosa no gira.
- Orden de dibujo: fondo, forma con su `giroInicial`, giro del bucle y giro de entrada, todos alrededor del centro (50, 50).
- Sin juntas entre baldosas: redondea a píxel entero o solapa medio píxel.

## Movimiento

Hay dos movimientos que se suman. El tiempo 0 es cuando aparece la pantalla.

1. **Entrada**, una vez. Cada forma llega girando de −90° a 0° en 0,9 s, con la curva `(0.2, 0, 0, 1)`. Empieza arriba a la derecha y baja en diagonal, según `entradaRetardo`. Antes de su turno está quieta en −90°, **nunca invisible**.
2. **Bucle**, sin fin, a partir de `bucleRetardo`. La curva `(0.6, 0, 0.2, 1)` se aplica **a cada tramo entre dos claves**, no al ciclo entero.

| Bucle | Duración | Qué hace |
|---|---|---|
| `giro` | 24 s | Cuatro cuartos de vuelta. Cada uno tarda 0,96 s y luego reposa unos 5 s |
| `latido` | 12 s | El punto crece de 1 a 1,55, se mantiene y vuelve |
| `mancha` | 12 s | Un círculo crece de 0 hasta cubrir la baldosa, se mantiene y se retira. Antes de empezar está a 0 |

Los retardos están repartidos para que se mueva **casi una pieza cada vez**. Es lo que la hace viva sin cansar: no los iguales, no los hagas aleatorios y no aceleres nada.

## Parar

- **Tocar el mosaico** congela los bucles donde estén; otro toque los reanuda desde ahí, sin saltos.
- Es un botón con nombre accesible «Parar la animación» / «Reanudar la animación». Las formas sueltas no se anuncian.
- **«Reducir movimiento» activado:** sin entrada ni bucles; se ve el estado de reposo (el del segundo 1,4).
- Se detiene con la pestaña oculta o al salir de la pantalla, y sigue donde estaba al volver.

## Cómo hacerlo

- **SVG y CSS, sin librerías de animación.** `bienvenida.html` ya es la implementación de referencia: parte de su marcado y sus `@keyframes`, y genera las baldosas desde `teselas.json`.
- Solo se animan `rotate` y `scale`. Nada de temporizadores ni de cambiar el estado de React en cada fotograma: React pinta el mosaico una vez y solo interviene al parar o reanudar.
- El giro de entrada y el del bucle van en **dos grupos anidados**, para que se sumen. Las formas giran sobre (50, 50): fija `transform-origin` y compruébalo en WebKit, que es el motor del iPhone.
- El mosaico se ve desde el HTML del servidor, en la posición del segundo 0, sin parpadeos al cargar.
- Además, una función pura `estado(tesela, segundo)` que devuelve rotación y escala, solo para las pruebas: se contrasta con lo que pinta el navegador.

## Comprobación

| Segundo | Tesela (columna, fila) | Rotación total sin `giroInicial` | Escala |
|---|---|---|---|
| 0 | cualquiera con forma giratoria | −90° | 1 |
| 1,4 | todas las giratorias | 0° | 1 |
| 1,4 | las dos `mancha` | — | 0 |
| 7 | (3, 2) `hoja-partida` | 90° | 1 |
| 12,2 | (2, 2) `punto` | — | 1,55 |
| 15 | (3, 1) y (1, 3) `mancha` | — | 1 |
| 24 más su retardo | todas las giratorias | 360°, igual que al empezar | 1 |

- Capturas de los doce instantes de `fotogramas.png`, con el reloj controlado por la prueba.
- React no vuelve a pintar mientras el mosaico se mueve.
- En un móvil de gama media no se pierden fotogramas de forma visible. Esto se mira en un dispositivo real.
