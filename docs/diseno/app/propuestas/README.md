# La app por dentro (15 a 19)

**Aprobadas por Santiago el 28 dic 2026, con la alternativa A para el inicio.** La 15 B está descartada y se guarda solo como referencia: no la programes. Todas de un vistazo: [conjunto.png](conjunto.png).

| # | Pantalla | Imágenes, en [pantallas/](pantallas/) |
|---|---|---|
| 15 A | **Elegida.** Inicio: una sola cola. Lo primero, en grande y con botón | `15a-inicio`, `15a-inicio-al-dia`, `15a-inicio-sin-cargar` |
| 15 B | *Descartada.* Inicio: una franja de color por persona | `15b-inicio`, `15b-inicio-al-dia`, `15b-inicio-sin-cargar` |
| 16 | Ficha de Nora | `16-ficha` |
| 17 | Documentos de Nora, con uno rechazado | `17-documentos` |
| 18 | Entregar un documento | `18-entregar`, `18-entregar-subiendo`, `18-entregar-error` |
| 19 | Consentimiento de imagen | `19-consentimiento`, `-elegida`, `-sin-derecho`, `-firmado` |

Cada imagen es lo que se ve al abrir, a 390 × 844 y 2×. Si hay que desplazarse, `…-entera.png` enseña toda la pantalla.

## Decidido

1. **Inicio: la A.** Dice qué hacer primero, respeta el orden del paquete 09 (lo vencido y lo más urgente, arriba) y aguanta igual con uno o con cuatro hijos. La B se entiende muy bien con dos, pero esconde qué corre más prisa, crece mucho con tres, obliga a repetir lo que vale para varios hijos («Nora y Mario») y quita el selector que pide el paquete 09.
2. **Barra inferior con dos destinos: Inicio y Familia.** Es lo que existirá con los paquetes 00 a 06. Los documentos se abren desde el inicio o desde la ficha. Calendario, Pagos y Avisos entrarán con sus paquetes; con cinco, el icono irá encima de la palabra.
3. **Firmar en dos toques:** elegir respuesta y «Firmar». Así nadie firma sin querer.
4. **Ficha: enseñar ya «pagar» y «recibir avisos»** entre lo que puede hacer cada tutor, aunque esas partes lleguen después: son derechos que el grupo ya fija.

## Reglas que fijan estas pantallas

- **Lo que te toca lleva fondo; lo que está en manos del grupo, no**, y lleva reloj. Siempre con palabra.
- Si un área falla se dice «al menos 3 cosas» y nunca «Estás al día». Si falla y no hay nada más, el titular será «Falta algo por cargar».
- A partir de cuatro pendientes, la A enseña tres y «Ver los 6 pendientes». Con una sola persona no hay selector.
- «Enviar otra vez», en el inicio, abre 17, donde está el motivo.
- En 19 el botón va después del texto y no fijo abajo: lo pide el paquete 06 y manda sobre la guía. «Sí» y «No» son idénticos hasta que se elige.
- El título del pendiente es el nombre del documento tal cual, y lo que hay que hacer va debajo: los nombres los pone cada grupo y no se pueden meter en una frase.

## Componentes nuevos

Barra inferior · selector de persona · pendiente destacado y fila de pendiente · fila en manos del grupo · aviso de área sin cargar · tramos «3 de 4» · tarjeta de rechazo con motivo · persona con lo que puede hacer · foto de página, con progreso y error · par de respuestas · texto de lectura (18/28).

## Datos que faltan en el contrato

Nada de esto está dibujado como si existiera:

- **Inicio:** no llegan la sección de cada hijo, la ronda ni el motivo del rechazo. Por eso se dice «Mira el motivo».
- **Lista de hijos (Familia, segunda tanda):** `Child` no trae el estado de la documentación que pide el paquete 03; habría que pedirla hijo a hijo.
- **Lista de documentos:** no trae cuándo se aprobó lo entregado; solo está en el detalle.
- **Texto para firmar:** no trae un resumen aparte. Qué se autoriza, para qué y cuánto dura tienen que estar en el propio texto. El de la imagen es la muestra BORRADOR del repositorio.

La ficha (16) junta dos llamadas: ficha y documentos. Quién revisa (18) sale del detalle del documento.

## Comprobado

Sin cortes a 360 y a 390, ni con la letra al 200 % a 390; todo lo pulsable, de 48 o más. Con letra grande, la barra y los botones dejan de ir fijos y la pluma se quita, para que no quede detrás del texto. Contrastes: blanco sobre `morado` 5,0 y sobre `morado-oscuro` 9,6; `tinta` sobre `lila` 11,6; `tinta-suave` sobre `gris` 5,9 y sobre `gris-medio` 4,9; círculo sin marcar 3,1. No se ha probado con lector de pantalla ni en móviles reales.

Las fotos de la 18 son dibujos sin datos. Para repetir las capturas: `node fuente/capturar.cjs [carpeta] [ancho] [letra] [escala]`; `conjunto.png` es la captura de `fuente/conjunto.html`.

