# 04 · Buscar grupo e inscripción nueva

**Objetivo:** cualquiera descarga la app, encuentra su grupo y pide plaza, para su hijo o para sí si tiene de 18 a 21 años. Decide la coordinación de sección.

**Depende de:** 03 · **Módulo:** `grupo` · **Sesiones:** 3 (backend · app · web)

## Encontrar no es entrar

Esta es la regla que protege a los grupos. Hay tres niveles, y solo el grupo hace pasar al tercero:

| Nivel | Quién | Qué ve |
|---|---|---|
| 1 · Encontrar | Cualquier cuenta con el correo verificado | La ficha pública: nombre, municipio, secciones con sus edades y si el plazo está abierto |
| 2 · Pedir | Quien envía una solicitud | Lo anterior y el estado de **sus** solicitudes |
| 3 · Pertenecer | Quien ha sido admitido o invitado por el grupo | Lo que le permiten sus derechos (03) |

La ficha pública **no** enseña direcciones ni horarios de reunión, nombres de scouters, número de educandos, plazas libres ni actividades. Son datos que dirían dónde y cuándo hay menores.

**Visibilidad**, que elige la coordinación en Ajustes:

- `solo_enlace` (valor inicial): no sale en el buscador; se llega con su enlace o QR.
- `buscable`: sale en el buscador.

**Grupos verificados.** Un grupo solo puede ser buscable o recibir solicitudes cuando mikraal ha comprobado que existe. Sin esto, alguien podría crear un grupo falso para recoger datos de menores. Con los pilotos, la verificación es manual.

## Reglas

- La ficha de inscripción la rellena la familia directamente. **Su revisión es la admisión**: no hay una aprobación de datos aparte.
- La sección la calcula mikraal con la edad de la ronda. La familia la ve, no la elige. Si ninguna sección activa cubre esa edad, la solicitud queda en lista de espera.
- La lista de espera se ordena por fecha de solicitud. La prioridad y la admisión las decide la **coordinación de sección**, sin automatismos.
- A la familia no se le promete un puesto: ve «En lista de espera desde el 12 de septiembre», no un número, porque el orden puede no seguirse.
- La familia paga al confirmarse la plaza, no antes (13).
- Solo se pide lo necesario para decidir. **No se piden datos de salud ni documentos** hasta que hay plaza. Si la familia quiere contar algo importante, se le dice que hable con el grupo.
- La inscripción es por persona. Al inscribir a un hermano se reutilizan los datos de la familia.

## Estados

```
borrador → enviada → admitida
              ├→ en_espera → admitida
              ├→ rechazada   (también desde en_espera)
              └→ retirada    (la familia; también desde en_espera)
```

`admitida`, `rechazada` y `retirada` son finales. Una transición no prevista se rechaza en el servidor.

Al admitir, en una sola transacción: se crean el educando y su pertenencia, se crean o reutilizan los tutores, y se publica el evento. Si algo falla, no queda nada a medias.

## App

**Buscar mi grupo:** por nombre o municipio, o con el enlace o QR del grupo. Sin pedir la ubicación. Si no aparece: «Puede que tu grupo no use mikraal o prefiera no salir aquí. Pídele su enlace».

**Ficha del grupo**, con dos puertas:

- **«Quiero inscribirme»** → pasos de abajo. Si el plazo está cerrado, se dice y no se deja empezar.
- **«Ya estoy en este grupo»** → nombre del educando y fecha de nacimiento. Crea una petición de vínculo para la secretaría. La respuesta es siempre la misma, «Hemos avisado al grupo. Si tus datos coinciden, te enviará una invitación», exista o no ese educando.

También se entra desde Familia, «Inscribir a otro hijo».

**Inscripción**

1. **¿Para quién?** «Para mi hijo o hija», también si ya tiene de 18 a 21 años, o «Para mí».
2. **Datos:** nombre, apellidos, fecha de nacimiento. Al poner la fecha aparece «En la ronda 2026–27 le toca Tropa». Opcional: si tiene hermanos en el grupo.
3. **Tutores** (en «Para mí» es opcional y se llama «¿Quieres que alguien de tu familia pueda actuar por ti?»; solo es obligatorio un contacto de emergencia): quien rellena, ya completo con los datos de su cuenta, y otros tutores con nombre, parentesco y correo.
4. **Revisar y enviar:** resumen editable, información de protección de datos y «Enviar inscripción».
5. **Enviada:** qué pasa ahora y quién lo decide. Queda en Inicio con su estado.

El borrador se guarda en cada paso y se puede retomar. Barra de progreso y acción fija al pie, como en la pantalla de pago.

