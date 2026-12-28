# 11 · Avisos, tablón y notificaciones

**Objetivo:** lo que el grupo quiere decir llega a las familias, y lo que les toca hacer también, sin saturarlas.

**Depende de:** 03, 09 · **Módulo:** `actividades` · **Sesiones:** 3

## Reglas

- La comunicación va en **una sola dirección**. No hay chat ni respuestas; las dudas siguen por donde las llevan hoy.
- **Aviso:** lo envía cualquier scouter a su sección, por push y correo.
- **Anuncio del tablón:** lo publica quien tiene ese permiso, para todo el grupo o unas secciones. Tiene fecha, queda fijado hasta entonces, admite un recordatorio y se puede añadir al calendario.
- En los anuncios importantes se puede pedir **confirmación de lectura**.
- Lo reciben los tutores con «recibir avisos». Con varios hijos en la misma sección, llega una vez.
- Las notificaciones automáticas (solicitud resuelta, documento por caducar, recordatorios) salen del mismo puerto que los avisos.
- **Nunca** llevan datos de salud, importes ni motivos de rechazo. «Hay novedades en un documento de Lucía» es suficiente: la pantalla bloqueada la ve cualquiera.
- El correo del grupo sale de su propia cuenta, conectada con Google o Microsoft. Qué hacer con otros proveedores está sin decidir. El de la cuenta (verificar, recuperar) sale de mikraal.

## App

- **Avisos:** tablón arriba, con lo fijado, y avisos por fecha, con su sección y quién lo envía. Filtro por hijo. Leído y sin leer, con palabra.
- **Detalle:** texto, adjuntos, «Añadir al calendario» y «Confirmar que lo he leído».
- **Permiso de notificaciones:** se pide cuando tiene sentido (tras enviar la primera inscripción o entrega), con una explicación, no al abrir la app. En iPhone solo funcionan con la app añadida a la pantalla de inicio: si no lo está, se explica cómo hacerlo y se ofrece el correo.
- **Preferencias:** por tipo y canal. Los recordatorios de algo pendiente se pueden silenciar; la resolución de una solicitud propia, no, aunque sí elegir si llega por correo o push.
- Tocar una notificación abre la gestión correcta. Si es de otro grupo, se avisa y se cambia.

## Web del kraal

- **Nuevo aviso:** sección, texto y vista previa, con «Enviar a 28 familias». Confirmación con el número real de destinatarios.
- **Tablón:** crear, programar, editar y retirar.
- **Seguimiento:** entregados y leídos en conjunto, y quién ha confirmado en los que lo piden.
- **Ajustes:** conectar la cuenta de correo del grupo.

## Técnica

- Puerto `Notificaciones` con canales push (Web Push), correo y tablón. **El correo es el canal que garantiza la entrega**; el push es un añadido. Otros módulos piden una notificación con un evento; no conocen los canales.
- Cola con reintentos. Los dispositivos que ya no existen se dan de baja solos.
- Agrupación: varias novedades en poco tiempo llegan como una.
- Sin envíos entre las 22:00 y las 8:00 en la hora del grupo, salvo los avisos que escribe un scouter. Es un supuesto: confirmarlo.
- Los permisos de la cuenta de correo se guardan cifrados y solo permiten enviar.

Eventos: `actividades.aviso-enviado.v1`, `actividades.anuncio-publicado.v1`, `actividades.lectura-confirmada.v1`.

## Criterios de aceptación

- Un aviso a tropa llega a los tutores de tropa con ese derecho, y a nadie más.
- Un scouter de manada no puede enviar a tropa.
- Reintentar un envío no lo duplica.
- Un test recorre todas las plantillas y falla si una incluye un campo de salud, un importe o un motivo.
- Con las notificaciones denegadas, todo se puede consultar en la app.
- Un anuncio deja de estar fijado al pasar su fecha, en la hora del grupo.
- Si la cuenta de correo del grupo se desconecta, se avisa a la coordinación y el push sigue funcionando.

## Fuera

Chat, SMS, boletín y encuestas.