---

# Tanda 2 (20 a 26, y titular)

**Aprobada por Santiago el 28 dic 2026, tal como está.** Todas de un vistazo: [conjunto-2.png](conjunto-2.png).

| # | Pantalla | Imágenes, en [pantallas/](pantallas/) |
|---|---|---|
| 20 | Familia: los hijos en grande y, debajo, tres filas de «Tu cuenta». Con editar mis datos | `20-familia`, `-sin-permiso`, `-sin-grupo`, `20-mis-datos` |
| 21 | Seguridad y cerrar sesión, aquí o en todos | `21-seguridad`, `21-cerrar-sesion`, `21-cerrar-sesion-todos` |
| 22 | Aceptar una invitación | `22-invitacion`, `-no-son`, `-avisado`, `-caducada`, `-usada`, `22-sin-invitacion` |
| 23 | Elegir grupo, solo con más de uno | `23-elegir-grupo`, `23-familia-varios-grupos`, `23-cambiar-grupo` |
| 24 | Detalle de un documento | `24-documento-al-dia`, `-en-revision`, `-por-caducar`, `-caducado`, `-caducado-en-revision` |
| 25 | Firmar por varios hijos | `25-firmar-varios`, `-una`, `-elegidas`, `-firmado`, `-normas`, `-normas-elegidos` |
| 26 | Inicio sin grupo | `26-sin-grupo`, `-invitacion`, `-solicitud` |
| 16 y 20 | Titular de su propia ficha | `20-titular`, `16-titular`, `16-titular-quien-actua` |

## Decidido en la tanda 2

1. **Los hijos, en tarjetas moradas grandes, todas iguales.** Es lo que evita que Familia parezca una lista de ajustes. Con cuatro hijos hay que desplazarse para llegar a «Tu cuenta».
2. **«Tus datos e idioma» en una sola pantalla**, como en 05. El idioma cambia al tocarlo; lo demás, al guardar.
3. **Cerrar sesión pregunta siempre dónde**, con «Solo aquí» ya marcado.
4. **En 25, cada hijo sin marcar.** Responder solo por Nora firma solo lo de Nora, y Mario sigue pendiente. Tocar otra vez una respuesta la quita.
5. **Titular sin hijos: su ficha y su cuenta son una sola pantalla**, la pestaña «Mi ficha». Si además tiene hijos, la pestaña sigue siendo «Familia», su tarjeta es «Yo» y abre `16-titular`.
6. **«Recogerme» no sale entre lo que alguien puede hacer por una persona adulta.** El derecho existe en el contrato, así que la app debe devolverlo tal como estaba.

## Reglas que fija

- **20.** Sin permiso para ver una ficha: nombre, sección y quién lo gestiona, sin motivos. Si el estado de los documentos no carga, se dice en la tarjeta; nunca «al día».
- **22.** De los hijos, solo nombre y apellidos. «No son mis hijos» vale para la invitación entera. Al unirse se va a Inicio. Si es para llevar la propia ficha, dice «Podrás llevar tu propia ficha» y «No soy yo», y después pide confirmar quién puede actuar por ti.
- **22, otros rechazos,** con la misma pantalla que «caducada»: anulada, «El grupo ha anulado esta invitación»; de otro correo, «Esta invitación es para otro correo», sin decir cuál; aún sin 18 años, «Podrás aceptarla cuando cumplas 18».
- **23.** Tocar un grupo lo abre. Solo salen los grupos donde se es familia o titular. Si el nombre no lleva número, van sus iniciales.
- **24.** Las páginas se abren al pulsar y no hay miniaturas: abrir un documento médico queda registrado. Los de *leer y firmar* no usan esta pantalla, sino la de firmado (19). Según la vigencia: «Caduca el…», «Vale para la ronda 2026–27» o «No caduca». «Retirar el envío» pide confirmación, con la forma de `22-invitacion-no-son`.
- **24, textos neutros:** «Enviar uno nuevo», no «la nueva», porque el nombre del documento lo pone cada grupo.
- **25.** Solo se juntan hijos con el mismo texto, versión, idioma y redacción. Quien tiene 18 años lleva otra redacción y se firma aparte. Se firma todo o nada.
- **26.** Una solicitud a medias usa el pendiente destacado de 15. Con varias invitaciones, una destacada y las demás en filas.

## Componentes nuevos

Tarjeta de hijo · tarjeta de grupo · estado del documento, con icono y palabra · línea del historial.

Vienen de las 14 primeras: opción grande (08), casilla (03), interruptor (09), botones de idioma (05) y pluma al pie (04 y 09). Aquí los círculos sin marcar son `gris-control`, como en 19.

## Datos que faltan en el contrato

