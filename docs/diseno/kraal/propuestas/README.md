# Actividades en la web del kraal

**Aprobado y programado el 30 de diciembre de 2026.** Manda ya lo que hay en `web/kraal`; las diferencias, en S425. Paquete [12](../../../paquetes/12-calendario-y-actividades.md). De un vistazo: [conjunto-actividades.png](conjunto-actividades.png). La app de familias, en su [tanda 4](../../app/propuestas/README.md#tanda-4-35-a-38-calendario-y-actividades).

Está montado con los componentes reales de `web/kraal` y datos inventados. Los bocetos de `fuente/` no son código de la web: sirven para decidir. Capturas en [pantallas/](pantallas/), en `claro`, `oscuro` y `movil`.

| Pantalla | Imágenes |
|---|---|
| Inicio, con las próximas actividades | `0-inicio` |
| Lista de actividades | `1-lista` |
| Una actividad y quién va | `2-actividad`, `2-recordado`, `2-lista-de-espera`, `2-reunion`, `2-cancelada` |
| Ofrecer plaza, cambiar plazas y cancelar | `2-dialogo-ofrecer`, `2-dialogo-plazas`, `2-dialogo-cancelar` |
| Crear, borrador y publicar | `3-nueva`, `3-borrador`, `3-dialogo-publicar` |
| Editar algo ya firmado, y lo que firmará la familia | `3-editar-firmada`, `3-autorizacion` |
| Lo que ve un scouter, e inscribir en el momento | `4-monitor-lista`, `4-monitor`, `4-dialogo-inscribir` |

## Reglas que propone

- **Lista:** el día manda, como en la app. «Cómo va» dice una sola cosa, la más urgente: plaza por ofrecer, firmas por llegar o todo firmado. El color lila solo sale a quien puede hacer algo.
- **En el móvil**, los inscritos son la lista del Censo: iniciales, sección a la derecha y lo que falta. «Inscripción hecha por el kraal» solo se dice cuando es así. Las actividades son la misma lista, con el día en el sitio de las iniciales, y en el inicio igual.
- **Una actividad:** primero quien no ha firmado. Una franja con «Recordar a 5 familias» lo resuelve de una vez, una vez al día (S414).
- **Fichas de salud en un bloque aparte, no en una columna** (S417).
- **Lista de espera:** «Ofrecer plaza» solo cuando elige la coordinación y hay plaza libre.
- **Crear y editar:** al lado se ve cómo lo verá la familia. Lo que ya no se puede cambiar deja de ser un campo.
- **Cambiar algo firmado** avisa antes de guardar de cuántas firmas dejan de valer, y el botón pasa a «Guardar y pedir las firmas».
- **Un scouter** ve a su sección, no gestiona, y su acción principal es «Inscribir» (S406). Los totales son de toda la actividad y se dice.
- **Inicio:** las cuatro próximas con inscripción. Se toca la fila entera y lo que falta se lee en ella: sin botones. Al abrirla, lo primero es resolverlo.
- **Sin botones con marco dentro de una tarjeta o una fila.** «Editar» y «Cambiar plazas» son el pie de los datos de la actividad; «Ofrecer plaza», texto al final de la fila. Se ven ligeros y se siguen tocando en 48 px. Cancelar va aparte, al final.
- **Los datos de la actividad**, uno por línea y con su nombre a la izquierda. Las plazas no se repiten: están en las cifras.
- El bloque morado con la fecha es el único de la pantalla. Se suma a los sitios que admite la [guía](../../guia-web-kraal.md).

## Datos que faltan en el contrato

**Dibujado, y ya añadido (S423):**

- **Cuántas firmas faltan:** `toSign` en `ActivitySignupSummary`, sin contar el pago. También lo recibe un scouter, que no ve a los de otras secciones.
- **La autorización antes de guardar,** con cuántas firmas dejarían de valer. Se pide cuando hay título, fechas y lugar.
- **A quién se puede inscribir en el momento.**

**Depende del paquete 13:** la columna del pago, y «completas».

## Comprobado

- Sin errores y sin salirse de la pantalla: a 1440 en claro, a 1440 en oscuro y a 390. Con la letra al 200 % a 1440, el inicio, la lista, las fichas y editar.
- Los bocetos pasan la revisión de tipos con los componentes reales.

**Sin comprobar:** lector de pantalla, uso solo con teclado, móviles reales, Safari y contrastes medidos, aunque los colores son los tokens ya aprobados. Sin dibujar: carga, error y vacío, que usan los componentes que ya hay.

# Pagos en la web del kraal

**Aprobado y programado el 30 de diciembre de 2026.** Lo que cambia al programarlo, en S443 y S444. Paquete [13](../../../paquetes/13-pagos.md). De un vistazo: [conjunto-pagos.png](conjunto-pagos.png). La app de familias, en su [tanda 5](../../app/propuestas/README.md#tanda-5-39-a-42-pagos).

Montado con los componentes reales y datos inventados. Bocetos en [fuente/pagos/](fuente/pagos/); capturas en [pantallas/](pantallas/), con `pagos-` delante.

| Pantalla | Imágenes |
|---|---|
| Pagos | `1-pagos`, `1-pagos-fuera-de-plazo`, `1-sin-cuenta` |
| Pedir un pago a una familia | `1-dialogo-pedir` |
| Justificantes por revisar | `2-justificantes`, `2-justificantes-lista`, `2-dialogo-otro`, `2-hecho` |
| Un pago | `3-pago-fuera-de-plazo`, `3-pago-por-devolver`, `3-pago-pagado`, `3-dialogo-anular` |
| Cuotas | `4-cuotas`, `4-cuota`, `4-nueva`, `4-dialogo-cerrar` |
| Planes de quien entra | `5-planes`, `5-dialogo-ajustar` |
| Cuenta y descuento por hermanos | `6-cuenta`, `6-dialogo-cambiar` |
| Inicio, con «Cuotas y pagos» | `7-inicio` |

## Reglas que propone para los pagos

- **Todo vive en «Pagos».** Quien lleva la tesorería solo ve ese destino, así que la cuenta y el descuento van ahí y no en Ajustes.
- **Arriba, lo que espera respuesta** (justificantes, planes y devoluciones), y cada cifra lleva a resolverlo. Después, cuánto falta por cobrar.
- **Una sola búsqueda y un solo filtro.** La búsqueda encuentra por nombre, concepto o referencia, con o sin guiones: sirve para pegar lo que dice el banco.
- **Revisar un justificante** pone el importe y la referencia al lado del archivo, y recuerda que hay que buscarlo en el banco. Un pago por revisar se abre siempre ahí.
- **Una cuota se crea viendo lo que pagará cada educando,** con y sin hermanos y con los céntimos repartidos. El botón va debajo de ese cálculo y dice a cuántas personas se pide.
- **Los planes** enseñan cuota, descuento e importe. Al ajustarlos, el motivo es solo para el kraal.
- **Cambiar la cuenta** pide entrar otra vez y dice a quién se avisará.
- **Devoluciones:** se anota si se ha devuelto o no; mikraal no mueve dinero.
- En el móvil, los pagos son la misma lista del Censo.

## Datos que faltan en el contrato para los pagos

- **A cuántas personas se pedirá una cuota** y sus importes, antes de crearla. **Ya está** (S441).
- **Filtrar los pagos por sección o por cuota.** No está dibujado.

## Comprobado en los pagos

- Sin errores y sin salirse de la pantalla: a 1440 en claro y oscuro, a 1920, a 390 y a 360, y a 360 con letra al 200 %.
- Los bocetos pasan la revisión de tipos con los componentes reales. Se retiraron de `web/kraal` al terminar.

**Sin comprobar:** lector de pantalla, uso solo con teclado, móviles reales y Safari. A 360 con letra al 200 %, el título «Justificantes» se parte. Sin dibujar: carga y error, que usan los componentes que ya hay.

# Bajas y borrado de datos en la web del kraal

**Aprobado por el usuario el 31 de diciembre de 2026 y programado.** Paquete [14](../../../paquetes/14-derechos-rgpd.md). De un vistazo: [conjunto-bajas.png](conjunto-bajas.png). La app de familias, en su [tanda 6](../../app/propuestas/README.md#tanda-6-43-a-48-tus-datos-y-privacidad).

Montado con los componentes reales y datos inventados. Bocetos en [fuente/bajas/](fuente/bajas/); capturas en [pantallas/](pantallas/), con `bajas-` delante.

| Pantalla | Imágenes |
|---|---|
| Solicitudes: bajas y borrado de datos | `1-por-responder`, `1-lista` (móvil), `1-fuera-de-plazo`, `1-ya-fuera` |
| Decidir | `1-dialogo-borrar`, `1-dialogo-rechazar` |
| Respondidas | `2-aceptada`, `2-terminada`, `2-rechazada` |
| Dar de baja | `3-tramitar`, `3-dialogo`, `3-hecha`, `3-sin-peticion` |
| Entradas | `4-ficha`, `5-inicio` |

## Reglas que propone para las bajas

- **Es un tipo más de solicitud**, en la misma bandeja y con un filtro de estado. En el inicio sale en «Solicitudes» con su nombre.
- **Manda la fecha límite.** La lista va por ella y avisa con palabra de lo que está fuera de plazo o a punto.
- **Si la otra persona que responde no lo ha pedido**, se dice antes de decidir.
- **Tramitar es una página, no un diálogo:** se pone el último día y se ve qué se cierra y qué se guarda o se borra.
- **El botón dice lo que hace** («Dar de baja y borrar los datos») y se confirma con las fechas.
- **Rechazar pide un motivo**, que lee la familia.
- **Desde la ficha**, «Dar de baja» va discreto, al final de los datos. Solo da de baja: borrar tiene que pedirlo la familia.

## Comprobado en las bajas

- Sin errores y sin salirse de la pantalla: a 1440 en claro y oscuro, a 390, y a 360 con letra al 200 %.
- Los datos dibujados están en el contrato.
- Los bocetos pasan la revisión de tipos. Se retiraron de `web/kraal` al terminar.

**Sin comprobar:** lector de pantalla, uso solo con teclado, móviles reales y Safari. Sin dibujar: carga y error, que usan los componentes que ya hay.

# Pedidos y plazos en la web del kraal

**Aprobada por el usuario el 31 de diciembre de 2026.** Paquete [15](../../../paquetes/15-plazos-pedidos-y-loteria.md), partes 1 y 2. De un vistazo: [conjunto-pedidos.png](conjunto-pedidos.png). La app de familias, en su [tanda 7](../../app/propuestas/README.md#tanda-7-49-a-51-y-cambios-en-39-y-40-plazos-y-pedidos).

Montado con los componentes reales y datos inventados. Bocetos en [fuente/pedidos/](fuente/pedidos/); capturas en [pantallas/](pantallas/), en `claro`, `oscuro` y `movil`, con `pedidos-` delante.

| Pantalla | Imágenes |
|---|---|
| Pagos > Pedidos | `lista` |
| Un pedido | `uno` |
| Crear o editar | `nuevo` |
| Un justificante que paga varios plazos | `justificante` |
| Los plazos de una actividad | `actividad` |

## Reglas que propone para los pedidos y los plazos

- **Un estado por pedido, el siguiente paso:** por pagar, pago en revisión, por entregar o entregado. Solo «por entregar» va en lila, el color de lo que pide algo.
- **«Para encargar»** suma las unidades por talla: es lo que se le pide al proveedor.
- **Se entrega marcando a varios** y pulsando un botón.
- **Al crear uno** se ve al lado lo que verá la familia. Las tallas se escriben con comas; sin tallas, no se pregunta.
- **Un justificante de varios plazos** pide buscar el total en el banco y dice qué plazos paga. Se aceptan o se rechazan juntos.
- **Las cuotas no cambian:** ya se crean con plazos. Las actividades ganan los suyos, con fecha e importe, y tienen que sumar el precio.

## Comprobado en los pedidos

- Sin salirse de la pantalla: a 1440 en claro y oscuro, a 390, y a 360 con letra al 200 %.
- Los bocetos pasan la revisión de tipos. Se retiraron de `web/kraal` al terminar.

**Sin comprobar:** lector de pantalla, uso solo con teclado, móviles reales y Safari. A 360 con letra al 200 %, el título «Justificantes» se parte, como ya pasaba. Sin dibujar: los diálogos de cerrar un pedido y de cancelar uno, carga y error, que usan los componentes que ya hay.

# Control de pagos en la web del kraal

**Aprobada por el usuario el 31 de diciembre de 2026, menos «Cuadrar cuentas»**, que se cambia por «Ingresos y gastos», sin el saldo del banco. Sus imágenes (`cuadre*`) ya no valen. Paquete [17](../../../paquetes/17-control-de-pagos.md). De un vistazo: [conjunto-control.png](conjunto-control.png).

Montado con los componentes reales y datos inventados. Bocetos en [fuente/control/](fuente/control/); capturas en [pantallas/](pantallas/), en `claro`, `oscuro` y `movil`, con `control-` delante.

| Pantalla | Imágenes |
|---|---|
| Quién ha pagado | `control`, `control-varios`, `control-marcar` |
| Una persona | `persona`, `persona-deshacer` |
| Cuadrar cuentas | `cuadre`, `cuadre-bien`, `cuadre-apuntar` |
| El aviso en Pagos (la lista de pagos sigue debajo, como ahora) | `pagos` |

## Reglas que propone para el control de pagos

- **La tabla se lee como un Excel:** personas en filas, plazos en columnas, y lo que queda al final. En el móvil, cada persona es una línea con su resumen.
- **Se marca a varios** con las casillas de siempre. El botón del diálogo dice el total que se va a marcar.
- **Deshacer** va discreto, y solo en lo marcado a mano.

## Comprobado en el control de pagos

- Sin salirse de la pantalla: a 1440 en claro y oscuro, a 390, y a 360 con letra al 200 %.
- Los bocetos pasan la revisión de tipos. Se retiraron de `web/kraal` al terminar.

**Sin comprobar:** lector de pantalla, uso solo con teclado, móviles reales y Safari. Sin dibujar: la primera vez que se escriben los saldos, la vista «Todo», carga y error.

# Comunicación, renovación y correo del grupo en la web del kraal

**Propuesta del 2 de enero de 2027, a la espera de aprobación.** Paquetes [10](../../../paquetes/10-renovacion-de-ronda.md) y [11](../../../paquetes/11-avisos-y-notificaciones.md). El servidor ya está hecho. De un vistazo: [conjunto-comunicacion.png](conjunto-comunicacion.png), [conjunto-renovacion.png](conjunto-renovacion.png) y, en el móvil, [conjunto-comunicacion-movil.png](conjunto-comunicacion-movil.png).

Montado con los componentes reales y datos inventados. Bocetos en [fuente/comunicacion/](fuente/comunicacion/); capturas en [pantallas/](pantallas/), en `claro`, `oscuro` y `movil`, con `comunicacion-` delante.

| Pantalla | Imágenes |
|---|---|
| Tablón | `tablon`, `anuncio`, `anuncio-borrador`, `anuncio-nuevo`, `anuncio-publicar`, `anuncio-programar`, `anuncio-retirar` |
| Avisos de sección | `avisos`, `aviso`, `aviso-nuevo`, `aviso-enviar` |
| Preparar la ronda y abrir la renovación | `ronda-nueva`, `ronda-revisar`, `ronda-quedarse`, `ronda-abrir` |
| Seguir la renovación | `renovacion`, `renovacion-recordar`, `renovacion-ampliar`, `no-continuan` |
| Correo del grupo, en Ajustes | `correo-sin`, `correo-conectado`, `correo-caido` |

## Reglas que propone para la comunicación y la renovación

- **Comunicación** es un destino nuevo con dos sitios, «Tablón» y «Avisos de sección», en el primer control. Cada persona ve solo lo que su cargo permite, como dice el servidor (S147, S168): la coordinación de grupo publica en el tablón y lee los avisos, pero no los envía.
- **Antes de enviar o publicar se dice a cuántos llega** y a cuántos educandos no les llega nada. El aviso no se puede corregir después; el anuncio, sí, menos para quién es y si pide confirmación.
- **Junto al texto se recuerda** no poner datos de salud ni nombres de educandos. Al lado se ve lo que recibe la familia: el móvil y el correo nunca llevan el texto.
- **Se sabe cuántos lo han leído, no quiénes.** Solo salen los nombres de quien confirma, si se pidió (S174).
- **La renovación va en Censo**, no en Ajustes como decía el paquete: la secretaría no tiene Ajustes y necesita «No continúan». Al censo se llega desde una franja, como la de la revisión de datos.
- **Preparar no avisa a nadie.** Primero las fechas y las plazas, luego quién cambia de sección. «Que se queden este año» se hace marcando a varios; con quien ya está marcado, la acción es la contraria.
- **Una sección con más gente que plazas** se ve en la revisión y otra vez al abrir, y el botón lo dice.
- **Seguir la renovación** enseña primero lo que pide algo: quien no continúa. Tocar una cifra filtra la lista.
- **La secretaría** ve los totales y quién no continúa, con «Tramitar baja», que abre la pantalla que ya existe.

## Comprobado en la comunicación y la renovación

- Sin salirse de la pantalla: a 1440 en claro y oscuro, a 390, y a 360 con letra al 200 %.
- Los bocetos pasan la revisión de tipos. Se retiraron de `web/kraal` al terminar.

**Sin comprobar:** lector de pantalla, uso solo con teclado, móviles reales y Safari. A 360 con letra al 200 %, el título «Comunicación» se parte, como «Justificantes». Sin dibujar: la franja del censo, los diálogos de cancelar una ronda y de desconectar el correo, vacío, carga y error, que usan los componentes que ya hay.
