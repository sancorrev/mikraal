# Guía de diseño de la web del kraal (gestión de familias)

> **Aspecto propio desde el 29 dic 2026 (S389): herramienta de gestión, sobria y densa.** Sustituye, solo en esta web, al aspecto de la app de familias (S205) y rehace el tema oscuro (S206). Todo sale de [tokens-kraal.json](tokens-kraal.json). La app de familias no cambia: sus reglas están en [app/guia-app.md](app/guia-app.md). Aprobado por el usuario en Censo, Inscripciones y la ficha de un educando, y extendido al resto.

Aquí trabajan la coordinación, la secretaría y la tesorería con lo que envían las familias. Solo se construye lo relacionado con familias.

Quien trabaja en secretaría necesita ver muchos datos, compararlos y decidir rápido. Las imágenes de `pantallas/kraal-*.png` son anteriores: valen para saber qué contiene cada pantalla, no para su aspecto. De [guia-familias.md](guia-familias.md) siguen valiendo los textos y los iconos.

## Principios

1. **Los datos mandan.** Menú, barra y filtros se quedan en segundo plano.
2. **El morado es escaso:** acción principal, sección actual y lo elegido. Filtros y botones secundarios, neutros. Una sola acción principal por pantalla.
3. **Densidad de escritorio.** Títulos contenidos, controles compactos y filas bajas. Con el dedo, todo se sigue pulsando en 48 o más.
4. **Capas ligeras.** Fondo casi blanco, paneles blancos, líneas finas y una sombra que casi no se ve. Nada de bloques grises grandes.
5. **Jerarquía por peso y tono del texto,** antes que por tamaño o color de fondo.
6. **Los avisos son una franja** con su acción dentro.
7. **Las esquinas de cada control, todas iguales.** Movimiento breve (120 ms) y solo de color.

## Color de estado

Un significado, un color, siempre con icono y palabra:

| Color | Significa | Ejemplos |
|---|---|---|
| Lila suave, con texto morado oscuro (`attention`) | Pide algo a quien mira | Faltan 2, Puede estar repetida, un aviso con algo por hacer |
| Verde suave (`settled`) | Resuelto | Al día, Autoriza, lo que se acaba de guardar |
| Neutro (`muted`) | Espera, o está en manos de otra persona | En revisión, Sin entregar |
| Sin fondo | Un dato que conviene saber, sin nada que hacer | Mayor de edad, Con hermanos en el grupo |

**Nada de naranja** (S476). El `morado` vivo es de la acción principal y del punto de la campana; lo que avisa va en morado oscuro sobre lila suave, siempre con icono. El verde es el único color que no está en la paleta de mikraal.

## El toque de mikraal

Para que no sea una herramienta sin cara, con medida (S391):

- **Bloque morado** (`BrandPanel`): uno por pantalla como mucho, y solo donde presenta algo: el saludo del inicio, el resumen de la ficha, la fecha de una actividad, el perfil público del grupo y las bandejas vacías. Nunca en listas ni en formularios.
- **Mosaico quieto** (`QuietMosaic`): a la derecha del bloque, en tono sobre tono, sin texto encima.
- **Mosaico animado** (`Mosaic`), con las formas y los colores de la bienvenida de la app: solo donde no hay nada que hacer. Son las pantallas de entrada, las bandejas vacías y el inicio sin destinos. Lleva siempre su botón de parar; con el movimiento reducido no se mueve y el botón no sale.
- El logotipo no forma parte del mosaico.

## Pantallas de entrada

Entrar, sesión cerrada o sin usar, entrada fallida, falta el segundo paso, cuenta que no es del kraal y elegir grupo. Una sola pieza, `Door`, elegida por el usuario el 30 dic 2026 (S416):