- **Estado de la documentación en `Child`** (20). Está previsto y **sí está dibujado**. Hacen falta tres números: al día, total y los que te tocan. Con solo los dos primeros no se puede decir «Te toca 1 cosa».
- **Cerrar sesión solo aquí** (21): el contrato solo tiene la operación de cerrarlas todas.
- **Dirección para cambiar la contraseña** en el proveedor (21). La verificación en dos pasos, opcional para familias, tampoco está y no se ha dibujado.
- **Dirección de contacto** en mis datos (20): el paquete 03 la pide y `Account` no la tiene. No está dibujada. Tampoco se puede cambiar el correo.
- **Consultar una invitación por su enlace** (22): solo se listan las pendientes. Para saber que está caducada o usada hay que intentar aceptarla, y la respuesta no dice de qué grupo es. Por eso esas pantallas no lo nombran. «Usada» no distingue aceptada de rechazada.
- **Contacto de la secretaría** (22): no hay ninguno, y por eso no hay botón para escribirle.
- **Quién envió un documento** (24): no llega. El paquete 03 pide que lo que resuelve un familiar conste con su nombre.
- **Confirmar quién actúa por ti** no es un tipo de pendiente del inicio: solo se ve en «Mi ficha».

## Comprobado

A 360 y 390 de ancho, con letra normal y al 200 %: sin cortes y todo lo pulsable de 48 o más. Contrastes calculados: blanco sobre `morado` 5,0; `tinta` sobre `lila` 11,6; `tinta-suave` sobre blanco 6,7 y sobre `gris-medio` 4,9; casilla e interruptor sin marcar 3,5 sobre blanco; círculo sin marcar 3,1 sobre `gris`. Los tramos sin completar de la tarjeta de hijo tienen 1,9 sobre `morado`: son adorno, el dato está escrito encima. Las capturas de 15 a 19 no cambian.

**Sin comprobar:** lector de pantalla, móviles reales, otros idiomas, y los estados de carga y sin conexión, que no están dibujados. Los de «Reglas» que solo llevan texto tampoco tienen imagen.

Para repetir solo estas capturas: `node fuente/capturar.cjs pantallas 390 16 2 "^2|titular"`.

---

# Tanda 3 (27 a 34)

**Aprobada por Santiago el 29 dic 2026.** Va en cuatro bloques: salud, cambios de datos, renovación y avisos.

Decidido:

1. **28: la B.** Para cambiar algo se elige qué cambia. La 28 A está descartada: no la programes.
2. **28:** se puede dejar una pregunta sin contestar.
3. **31:** una tarjeta responde por todos los hijos a la vez, menos en salud, que se abre una a una.
4. **31, salud:** los botones van al final de la ficha, no fijos abajo.
5. **32:** cada paso se responde por todos los hijos.
6. **Barra inferior:** Inicio, Avisos y Familia, con el número de avisos sin leer. Sustituye a la campana del paquete 09.
7. **31, documentos:** «Visto» y «Enviar uno nuevo», en vez de «Sigue igual» y «Cambiar», que no encajaban con algo a punto de caducar.

## Salud (27 a 29)

De un vistazo: [conjunto-3-salud.png](conjunto-3-salud.png).

| # | Pantalla | Imágenes, en [pantallas/](pantallas/) |
|---|---|---|
| 27 | Ficha de salud | `27-salud`, `-nunca`, `-en-revision`, `-cambio`, `-ajustada`, `-solo-ver`, `-sin-derecho`, `-titular` |
| 28 | Formulario, común a los dos caminos | `28-pregunta`, `-no`, `-detalle`, `-medicacion`, `-contactos`, `-resumen`, `-enviado`, `-error`, `-salir` |
| 28 A | *Descartada.* Para cambiar algo: las 7 preguntas, una a una | `28a-camino` |
| 28 B | **Elegida.** Para cambiar algo: elegir qué cambia | `28b-elegir`, `28b-paso` |
| 29 | Quién la ve y quién la ha abierto | `29-quien-la-ve`, `-nadie` |

**Tres respuestas, tres formas.** «Sí» es una tarjeta gris con lo que escribió la familia. «No» es una frase entera sin fondo: «No tiene alergias». «Sin contestar» es una tarjeta lila con icono y esas dos palabras. Se distinguen también sin color.

**28, A o B.** La primera vez se contestan todas en los dos casos. La duda es al cambiar algo: A obliga a repasarlo todo y puede descubrir otro dato viejo, pero cambiar una dosis son 9 toques. Con B son 5, sin contar escribir. Recomiendo B: un cambio fácil de enviar se envía, y el repaso completo ya lo piden los periodos y la renovación.

Reglas que propone:

- Ninguna pregunta viene marcada, tampoco «¿La lleva encima?»: un interruptor apagado se guardaría como un «no» que nadie ha dicho.
- Se puede «Dejar sin contestar». Obligar a elegir produciría «No» falsos.
- Con un cambio sin revisar, arriba va el aviso y debajo «Lo aprobado».
- «Firmar y enviar» va después del texto de la declaración, como en 19.
- Un cambio rechazado usa la tarjeta de rechazo de 17, con el mensaje del grupo. Sin imagen.
- Si la clave de la ronda se destruyó, se usa `27-salud-nunca`, diciendo que lo anterior ya no se puede leer. Sin imagen.
- Titular: los mismos pasos con «tú» («¿Tienes alergias?») y su propia declaración.
- La pantalla se tapa al pasar a segundo plano, hasta donde deje el navegador (07).