Estados que ve la familia: «Enviada», «En lista de espera», «Plaza confirmada», «No hay plaza esta ronda» (con el texto del grupo, si lo hay) y «Retirada».

## Web del kraal

- **Solicitudes > Inscripciones:** por sección, con plazas ocupadas y tope («24 de 24»), lo más antiguo primero. Avisos de posible duplicado (mismo nombre y fecha de nacimiento) y de hermano en el grupo.
- **Detalle:** datos, tutores y acciones «Admitir», «Poner en lista de espera» y «Rechazar».
- **Al admitir a un mayor de edad** que se inscribió solo, queda como titular, con los familiares que haya indicado. Si lo inscribió su familia, actúa ella y se invita a la persona a crear su cuenta.
- **Al admitir a un menor** se confirman los derechos de cada tutor. Por defecto, todos para quien solicita y ninguno para los demás, hasta que la coordinación los marque según la custodia. Los otros tutores reciben su invitación.
- Se puede admitir por encima del tope, con confirmación expresa: «Tropa pasará a 25 de 24».
- **Rechazar** permite un mensaje para la familia, y una nota interna separada que la familia nunca ve.
- **Ajustes del grupo:** visibilidad, vista previa de la ficha pública, abrir o cerrar el plazo, copiar el enlace, descargar el QR, renovar ambos y el tope de plazas por sección.

## Técnica

- La familia solicitante aún no pertenece al grupo. El servidor obtiene el grupo de su ficha pública o de su enlace, y la cuenta solo accede a **sus** solicitudes. Es la única excepción a «el grupo sale de la sesión»: aislarla en un solo lugar y probarla.
- El enlace no es adivinable, se puede renovar y tiene límite de intentos.
- El buscador lee una proyección con **solo** los campos públicos, no la tabla del grupo. Pide al menos 3 letras, ignora tildes, pagina y limita las consultas.
- Contra el abuso: correo verificado, máximo de 5 solicitudes abiertas y 3 peticiones de vínculo al día por cuenta, y «Bloquear a esta cuenta» para la coordinación. Los números son un supuesto.
- Un educando solo puede estar en un grupo. Como cada grupo tiene sus datos aislados, mikraal **no** lo comprueba entre grupos ni lo revela.

`GET /v1/familia/grupos?texto=` · `GET /v1/familia/grupos/{id}/publico` · `GET /v1/familia/enlaces/{codigo}` · `POST /v1/familia/peticiones-vinculo` · `POST /v1/familia/inscripciones` · `POST …/{id}/enviar` · `POST …/{id}/retirar` · `GET /v1/kraal/inscripciones` · `POST /v1/kraal/inscripciones/{id}/admitir | esperar | rechazar`

Eventos: `grupo.inscripcion-enviada.v1`, `grupo.inscripcion-en-espera.v1`, `grupo.inscripcion-admitida.v1`, `grupo.inscripcion-rechazada.v1`. Correo a la familia en cada cambio, sin detalles del menor.

## Criterios de aceptación

- Inscribir a un hijo con la cuenta ya creada lleva menos de 3 minutos.
- Nacido en 2014, ronda 2026–27: 12 años, tropa. Nacido en 2023: lista de espera, sin error.
- Pulsar «Enviar» dos veces, o repetir por falta de cobertura, crea una sola solicitud.
- Dos coordinaciones admiten la misma solicitud a la vez: se admite una vez y la segunda recibe un aviso claro.
- Con la sección llena, no se admite sin la confirmación expresa.
- Al admitir, la familia pasa a ver a su hija en Familia sin volver a entrar.
- La coordinación de manada no ve ni admite solicitudes de tropa.
- La nota interna no aparece en ninguna respuesta de la API de familias.
- Un grupo `solo_enlace`, o sin verificar, no aparece en el buscador ni se distingue de uno que no existe.
- Un test fija los campos exactos de la ficha pública y falla si se añade otro.
- Una cuenta que solo ha buscado o solicitado recibe un rechazo en cualquier otro recurso del grupo.
- «Ya estoy en este grupo» responde igual, y en un tiempo parecido, con un educando que existe y con uno inventado.
- Una persona de 19 años se inscribe sola y, admitida, ve su ficha. Con 17 no puede elegir «Para mí».
- Una madre puede inscribir a su hijo de 19 años y seguir gestionándolo.
- Si la persona y su madre envían cada una su solicitud, la web avisa del duplicado.
- Con el enlace renovado, el anterior deja de servir, y las solicitudes ya enviadas siguen su curso.

## Fuera

Página web pública del grupo, alta y verificación de grupos desde la app, mapa, pago, prioridad automática y constructor de formularios.
