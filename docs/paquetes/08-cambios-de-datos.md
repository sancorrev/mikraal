# 08 · Cambios de datos y periodo de actualización

**Objetivo:** los datos del censo se mantienen al día porque la familia los corrige y el grupo solo confirma.

**Depende de:** 05, 07 · **Módulo:** `grupo` · **Sesiones:** 2

## Reglas

- Los datos del educando (nombre, apellidos, fecha de nacimiento, domicilio, teléfono propio, colegio si el grupo lo pide) cambian por solicitud. Aprueba la secretaría. Usa el motor de 05.
- La solicitud lleva solo los campos que cambian, con el valor que la familia tenía delante. Si el dato cambió entretanto, quien aprueba lo ve.
- La familia, y también el titular mayor de edad sobre sí mismo, puede enviar un cambio **cuando lo necesite**.
- **Periodo de actualización:** el grupo pide a todas las familias, o a las de unas secciones, que revisen sus datos (por ejemplo, antes de un campamento). Tiene fecha límite y mensaje.
- En un periodo, «Todo sigue igual» es una respuesta válida y completa, y guarda quién lo confirmó y cuándo.
- No responder genera recordatorios, pero no bloquea nada.
- Un cambio de fecha de nacimiento que altere la sección se avisa a la coordinación. No mueve a nadie automáticamente.

## App

- **Ficha de hijo > «Pedir un cambio»:** se editan los campos y se envían juntos. Los que tienen un cambio pendiente lo indican.
- **Revisar datos** (durante un periodo): una tarjeta por bloque, con «Sigue igual» o «Cambiar»: datos, tutores, documentos por caducar y salud. Termina con un resumen.
- Con varios hijos, el domicilio se propone para todos y la familia elige a quiénes aplica.
- La ficha de salud se confirma aparte, abriéndola: no se da por revisada con un botón general.

## Web del kraal

- **Solicitudes > Datos:** comparador de campos. Se puede aprobar una parte, que cuenta como «Ajustar y aprobar».
- **Censo > «Abrir periodo de actualización»:** secciones, fecha límite, mensaje y vista previa de lo que recibirá la familia.
- **Seguimiento:** respondidas y pendientes, con «Recordar a 12 familias». Como máximo, un recordatorio al día por familia.

## API y eventos

`POST /v1/familia/hijos/{id}/solicitudes-datos` · `POST /v1/familia/periodos/{id}/confirmar` · `POST /v1/kraal/periodos-actualizacion` · `GET …/{id}/seguimiento` · `POST …/{id}/recordar`

`grupo.periodo-actualizacion-abierto.v1`, `grupo.datos-confirmados.v1`, `grupo.datos-educando-cambiados.v1` (qué campos, no sus valores).

## Criterios de aceptación

- Confirmar que nada ha cambiado para dos hijos, con la ficha de salud incluida, lleva menos de 2 minutos.
- Si la secretaría cambió el domicilio después de que la familia abriera el formulario, la revisión muestra los tres valores: el que había, el actual y el propuesto.
- Aprobar el domicilio y rechazar el teléfono deja cada uno en su sitio, y la familia ve el motivo.
- Una familia incorporada durante el periodo también recibe la petición.
- Con dos tutores, responde uno y el otro ve quién lo hizo.
- Un cambio rechazado no altera nada y conserva lo que envió la familia.

## Fuera

Derechos de rectificación y supresión como trámite formal (14) e importaciones masivas.