**Componentes nuevos:** bloque de respuesta (sí, no, sin contestar) · antes y ahora · pasos con el nombre encima · campo de texto largo · par de respuestas en una línea · contacto con orden, con botones de subir y bajar en vez de arrastrar.

**Datos que faltan en el contrato:**

- **Quién envió el cambio de salud:** `FamilyHealthChange` no lo dice. Por eso pone «Se envió» y no «Enviaste».
- **Teléfono de los tutores:** `suggestedContacts` trae nombre y parentesco, sin teléfono. La primera vez hay que escribirlo.
- **De qué sección es la coordinación que abrió la ficha:** solo llega el tipo de cargo. Por eso pone «Coordinación de sección».
- **Quién puede cambiarla** (`27-salud-solo-ver`): no viene con la ficha de salud; sale de la ficha del hijo, que es otra llamada.

## Cambios de datos (30 y 31)

De un vistazo: [conjunto-3-datos.png](conjunto-3-datos.png).

| # | Pantalla | Imágenes |
|---|---|---|
| 30 | Pedir un cambio, desde la ficha, y cómo se ve la respuesta | `30-ficha`, `30-pedir-cambio`, `30-domicilio`, `30-cambio-listo`, `30-respuesta` |
| 31 | Revisar los datos en un periodo de actualización | `31-revisar`, `-a-medias`, `31-salud`, `31-resumen`, `31-ya-respondido` |

`30-ficha` es la 16 aprobada con dos añadidos: la fila de la ficha de salud y, en «Sus datos», lo que está en revisión y «Pedir un cambio». La 16 no se ha tocado.

**Toques de 31, dos hijos sin cambios: 10** desde el inicio. Abrir 1, tres tarjetas 3, salud de cada uno 2 + 2, seguir 1, enviar 1. Debería caber en menos de 2 minutos, pero es un cálculo: no se ha cronometrado con nadie.

Reglas que propone:

- **30.** Un dato en revisión pierde el fondo y lleva reloj, con lo pedido y lo que consta. Se puede tocar para corregirlo. Al enviar otro cambio la app vuelve a mandar lo que seguía en revisión, porque solo cabe una solicitud abierta (S85).
- **30.** El domicilio nuevo viene marcado para todos los hijos que esa persona puede cambiar; se desmarca a quien no viva ahí.
- **31.** Cada tarjeta junta a Nora y a Mario, y un toque responde por los dos. «Cambiar» pregunta por quién y abre 30, o 18 si es un documento.
- **31.** Los botones de `31-salud` van al final de la ficha y no fijos abajo, para que nadie la confirme sin pasar por ella.
- **31.** Si el otro tutor respondió solo por uno, esa parte sale hecha con su nombre y queda la del otro.
- La confirmación de 30 usa la forma de `28-enviado`: «Lo confirmará la secretaría».
- Titular: una sola persona, sin nombres en las tarjetas. «¿Tu salud sigue igual?».

**Componentes nuevos:** tarjeta de revisión con su par de respuestas · fila de resumen, con marca o lápiz.

**Datos que faltan en el contrato:**

- **Cambiar quién cuida de alguien:** el periodo deja decir que ha cambiado, pero no hay ninguna operación para contar qué. Por eso remite a la coordinación, de la que tampoco hay contacto.
- **Documentos por caducar:** no vienen con el periodo; hay que pedir los de cada hijo aparte.

## Renovación de ronda (32)

De un vistazo: [conjunto-3-renovacion.png](conjunto-3-renovacion.png).

| Qué | Imágenes |
|---|---|
| El recorrido | `32-inicio`, `32-quien`, `-quien-no`, `-datos`, `-salud`, `-documentos`, `-firmas`, `-resumen`, `-terminada` |
| Retomarla, o que la termine otra persona | `32-seguir`, `-sin-firma`, `-cambio-otro` |
| Titular | `32-titular`, `-titular-seguir` |

**Un solo camino.** Cada paso se responde por todos los hijos a la vez y, al volver otro día, `32-seguir` enseña qué está hecho, por quién y qué toca. No hay un segundo camino porque la alternativa, empezar siempre por ese índice, son las mismas pantallas con más toques.

**Toques, dos hijos sin cambios: 18** desde el inicio. Renovar 1, quién continúa 3, datos 2, salud 5, normas 3, imagen 3, terminar 1. Con un documento que se deja para después, 19. Debería caber en menos de 3 minutos, pero es un cálculo: no se ha cronometrado con nadie.

Qué reutiliza:

- **Datos:** la tarjeta de `31-revisar`. «Cambiar» abre 30.
- **Salud:** abre `31-salud` de cada uno, y 28 si algo cambia. La renovación solo dice «Revisada», nunca si cambió algo.
- **Documentos:** «Enviar uno nuevo» abre 18. Si nada caduca ni falta, el paso no aparece.
- **Firmas:** la 25, con los pasos de la renovación encima.

Reglas que propone:

- «Continúa» y «No continúa» pesan lo mismo y ninguna viene marcada. Al decir que no, se cuenta qué pasa después, sin pedir motivo ni confirmarlo otra vez.
- Los pasos siguientes solo son para quien continúa. Si cambia de sección, pone «Pasa a Tropa» en lugar de «Sigue en».
- Si la empezó entera la otra persona, el titular de `32-seguir` es «Sergio ya ha empezado».
- Quien no puede firmar llega hasta ahí y ve el nombre de quien puede, sin motivos de familia.
- Fuera de plazo: la entrada desaparece del inicio y, si se llega por un enlace, dice «El plazo terminó el jue 30 sep» y que lo lleva la coordinación. Sin imagen.

**Componente nuevo:** índice de pasos: hecho, con marca; el que toca, con flecha; sin hacer, con un punto y la palabra.

**Datos que faltan en el contrato:**

- **Cambiar quién cuida de alguien:** igual que en 31. Remite a la coordinación, de la que no hay contacto.
- **Documentos:** no vienen con la renovación; hay que pedirlos aparte.
- **En el inicio:** el pendiente no dice si está empezada ni si solo falta la firma de otra persona. Sergio la seguiría viendo como algo suyo.

## Avisos y notificaciones (33 y 34)

De un vistazo: [conjunto-3-avisos.png](conjunto-3-avisos.png).

| # | Pantalla | Imágenes |
|---|---|---|
| 33 | Avisos: tablón y avisos por fecha | `33-avisos`, `33-vacio`, `33-vacio-hijo`, `33-aviso` |
| 33 | Anuncio del tablón | `33-anuncio`, `-confirmado`, `-cambiado` |
| 33 | Inicio con el tablón y la barra nueva | `33-inicio` |
| 34 | Permiso, iPhone sin instalar y denegado | `34-permiso`, `34-iphone`, `34-denegado` |
| 34 | Preferencias por tipo y canal | `34-preferencias-b`, `-minimo-b`, `-sin-activar` |

**Barra inferior: Inicio · Avisos · Familia.** El icono va al lado de la palabra; cabe a 360. Cuando lleguen Calendario y Pagos y sean cinco, el icono pasará encima. Los avisos sin leer se cuentan en un número sobre Avisos, que un lector de pantalla lee como «2 sin leer». Sustituye a la campana prevista en el paquete 09: las dos llevarían al mismo sitio.

Reglas que propone:

- **33.** Sin leer: con fondo y las palabras «Sin leer». Leído: sin fondo y «Leído». Lila solo si piden confirmarlo.
- **33.** Un aviso no tiene título: manda la sección, con quién lo envía y el principio del texto.
- **33.** «Confirmar que lo he leído» va al final, después del texto y los adjuntos. Si el anuncio cambia después, se dice arriba y se pide otra vez.
- **33.** En el inicio, un cambio de salud en revisión es «Un cambio de Nora», sin decir de qué.
- **34.** Se pregunta después del primer envío. «Ahora no» no gasta el permiso del navegador, que solo se pide al tocar «Activar». No se vuelve a preguntar solo: queda en «Cómo te avisamos».
- **34.** El aviso de muestra lleva el texto real del backend.
- **34.** Si alguien quitó el correo en un tipo y ese móvil no recibe avisos, no le llegaría nada: `34-preferencias-sin-activar` debe decirlo en vez de «te llegan por correo», y lo mismo en `34-denegado`. Sin imagen.
- **34.** «Cómo te avisamos» se abre desde Avisos y desde «Tu cuenta», en Familia. La fila de Familia no está dibujada.
- Titular: «Cambios en tu ficha» y «tu sección», y en la barra «Mi ficha».

**Componentes nuevos:** tarjeta de aviso · barra de tres con número · muestra de notificación · par de casillas por canal · pasos numerados.

**Datos que faltan en el contrato:**

- **Quién publica un anuncio:** `FamilyAnnouncement` no lo trae. Solo se enseña quién envía en los avisos de sección.

## Repaso con la skill `frontend-design` (aprobado el 29 dic 2026)

Pedido por Santiago el 29 dic 2026. El estilo no cambia: manda la guía. Dos pantallas caían en tarjetas idénticas apiladas y se han rehecho. Valen las `-b`; las originales quedan como referencia.