- **Manda el texto.** El logotipo arriba a la izquierda y, debajo, un titular muy grande (`text-display`, 100), el texto (`text-lead`, 18) y la acción (`door`, 40), todo a la misma izquierda. El fondo es el de la página, sin bloque morado.
- **El mosaico acompaña:** una sola fila de teselas al pie, de lado a lado (96 de alto; 72 con el dedo). Alrededor de un 12 % del alto. En las pantallas de más de 1920 crece para llenar el ancho.
- La última tesela, abajo a la derecha, es siempre lisa: ahí va el botón de parar.
- Estos tamaños son solo para estas pantallas. En ninguna otra.

## Dos tamaños

| | Escritorio (768 px o más y ratón) | Con el dedo, a cualquier ancho |
|---|---|---|
| Botón, filtro y opción para elegir | 32 | 40, y se pulsa en 48 |
| Acción dentro de una fila o de un aviso | 28 | 40, y se pulsa en 48 |
| Campo | 32 | 48 |
| Opción de una lista que se abre | 28 | 48 |
| Respuesta de una decisión | 32 | 48 |
| Acción de una pantalla de entrada | 40 | 48 |
| Cabecera de tabla | 36 | 48 |
| Fila de tabla | 44 | 56 |

**Botones sin aire de más (S426).** El relleno a cada lado del texto sale de los tokens `relleno`: 14 con el dedo y 10 con ratón en el botón normal; 10 y 6 dentro de un aviso; 16 y 12 en una decisión. Con el dedo, la zona que se pulsa sobresale 4 por cada lado (`pressArea`), así que entre dos botones quedan al menos 8.

La letra baja desde 768 px: título 22, texto 14, ayudas 13 y estados 12. Por debajo, el móvil conserva sus tamaños. Lo que se escribe con el dedo no baja de 16.

## Marco

- Navegación lateral de `sidebar-width`, del color del fondo y separada por una línea, con el grupo y la ronda arriba y la persona con su cargo abajo.
- **Una sola barra arriba** con la ruta, el título, la campana y, si la hay, la acción principal. Los datos empiezan justo debajo. En el móvil, la ruta y el título van en sus propias líneas.
- El contenido usa todo el ancho, hasta `content-max`; formularios y textos largos, hasta `reading-max`.
- Por debajo de 1200 px la navegación pasa a un menú. Debe poder usarse desde un móvil: muchos scouters aprobarán solicitudes desde ahí.

## Navegación de esta fase

Solo se enseñan los destinos que existen, sin enlaces muertos ni «Próximamente»:

| Destino | Contenido | Paquete |
|---|---|---|
| Inicio | Cómo va el grupo: lo que espera respuesta, plazas y revisión de datos. Solo para quien responde solicitudes (S394) | 09, 12, 13 |
| Solicitudes | Bandeja única: inscripciones y cambios por revisar | 04, 05 |
| Censo | Educandos con sus tutores y el estado de su documentación; ficha; la próxima ronda y su renovación | 03, 05, 10 |
| Familias | Tutores, invitaciones y estado de la app | 03 |
| Documentos | Tipos de documento que se piden | 05, 06 |
| Comunicación | Tablón y avisos de sección, cada uno en su pestaña. Cada cargo ve solo la parte que le toca | 11 |
| Actividades | Actividades e inscritos | 12 |
| Pagos | Lo que se pide a las familias, justificantes, cuotas, planes de quien entra, cuenta y descuento | 13 |
| Ajustes del grupo | Enlace de inscripción, secciones, plazas, correo del grupo | 04, 11 |

Cada persona ve los destinos que su cargo permite.

## Patrones

