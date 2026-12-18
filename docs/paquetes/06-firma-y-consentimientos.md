# 06 · Firma y consentimientos

**Objetivo:** la familia lee y firma desde el móvil, y el grupo puede demostrar qué se firmó, quién y cuándo.

**Depende de:** 05 · **Módulo:** `grupo` · **Sesiones:** 2–3

## Reglas

- Firma simple: persona identificada, con sesión activa, que pulsa una acción expresa. No se dibuja nada con el dedo.
- Por un menor firma un tutor con el derecho «firmar». Basta uno (D5).
- Con 18 años cumplidos puede firmar la propia persona **o** un familiar con el derecho «firmar», en su nombre. Las firmas anteriores siguen siendo válidas hasta que acabe la ronda: no se vuelven a pedir.
- La última respuesta es la que vale. Si la persona mayor de edad responde a un consentimiento, un familiar ya no puede cambiar esa respuesta.
- Los textos tienen tres redacciones: tutor de un menor («Autorizo que mi hijo…»), persona mayor de edad («Autorizo…») y familiar en nombre de una persona mayor de edad («En nombre de…»). Publicar un tipo exige las tres si se aplica a clan.
- Los consentimientos se firman de nuevo **cada ronda**. Los derechos de imagen son **sí o no**, sin opción marcada, y «No» es tan visible como «Sí».
- Decir que no también completa el documento: no queda pendiente ni se insiste.
- Un consentimiento se puede **cambiar en cualquier momento**, con la misma facilidad con que se dio. El cambio es una firma nueva; la anterior se conserva.
- Firmar no necesita aprobación del grupo.
- El texto firmado no cambia nunca. Editar un texto crea una versión nueva; quien ya firmó la anterior no tiene que volver a firmar, salvo que el grupo lo pida.
- Los textos legales los aporta un profesional (D6).

## Evidencia

Cada firma guarda, sin posibilidad de modificarla: documento, versión, idioma y **huella SHA-256 del texto exacto mostrado**; respuesta; cuenta y persona que firma; educando; en calidad de qué firma (tutor, titular o familiar en nombre de un mayor de edad) y, en este último caso, si había autorización confirmada; derecho que tenía en ese momento; fecha y hora del servidor; versión de la app y método.

Se genera un PDF con el texto y los datos de la firma para la familia y el grupo. La prueba es el registro, no el PDF.

`FirmarDocumento` es una interfaz pública del módulo: la usará Actividades (12) para las autorizaciones, sin duplicar nada.

## App

- **Leer:** texto completo con tipografía de lectura, el nombre del hijo y la ronda arriba. No se obliga a llegar al final para poder firmar, pero «Firmar» está después del texto.
- **Consentimiento de imagen:** qué se autoriza, para qué y durante cuánto, y dos opciones del mismo tamaño: «Sí, autorizo» y «No autorizo».
- **Firmar por varios hijos:** si el texto es el mismo, se eligen los hijos y se firma una vez, con una evidencia por hijo. La respuesta de imagen se puede dar distinta para cada uno.
- **Firmado:** quién y cuándo, «Descargar copia» y, en los consentimientos, «Cambiar mi respuesta».
- Sin el derecho de firmar, se ve el texto y quién puede hacerlo.

## Web del kraal

- **Documentos:** crear un tipo *leer y firmar* con texto por idioma; vista previa; publicar como versión nueva; historial de versiones.
- **Ficha:** estado, quién firmó, cuándo y qué versión.
- **Derechos de imagen:** el «No» se ve claro en la ficha y en la lista de la sección. Quien hace las fotos necesita saberlo.
- Nadie del kraal puede firmar por una familia.

## API y eventos

`GET /v1/familia/documentos/{id}/texto` · `POST /v1/familia/firmas` · `GET /v1/familia/firmas/{id}/copia` · `POST /v1/kraal/tipos-documento/{id}/versiones`

`grupo.documento-firmado.v1` (sin el contenido de la respuesta), `grupo.consentimiento-cambiado.v1`.

## Criterios de aceptación

- La huella guardada coincide con la del texto que sirve la API para esa versión e idioma.
- Si el grupo publica una versión nueva mientras la familia lee, firmar la antigua se rechaza y se muestra la nueva.
- Ni el rol de aplicación de la base de datos puede modificar o borrar una firma.
- Responder «No» deja el documento al día.
- Cambiar de «Sí» a «No» se refleja al momento en la web, y el historial conserva ambas.
- Un tutor sin el derecho no puede firmar llamando a la API.
- Si la persona cumple 18 mientras su madre lee, la firma se acepta y la evidencia recoge la calidad correcta, según la hora del servidor.
- Una madre no puede cambiar a «Sí» el «No» que dio su hijo de 18 años.
- Al abrir una ronda nueva, los consentimientos vuelven a estar pendientes y los anteriores siguen consultables.
- Un texto marcado «BORRADOR» impide arrancar en el entorno de producción.
- Si el texto no existe en el idioma de la persona, se muestra el idioma disponible y se registra ese.

## Fuera

Firma avanzada eIDAS, firma de dos tutores y autorizaciones de actividad (12).
