# La persona del censo en el móvil

**Pendiente de elegir: A o B.** Solo cambia la vista de móvil. En el ordenador, la tabla se queda como está. No lo programes hasta entonces.

Está montado con los componentes reales de `web/kraal` y datos inventados. Los bocetos de `fuente/` no son código de la web: sirven para decidir.

## Qué falla hoy

- Cada persona ocupa unos 335 px, dos por pantalla, porque repite el nombre de cada dato en su propia línea.
- «Abrir» es un botón a todo lo ancho, centrado y sin relación con el nombre.
- Al marcar a alguien aparece arriba una barra de unos 110 px que empuja toda la lista. Si la persona está más abajo, la acción ni se ve.

## Lo que comparten las dos

- **Toda la persona se puede tocar** y abre su ficha. Desaparece el botón «Abrir».
- **Al marcar no se mueve nada.** La acción sale en una barra fija abajo, al alcance del pulgar.
- **El resultado sale en el mismo sitio** que el botón, y se ve a quién se le acaba de pedir hasta salir del censo.
- El color cálido, solo para lo que pide algo.

## En qué se diferencian

| | A. Lista | B. Tarjetas |
|---|---|---|
| Imágenes | [a-lista.png](a-lista.png) | [b-tarjetas.png](b-tarjetas.png) |
| Alto de una persona | unos 97 px | unos 138 px, más la separación |
| Marcar | «Seleccionar» y luego tocar filas enteras | La casilla está siempre a la vista |
| Cuenta en la app | Solo se dice si falta | Se dice siempre |
| Lo marcado | Fondo suave | Borde morado |

Los estados de una persona, uno a uno: [estados.png](estados.png). En oscuro: [oscuro.png](oscuro.png).

**Recomendada: la A.** En el censo se busca a alguien y se abre su ficha mucho más que se pide un documento a varios, y caben más personas. La B gana si se marca a gente a menudo.

## Comprobado

- Marcar, pedir, recibir la confirmación y abrir una ficha, en las dos. La lista se mueve 0 px al marcar.
- Sin salirse de la pantalla a 390 y 360, ni a 360 con la letra al 200 %. Controles de 48 px o más.
- axe (WCAG 2.2 AA) sin fallos en claro y en oscuro, también con la hoja de pedir abierta.
- Marcar y pedir solo con el teclado. La barra nunca tapa a la persona enfocada.

**Sin comprobar:** lector de pantalla, Safari y móviles reales.

## Al programarlo

La tabla (`components/DataTable.tsx`) la comparten Censo, Familias y los tipos de documento. Familias debería seguir la misma propuesta; se decide al programarla. Al pedir, el foco vuelve al principio de la página: debería ir a la confirmación. Cambia también la regla de tablas en el móvil de la [guía](../../../guia-web-kraal.md).