- **Inicio:** un bloque morado con el saludo y las cifras; debajo, a la izquierda lo que espera respuesta y las plazas, y a la derecha la revisión abierta y los accesos directos. Cada cifra lleva a donde se ve una a una. Lo que no se ha podido contar se dice, nunca sale como cero. Si falla un panel, los demás siguen. Las próximas actividades van lo primero de la izquierda. «Cuotas y pagos» va a la derecha, solo para quien lleva el dinero.
- **Bandeja de revisión:** una superficie partida por una línea, con la lista a la izquierda (lo más antiguo primero) y el detalle a la derecha. Al resolver una, se abre la siguiente. Encima, en una línea, el tipo de solicitud y sus filtros.
- **Detalle y ficha:** lo principal a la izquierda; el resumen, el estado y las acciones, en una columna a la derecha. Sin sitio para las dos (ventana estrecha o letra al 200 %), una debajo de otra.
- **Comparar un cambio:** valor actual y valor propuesto, uno al lado del otro, con lo que cambia marcado con palabra y no solo con color. Acciones: «Aprobar cambio», «Ajustar y aprobar», «Rechazar». Rechazar exige un motivo, que lee la familia: se avisa de ello junto al campo.
- **Tabla:** una superficie continua con líneas entre filas, no una tarjeta por fila. La acción de cada fila, discreta. Los estados no se salen de su columna: se corta el detalle, que se ve entero en la ficha. Al elegir filas, la barra de la selección ocupa el sitio de la cabecera, y nada se mueve. En el móvil es una lista (S421): se toca la fila entera para abrir la ficha, con el nombre, una palabra a la derecha y solo lo que pide algo, dicho entero («Falta 1 documento»). El estado va con icono y texto, sin fondo.
- **Sin botones con marco dentro de una tarjeta o una fila en el móvil.** La acción es texto, al pie de la tarjeta o al final de la fila, y se toca en 48 px.
- **Elegir varios en el móvil:** «Seleccionar» cambia las iniciales por casillas y no mueve nada. Lo que se puede hacer va en una barra fija abajo, con la acción en morado, y ahí mismo se confirma. Quien usa el teclado nunca se queda detrás de la barra.
- **Búsqueda y filtros:** juntos, en una sola línea sobre la tabla. El nombre del buscador se lee dentro del campo y lo dicen los lectores de pantalla.
- **Un control por criterio, nunca un botón por opción** ([S420](../decisiones-abiertas.md)):
  - **Desplegable** (`FilterSelect`) para sección, estado, tipo o idioma: dice el criterio y lo elegido, «Sección Todas». Las opciones, con su cantidad si se sabe, solo se ven al abrirlo. Con algo elegido, el control queda gris y con el borde más marcado.
  - **Interruptor** (`FilterToggle`) para lo que es sí o no: «Documentación pendiente 4». Encendido lleva además una marca.
  - **El tipo de solicitud** es igual por fuera, pero sus opciones son enlaces a las otras bandejas. Va el primero, separado por una línea.
  - Si solo hay una opción, no sale nada.
  - Los botones a la vista (`AnswerChips`) son solo para contestar en un formulario, con dos o tres respuestas. Con más, un desplegable (`SelectField`).
  - **A qué secciones va algo** (`SectionsField`): una casilla por sección y, delante, «Todas las secciones» (S427).
- **Aviso:** una franja con su icono, su texto y, al final, un botón pequeño.
- **Dinero:** céntimos solo si los hay («18 €», «18,50 €»), cifras alineadas a la derecha en las tablas y separador de miles siempre. Un importe vacío es un dato que falta, nunca cero.
- **Lo que se pide a muchos** se ve antes de pedirlo: el cálculo lo hace el servidor mientras se escribe, y el botón dice a cuántas personas.
- **Lo que no tiene vuelta atrás** (publicar, enviar, abrir la renovación) se confirma en un diálogo que dice a cuántas personas llega y qué se podrá cambiar después.
- **La próxima ronda** se anuncia en una franja de Censo: prepararla, revisarla o seguirla, según esté. Es una sola dirección de principio a fin.
- **Datos de salud:** nunca en tablas, bandejas ni buscadores. Solo en la ficha, tras abrir el bloque, con el aviso de que la consulta queda registrada.

Base técnica: shadcn/ui con los tokens de mikraal. No se usa su tema por defecto.