- **`34-preferencias-b` y `34-preferencias-minimo-b`:** una sola tabla, con los tipos en filas y «Móvil» y «Correo» en columnas. Mide 926 de alto en vez de unos 1.300. Con la letra al 200 % cada casilla recupera su palabra al lado; con lector de pantalla la lleva siempre.
- **`31-revisar-a-medias-b`:** lo contestado se pliega en una línea, como ya hace la salud, y el fondo queda solo para lo que falta. Tocar la línea la vuelve a abrir. En 32 no cambia nada.

## Comprobado en la tanda 3

- **Tamaños:** a 390 y 360 de ancho, con letra normal y al 200 %, sin cortes y con todo lo pulsable de 48 o más.
- **Contrastes calculados:** blanco sobre `morado` 5,0 y sobre `morado-oscuro` 9,6; `tinta` sobre `lila` 11,6; `tinta-suave` sobre `gris` 5,9. Sin marcar, casillas y círculos: 3,1 sobre `gris` y 3,5 sobre blanco. Sobre `lila` no llegarían (2,2) y por eso no hay ninguno.
- **Lo ya aprobado:** las 66 capturas de 15 a 26 salen idénticas con los estilos nuevos.

**Sin comprobar:** lector de pantalla, móviles reales, otros idiomas, los tiempos con personas, y los estados de carga y sin conexión, que no están dibujados. Los pasos de `34-iphone` y `34-denegado` están escritos sin probarlos en un teléfono: cambian según la versión y el navegador.

Para repetir solo estas capturas: `node fuente/capturar.cjs pantallas 390 16 2 "^(2[7-9]|3)"`.

# Tanda 4 (35 a 38): calendario y actividades

**Aprobada por el usuario el 30 de diciembre de 2026.** Paquete [12](../../../paquetes/12-calendario-y-actividades.md). De un vistazo: [conjunto-4-calendario.png](conjunto-4-calendario.png) y [conjunto-4-inscribir.png](conjunto-4-inscribir.png). La web del kraal va aparte, en [kraal/propuestas](../../kraal/propuestas/README.md).

| # | Pantalla | Imágenes |
|---|---|---|
| 35 | Inicio con «Lo próximo» | `35-inicio` |
| 35 | Calendario: lista, por meses y vacío | `35-calendario`, `35-mes`, `35-vacio` |
| 36 | Una actividad, según cómo esté | `36-actividad`, `-con-plaza`, `-con-plaza-los-dos`, `-completa`, `-en-espera`, `-sin-derecho`, `-cerrada`, `-reunion`, `-cancelada` |
| 37 | Inscribir y firmar | `37-inscribir`, `-uno`, `-elegidos`, `-resto` |
| 37 | Qué ha pasado | `37-hecho`, `-nora`, `-uno`, `-plaza`, `-kraal`, `-otra-vez`, `37-agotadas`, `37-en-espera` |
| 37 | La familia tiene que responder | `37-plaza`, `37-en-el-momento`, `37-otra-vez` |
| 37 | Cancelar | `37-cancelar` |
| 38 | Llevarlo a Google, Apple u Outlook | `38-enlace`, `38-listo`, `38-activo` |

## Reglas que propone

- **35. Se entra desde el inicio**, por «Lo próximo» y «Ver el calendario». La barra inferior no cambia: el usuario pidió no tocarla (S418).
- **35. Manda el día.** El número va grande a la izquierda y lo de un mismo día cuelga de él una sola vez.
- **35. El fondo dice si te toca:** lila, espera tu respuesta; gris, puedes responder; sin fondo, solo para saberlo. Siempre con palabra.
- **35. Por meses:** cada actividad es una hoja del mosaico bajo el día, y lo que dura varios, una banda. Al tocar un día se ve debajo.
- **36. Arriba, qué, cuándo y para quién.** Después, lo que cambia la decisión, según el estado: tu familia, las plazas o el plazo. A quien no está convocado se le dice por qué.
- **37. Inscribir es una sola pantalla:** quién va, el texto, el total y firmar. Nadie sale marcado y **cada hijo se marca por separado**: tocar a uno no cambia a los demás. El total y el botón cambian con quién va; el botón va después del texto y dice por quién firmas (S419). Si solo queda uno sin plaza, no se pregunta quién va.
- **37. Si las plazas se acaban al firmar,** no entra nadie a medias: se elige quién va y quién espera.
- **37. Plaza ofrecida, inscripción del kraal y firmar otra vez** son la misma pantalla con otra cabecera.
- **37. Cancelar** es de una sola persona: las demás conservan su plaza. Dice qué pasa con la plaza y con el dinero, y si se puede volver.
- **38. El enlace se enseña una vez** y avisa de que es personal. «Abrir en mi calendario» solo sale donde el sistema lo abre (iPhone, iPad y Mac).
- Nada dice «inscrito» ni «inscrita»: el grupo no guarda el género. Se dice «Tiene plaza».

**Programadas el 30 de diciembre de 2026.** En qué se apartan del dibujo: S424 en [decisiones-abiertas.md](../../../decisiones-abiertas.md).

