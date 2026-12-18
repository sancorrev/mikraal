# 05 · Entrega y revisión de documentos

**Objetivo:** la familia sabe qué documentos faltan y los entrega con una foto; el grupo los revisa en una bandeja.

**Depende de:** 03 · **Módulo:** `grupo` · **Sesiones:** 3 (backend y ficheros · app · web)

## Reglas

- Hay **tres clases** de documento: *formulario* de mikraal, *leer y firmar* (06) y *aportar*. Este paquete construye el catálogo, el motor de solicitudes y la clase *aportar*.
- La documentación **nunca se edita directamente**: la familia envía una solicitud de cambio y alguien con permiso la aprueba, la ajusta o la rechaza. También la primera entrega.
- Mientras se revisa una entrega nueva, **sigue valiendo la versión aprobada**.
- Aprueba, por defecto, la coordinación de sección lo médico y la secretaría lo administrativo. En los tipos que crea el grupo, el cargo que elija.
- Un documento obligatorio que falta genera un aviso, pero **no bloquea nada**.
- Cada tipo define: nombre, explicación para la familia, clase, a quién aplica, quién aprueba, si requiere firma, vigencia y si es obligatorio.
- Entregar exige el derecho «actualizar documentación». El titular mayor de edad lo tiene sobre lo suyo.

## Estados

**Documento** (educando × tipo × ronda), calculado y no editable a mano:

| Estado | En la app | Tipo visual |
|---|---|---|
| `falta` | «Falta» | Pide acción |
| `en_revision` | «En revisión» | Neutro |
| `al_dia` | «Al día» | Hecho |
| `por_caducar` | «Caduca el 30 nov» | Neutro |
| `caducado` | «Caducado» | Pide acción |

Si hay una solicitud abierta se muestra además, sin ocultar el estado de la versión vigente: «Caducado · la nueva está en revisión».

**Solicitud de cambio:** `enviada → aprobada | ajustada | rechazada | retirada`. «Ajustada» es aprobada con correcciones del grupo: se guarda lo que envió la familia y lo que quedó, y la familia ve la diferencia. Como máximo hay una solicitud abierta por documento; enviar otra sustituye a la anterior, que pasa a `retirada`.

## App

- **Documentos de un hijo** (desde su ficha): «3 de 4 al día» y la lista. Primero lo que pide acción.
- **Detalle:** para qué se pide, quién lo ve, vigencia, versión actual e historial.
- **Entregar:** cámara, galería o archivo; varias páginas; vista previa; fecha de caducidad si el tipo la pide. «Enviar documento». Después: «Lo revisará la secretaría. Te avisaremos».
- **Rechazado:** el motivo del grupo, tal cual, y «Enviar otra vez».
- Progreso de subida, cancelar y reintentar sin perder la foto.

## Web del kraal

- **Solicitudes > Documentos:** bandeja con comparador (versión actual y nueva), visor integrado y «Aprobar cambio», «Ajustar y aprobar», «Rechazar» con motivo.
- **Ficha de educando:** bloque «Documentación de la ronda», como en la imagen.
- **Censo:** filtro «Documentación pendiente» y, con varios seleccionados, «Pedir documento».
- **Documentos:** crear y editar tipos. Cambiar un tipo no altera lo ya entregado. Un tipo en uso se archiva, no se borra.

Tipos iniciales: tarjeta sanitaria (médico, con caducidad) y documento de identidad (administrativo, opcional). Los formularios y los consentimientos llegan en 06 y 07.

## Ficheros

- Sube el móvil directamente con una URL firmada. El servidor comprueba después el tipo **real** y el tamaño, y hasta entonces el archivo no es visible.
- Se elimina la información incrustada en las fotos, como la ubicación. HEIC se convierte a JPG para verlo en la web.
- Los documentos médicos y de identidad se cifran con la clave del grupo y la ronda.
- Ver un documento médico queda auditado. Las URLs de lectura caducan en minutos, se piden una a una y no se registran.
- Las subidas que no llegan a enviarse se borran a las 24 horas.
- El nombre original se limpia y no se usa en la ruta.

## API y eventos

`GET /v1/familia/hijos/{id}/documentos` · `POST /v1/familia/archivos` · `POST /v1/familia/solicitudes-cambio` · `POST …/{id}/retirar` · `GET /v1/kraal/solicitudes-cambio` · `POST …/{id}/aprobar | ajustar | rechazar` · `GET, POST, PATCH /v1/kraal/tipos-documento` · `POST /v1/kraal/peticiones-documento`

`grupo.solicitud-cambio-enviada.v1`, `grupo.solicitud-cambio-resuelta.v1`, `grupo.documento-pedido.v1`.

## Criterios de aceptación

- Entregar la tarjeta sanitaria con una foto lleva menos de un minuto.
- Con una entrega en revisión, el grupo sigue viendo la versión aprobada como vigente.
- Dos personas resuelven la misma solicitud a la vez: solo cuenta la primera.
- La secretaría no puede abrir una tarjeta sanitaria ni aprobarla, ni con el enlace directo.
- Un ejecutable renombrado a `.pdf` se rechaza.
- Una URL firmada caducada no abre el archivo.
- La foto guardada no contiene ubicación.
- Si se corta la conexión a mitad, se puede reintentar y no quedan dos solicitudes.
- El día en que caduca, en la zona horaria del grupo, el documento pasa a «Caducado» sin que nadie lo toque.

## Fuera

Constructor de formularios, gestor documental del grupo, certificados de los scouters y lectura automática de documentos.
