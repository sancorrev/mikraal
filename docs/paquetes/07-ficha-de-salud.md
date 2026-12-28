# 07 · Ficha de salud

**Objetivo:** la familia cuenta lo que el grupo debe saber para cuidar a su hijo, y solo lo ve quien debe.

**Depende de:** 05, 06 · **Módulo:** `grupo` · **Sesiones:** 2–3

Es el paquete más sensible. Pide una revisión de seguridad aparte antes de usarlo con datos reales, que además exige tener cerrada la evaluación de impacto (EIPD).

## Quién la ve

| Situación | Acceso |
|---|---|
| Siempre | Tutores o familiares con «ver la ficha», la propia persona si es mayor de edad, coordinación de su sección y coordinación de grupo |
| Durante una actividad | Además, los scouters participantes. Llega con Actividades del kraal |
| Emergencia | Cualquier scouter, con registro y aviso. Fuera de este paquete |
| Nunca | Secretaría, tesorería y demás cargos |

La pantalla de cargos dice que la coordinación de grupo solo entra por emergencia. Está **desactualizada**: los requisitos del 2 de noviembre le dan acceso.

## Contenido

Formulario de mikraal. El grupo puede añadir unos pocos campos de texto o de sí/no.

- Alergias: qué, qué le pasa y qué hacer.
- Medicación: nombre, dosis y pauta tal como las escribe la familia, y si la lleva encima.
- Dieta.
- Enfermedades o lesiones que convenga conocer.
- Otras observaciones.
- Contactos de emergencia, por orden, a partir de los tutores.

Cada bloque empieza con una pregunta de sí o no. **«No tiene alergias» y «sin contestar» son cosas distintas** y se guardan y muestran distintas: confundirlas es peligroso.

La tarjeta sanitaria es un documento *aportar* (05).

## Reglas

- Cada envío es una solicitud de cambio. La aprueba la **coordinación de sección**. Al enviar, la familia firma que los datos son correctos (06).
- Un cambio sin revisar puede ser urgente. Por eso, quien puede ver la ficha ve la versión aprobada **y** un aviso claro de «Hay un cambio sin revisar», con acceso a él.
- mikraal guarda y enseña lo que escribe la familia. No interpreta, no completa ni sugiere tratamientos.

## Protección

- Todo el contenido se cifra en el servidor antes de llegar a la base de datos, con la clave del grupo y la ronda.
- No se puede buscar, ordenar ni exportar.
- Nunca en eventos, logs, correos, notificaciones, analítica ni mensajes de error. Los eventos llevan el identificador y nada más: ni siquiera «tiene alergias».
- En el móvil no se guarda en disco, ni como borrador. Si la app se cierra a medias, se pierde lo escrito y se avisa antes.
- La pantalla se oculta al pasar a segundo plano, hasta donde el navegador lo permite, y va con `Cache-Control: no-store`.
- Cada consulta queda auditada. La familia puede ver quién del grupo la ha consultado.

## App

- **Ficha:** resumen por bloques, «Última revisión: 14 sep», estado y «Enviar un cambio».
- **Formulario** en pasos cortos, uno por bloque, con los datos actuales ya puestos. Al final se resume **solo lo que cambia**.
- **Quién la ve:** explicación breve y lista de consultas.
- Texto de ayuda: «Escribe lo que tendría que saber quien esté con Lucía».

## Web del kraal

- **Ficha de educando > Datos de salud:** cerrado por defecto. Al abrirlo se registra la consulta y se dice.
- **Solicitudes:** en la lista solo pone «Cambio en la ficha de salud». El detalle se ve al abrir, con comparador.
- Si la aprobación llega tras un ajuste, la familia ve qué se cambió: no puede quedar una corrección silenciosa en un dato médico.

## API y eventos

`GET /v1/familia/hijos/{id}/salud` · `POST /v1/familia/hijos/{id}/salud/solicitudes` · `GET …/salud/consultas` · `GET /v1/kraal/educandos/{id}/salud`

Respuestas con `Cache-Control: no-store`. Evento: `grupo.ficha-salud-actualizada.v1`, solo con identificadores.

## Criterios de aceptación

- Un volcado de la base de datos no contiene en claro un texto de prueba escrito en la ficha. Tampoco los logs, las trazas, los eventos ni el almacenamiento del móvil.
- La secretaría y un scouter sin cargo reciben un rechazo, y el intento queda registrado.
- Cada apertura genera una sola entrada de auditoría con la persona y el cargo; si la auditoría falla, la ficha no se muestra.
- «Sin contestar» y «No» se distinguen en la app, en la web y en la API.
- Con un cambio pendiente, la coordinación ve la versión aprobada y el aviso.
- Destruida la clave de la ronda, la ficha no se puede recuperar.
- Retirar a un tutor «ver la ficha» le impide verla de inmediato, incluso con la pantalla abierta al recargar.

## Fuera

Acceso de emergencia, acceso por actividad, uso sin conexión (app del kraal) y cálculo de dietas.