**Componentes nuevos:** día con sus actividades · mes · dato con icono · par de datos · persona con su estado y acción · cabecera de actividad · total antes de firmar.

## Datos que faltan en el contrato

**Dibujado, y ya añadido (S423):**

- **Calendario:** la fecha límite y si sigue abierta («Plazo hasta el 10 nov»), y la autorización de cada hijo («Falta firmar otra vez»).

**Sin dibujar, porque no llega:**

- Qué ha cambiado cuando se pide firmar otra vez. Solo se dice que ha cambiado.
- La copia de la autorización firmada, desde la actividad.
- Cuándo se canceló una actividad.
- El puesto en la lista de espera y cuántas horas habrá para aceptar.

**Depende del paquete 13:** pagar. Hasta entonces se dice «Quedan 36 € por pagar. El grupo te dirá cómo».

## Comprobado en la tanda 4

- **Quién va:** marcar y desmarcar a cada uno, con el dedo y con el teclado, y seguir el recorrido de uno solo, de los dos y de quien queda. Antes, tocar a uno marcaba a los dos (corregido el 30 de diciembre).
- **Tamaños:** todas las pantallas a 390 y 360 con letra normal, y a 390 con letra al 200 %. Sin cortes y con todo lo pulsable de 48 o más.
- **Lo ya aprobado:** las 164 capturas de 15 a 34 salen idénticas con los estilos nuevos.

**Sin comprobar:** lector de pantalla, móviles reales, otros idiomas y que inscribir a dos hijos lleve menos de un minuto. Sin dibujar: carga, error y sin conexión, que usan los componentes que ya hay, y el titular («tú»). Los nombres de los menús de Google y Outlook en `38-listo` están escritos sin probarlos.

Para repetir solo estas capturas: `node fuente/capturar.cjs pantallas 390 16 2 "^3[5-8]"`.

# Tanda 5 (39 a 42): pagos

