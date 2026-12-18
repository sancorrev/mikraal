# 03 · Familia, hijos y derechos

**Objetivo:** quien ya está en el grupo acepta su invitación y ve a sus hijos, con los derechos que le da la custodia, o su propia ficha si es mayor de edad.

**Depende de:** 02 · **Módulos:** `grupo`, `acceso` · **Sesiones:** 3 (backend · app · web)

## Modelo

| Entidad | Contenido |
|---|---|
| `Persona` | Nombre, apellidos, fecha de nacimiento, contacto. Pertenece a un grupo (S1) |
| `Seccion` | Nombre, edad mínima y máxima, activa, plazas |
| `Ronda` | Año de inicio, fechas, estado |
| `Pertenencia` | Educando × sección × ronda, con `desde` y `hasta` |
| `Tutor` | Tutor × educando, parentesco, orden de contacto de emergencia, `desde` y `hasta` |
| `Titularidad` | Cuenta × su propia ficha de educando, desde que cumple 18 años |
| `DerechosTutor` | Ver la ficha, actualizar documentación, firmar, pagar, recibir avisos, recoger |
| `Invitacion` | Persona, correo, estado: enviada, aceptada, caducada, anulada |

## Reglas

- Un educando pertenece a un solo grupo y puede tener varios tutores. Un scouter puede estar en varios grupos.
- Los derechos de cada tutor los fija la **coordinación** según el documento de custodia. Un tutor no puede cambiar los suyos ni los de otro.
- Si una familia tiene hijos en varios grupos, **elige grupo** al entrar. Nunca se mezclan datos de dos grupos en una pantalla.
- Cada tutor edita sin aprobación su propio teléfono, dirección de contacto e idioma. Los datos del educando pasan por solicitud de cambio (08).
- Edad en la sección = año de inicio de la ronda − año de nacimiento.
- La invitación es de un solo uso, caduca a los 14 días y solo la acepta una cuenta con ese mismo correo verificado. Si la familia usa otro, la secretaría corrige la dirección y reenvía.
- Una invitación pendiente aparece sola al entrar con ese correo ya verificado.
- Quitar un derecho tiene efecto inmediato en la app de ese tutor.
- Ningún tutor ve el contacto completo del otro, solo su nombre y sus derechos. Puede haber situaciones de protección detrás de una custodia.

## De 18 a 21 años

- Manda la **fecha de nacimiento real**, no la edad de la ronda: en clan conviven personas de 17 y de 18.
- Con 18 años la persona **puede** tener cuenta y ser **titular**: ve, documenta, firma y paga lo suyo. No es obligatorio.
- **La familia sigue actuando por ella.** Al cumplir 18 no se corta nada: los tutores conservan los derechos que tenían, también el de firmar, tenga o no cuenta la persona.
- Titular y familia pueden hacer las mismas gestiones. Lo que resuelve uno consta como hecho para todos, con su nombre.
- Al cumplir 18 (hora del grupo) se la invita a crear su cuenta y, al entrar, se le pide que **confirme** quién puede actuar por ella: «Ana puede ver tu ficha, firmar y pagar por ti». Si no tiene cuenta o no responde, todo sigue igual.
- Como titular, puede cambiar o retirar esos derechos cuando quiera, uno a uno. Al ser mayor de edad, decide ella, no la coordinación ni el documento de custodia.
- Se guarda si existe esa confirmación, cuándo se dio y qué incluye (D2).
- Una misma cuenta puede ser titular y scouter, en contextos separados.

## App

- **Aceptar invitación:** grupo, hijos a los que se vincula y «Unirme a Brezo 214». Si hay un dato incorrecto, «No son mis hijos» avisa a la secretaría y no vincula.
- **Titular:** la pestaña se llama «Mi ficha» y los textos hablan de «tú». Si además tiene hijos, aparece como «Yo» en el selector. Añade «Quién puede actuar por mí».
- **Elegir grupo**, solo si hay más de uno; se cambia desde Familia.
- **Pestaña Familia:** lista de hijos con su sección y el estado de su documentación; mis datos; idioma; seguridad; cerrar sesión.
- **Ficha de hijo:** cabecera con iniciales, sección y «En el grupo desde 2022–23»; datos; tutores y qué puede hacer cada uno; personas autorizadas a recogerle (los tutores con ese derecho). Lo que no se puede hacer se explica: «No puedes firmar autorizaciones de Mario. Lo gestiona la coordinación del grupo».

## Web del kraal

- **Censo:** educandos con sección, tutores y estado de la app (sin invitar, invitación enviada, activa). Búsqueda y filtro por sección.
- **Ficha de educando:** bloque Tutores, como en la imagen. La coordinación edita los derechos con interruptores, adjunta el documento de custodia y deja un motivo. Queda en el historial.
- **Familias:** tutores e invitaciones, con «Invitar», «Reenviar» y «Anular», uno a uno o en lote.
- **Peticiones de vínculo** (04): quien dice que ya está en el grupo. La secretaría compara con el censo e invita o descarta.
- **Mayores de edad:** si tienen cuenta y si han confirmado quién actúa por ellos, con «Enviar invitación».
- Alta manual de un educando y sus tutores. El importador de Excel queda fuera.

Cada persona ve lo suyo: la coordinación de sección, su sección; la secretaría y la coordinación de grupo, todo.

## API y eventos

`GET /v1/familia/hijos` · `GET /v1/familia/hijos/{id}` · `POST /v1/invitaciones/aceptar` · `GET /v1/kraal/educandos` · `POST /v1/kraal/invitaciones` · `PUT /v1/kraal/educandos/{id}/tutores/{tutorId}/derechos` · `GET /v1/familia/yo/ficha` · `PUT /v1/familia/yo/autorizaciones/{personaId}`

`grupo.tutor-vinculado.v1`, `grupo.mayoria-de-edad-alcanzada.v1`, `grupo.titular-vinculado.v1`, `grupo.derechos-tutor-cambiados.v1` (los consume `acceso` para actualizar OpenFGA) y `acceso.cuenta-vinculada.v1`.

Los permisos se actualizan mediante un evento. Al **retirar** un derecho no puede quedar una ventana abierta: la operación no termina hasta confirmar que se ha retirado.

## Criterios de aceptación

- Ana acepta la invitación y ve a Lucía y a Mario, y a nadie más.
- Un tutor sin «ver la ficha» ve el nombre y la sección, y el servidor rechaza la petición de la ficha.
- Al retirar «firmar» a Javier, su siguiente intento de firma se rechaza aunque tuviera la pantalla abierta.
- Una invitación usada, caducada o abierta con otro correo no vincula y explica qué hacer.
- Pedir el hijo de otra familia devuelve lo mismo que pedir uno que no existe.
- La persona que es familia en Brezo y scouter en Drago cambia de contexto sin que se mezcle nada.
- El día en que cumple 18, sus tutores siguen pudiendo hacer lo mismo que el día anterior, y la persona ya puede aceptar su invitación. Antes, no.
- Nacido en diciembre de 2008, en septiembre de 2026 tiene edad de ronda 18 pero 17 años reales: aún no puede ser titular.
- Si el titular retira «firmar» a su madre, el siguiente intento de ella se rechaza, y la coordinación no puede devolvérselo.
- Una persona de 19 años sin cuenta se gestiona por completo desde la app de su familia.
- Cambiar derechos deja quién, cuándo, antes, después y motivo.
- La coordinación de castores no puede abrir la ficha de un educando de tropa.

## Fuera

Importador, patrullas y gestión de cargos.