**Aprobada y programada el 30 de diciembre de 2026.** Lo que cambia al programarla, en S442. Paquete [13](../../../paquetes/13-pagos.md). De un vistazo: [conjunto-5-pagos.png](conjunto-5-pagos.png). La tesorería va aparte, en [kraal/propuestas](../../kraal/propuestas/README.md#pagos-en-la-web-del-kraal).

| # | Pantalla | Imágenes |
|---|---|---|
| 39 | Inicio con «Pagos» | `39-inicio` |
| 39 | Pagos de la familia | `39-pagos`, `-atencion`, `-al-dia`, `-vacio` |
| 40 | Un pago, según cómo esté | `40-pago`, `-copiado`, `40-fuera-de-plazo`, `40-cuenta-cambiada`, `40-otro-justificante`, `40-sin-cuenta`, `40-en-revision`, `-otra`, `40-pagado` |
| 41 | Añadir el justificante | `41-justificante`, `-listo`, `-error` |
| 42 | Enviado | `42-enviado` |
| 36 y 37 | Pagar desde una actividad | `36-con-plaza-por-pagar`, `37-hecho-por-pagar` |

## Reglas que propone en la tanda 5

- **Se entra desde el inicio**, por los pendientes y por «Pagos». La barra inferior no cambia (S418).
- **Manda la fecha límite**, como en el calendario. Lila es lo que pide algo ya (fuera de plazo u otro justificante); gris, lo que está por pagar. Siempre con palabra.
- **Una transferencia por pago**, cada una con su concepto. El concepto va destacado: es lo que no puede fallar.
- **Si la cuenta ha cambiado**, se dice antes de los datos y se pide comprobarlo en persona o por teléfono (S431).
- **Si piden otro justificante**, se lee el mensaje de la tesorería y se dice que no se repita la transferencia.
- **El justificante solo lo abre quien lo envió.** La otra persona ve que está enviado.
- **Al enviar uno**, se ofrece el siguiente pago pendiente.

**Sin dibujar, porque no llega:** si un pago se ha devuelto (S440).

## Comprobado en la tanda 5

- A 390 y 360, con letra normal y al 200 %: sin cortes y con todo lo pulsable de 48 o más.
- Los estilos nuevos no cambian las pantallas de 15 a 38. Siete capturas de 36 y 37 ya no coincidían antes de esta tanda con lo que dibujan sus fuentes; no se han tocado.

**Sin comprobar:** lector de pantalla, móviles reales y otros idiomas.

# Tanda 6 (43 a 48): tus datos y privacidad

**Aprobada por el usuario el 31 de diciembre de 2026 y programada.** Paquete [14](../../../paquetes/14-derechos-rgpd.md). De un vistazo: [conjunto-6-privacidad.png](conjunto-6-privacidad.png). Lo que ve el kraal, en [kraal/propuestas](../../kraal/propuestas/README.md#bajas-y-borrado-de-datos-en-la-web-del-kraal).

Montada con los componentes reales y datos inventados. Bocetos en [fuente/privacidad/](fuente/privacidad/).

| # | Pantalla | Imágenes |
|---|---|---|
| 43 | Entrada, en Familia | `43-familia` |
| 43 | Tus datos y privacidad | `43-privacidad`, `43-con-peticion`, `43-de-quien` |
| 44 | Llevarte una copia | `44-copia`, `-preparando`, `-lista`, `-incompleta`, `-caducada`, `-error` |
| 45 | Cuánto tiempo se guarda cada cosa y textos legales | `45-cuanto-tiempo`, `45-texto-legal` |
| 46 | Pedir la baja, con o sin borrado | `46-quien`, `46-que`, `46-baja`, `46-borrado`, `46-ya-fuera`, `46-enviada` |
| 47 | Una petición, según cómo esté | `47-esperando`, `47-de-otro`, `47-aceptada`, `47-no-aceptada`, `47-terminada` |
| 48 | Eliminar tu cuenta | `48-eliminar`, `-unico-tutor`, `-dos-grupos`, `-confirmar`, `-eliminada` |

## Reglas que propone en la tanda 6

- **Todo en un sitio**, dentro de Familia. La barra inferior no cambia (S418). «Tus datos e idioma» pasa a llamarse «Tu nombre e idioma», para que no se confunda.
- **Una petición abierta va arriba**, en lila, con la fecha límite del grupo.
- **La copia no la aprueba nadie.** Dice qué lleva, hasta cuándo se puede descargar y que lleva datos de salud.
- **Baja y borrado se eligen en una pantalla**, sin nada marcado. Lo que pasa después aparece al elegir, antes de enviar.
- **Antes de borrar se ofrece la copia.** No se pregunta el motivo ni se intenta retener a nadie.
- **Darse de baja y eliminar la cuenta son cosas distintas** y cada pantalla lo dice.
- **Si nadie más responde por un hijo**, se ofrece pedir antes su baja, pero no se impide eliminar la cuenta.
- **Eliminar la cuenta pide entrar otra vez** y confirmarlo.
- Los plazos y los textos legales salen marcados como **BORRADOR** (D6).

## Comprobado en la tanda 6

- A 390 y 360 con letra normal, y a 360 con letra al 200 %: sin cortes y con todo lo pulsable de 48 o más.
- Los bocetos pasan la revisión de tipos con los componentes reales. Se retiraron de `web/family` al terminar.

**Sin comprobar:** lector de pantalla, móviles reales y otros idiomas. Sin dibujar: carga y sin conexión, que usan los componentes que ya hay, y el titular («tú»).

# Tanda 7 (49 a 51, y cambios en 39 y 40): plazos y pedidos

**Aprobada por el usuario el 31 de diciembre de 2026.** Paquete [15](../../../paquetes/15-plazos-pedidos-y-loteria.md), partes 1 y 2. De un vistazo: [conjunto-7-plazos-y-pedidos.png](conjunto-7-plazos-y-pedidos.png). Lo que ve el kraal, en [kraal/propuestas](../../kraal/propuestas/README.md#pedidos-y-plazos-en-la-web-del-kraal).

Montada con los componentes reales y datos inventados. Bocetos en [fuente/pedidos/](fuente/pedidos/).

| # | Pantalla | Imágenes |
|---|---|---|
| 39 | Pagos, con «Pedir al grupo» | `39-pedir-al-grupo` |
| 40 | Un pago con plazos | `40-plazos`, `-todo`, `-campamento`, `-en-revision` |
| 49 | Un pedido del grupo | `49-pedido`, `49-pedido-cerrado` |
| 50 | Pedir para un hijo | `50-pedir`, `-lleno`, `-cambiar` |
| 51 | Pedido hecho | `51-pedido-hecho` |

## Reglas que propone en la tanda 7

- **La cuota sale una sola vez en la lista**, por el plazo que toca. Al abrirla se elige pagar ese plazo o todo lo que queda.
- **Viene elegido el plazo que toca**: pagar más nunca se da por hecho. El importe de arriba y el de la transferencia cambian con lo elegido.
- **Una transferencia, un justificante y un recibo**, aunque pague varios plazos.
- **Los pedidos van dentro de Pagos**, al final y sin lila: son opcionales y no se deben. La barra inferior no cambia (S418).
- **Cada hijo tiene su pedido.** La talla aparece al añadir un artículo, y sin talla no se puede enviar.
- **El total está siempre a la vista**, junto al botón.
- **Se cambia o cancela** hasta la fecha del grupo, si aún no se ha enviado el justificante.

## Comprobado en la tanda 7

- A 390 y 360 con letra normal, y a 390 con letra al 200 %: sin cortes y con todo lo pulsable de 44 o más.
- Los bocetos pasan la revisión de tipos. Se retiraron de `web/family` al terminar.

**Sin comprobar:** lector de pantalla, móviles reales y otros idiomas. Sin dibujar: carga, error y sin conexión, que usan los componentes que ya hay; el pedido del titular («tú»); y la frase «en 2 plazos» en las condiciones de una actividad (36).
