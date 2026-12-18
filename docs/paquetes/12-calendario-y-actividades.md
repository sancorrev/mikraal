# 12 · Calendario y actividades

**Objetivo:** sustituir el correo y el formulario de cada salida: la familia ve la actividad, marca a sus hijos y acepta.

**Depende de:** 06, 09, 11 · **Módulo:** `actividades` · **Sesiones:** 3–4

Referencia de la web: [kraal-actividad.png](../diseno/pantallas/kraal-actividad.png).

## Reglas

- Tipos para familias: reunión, salida, campamento y actividad general. Los consejos **nunca** se muestran a las familias.
- **Aceptar firma la autorización** (06) y, si la actividad tiene precio, genera el pago (13). Solo puede hacerlo un tutor con el derecho de firmar o, con 18 años cumplidos, también la propia persona.
- Fecha límite y plazas máximas, opcionales. Las plazas se pueden cambiar después.
- Lista de espera: en cada actividad se elige si se entra por orden de llegada o si elige la coordinación.
- La familia puede cancelar. La devolución se registra a mano, fuera de mikraal.
- Un scouter puede inscribir en el momento a un educando de su sección: la familia recibe la autorización, y no cuenta como asistencia hasta que firma.
- Aceptar reserva la plaza (D7).

## Estados

```
aceptada → cancelada
en_espera → plaza_ofrecida → aceptada | caducada
         └→ cancelada
pendiente_de_autorizacion → aceptada | rechazada   (inscripción en el momento)
```

La autorización y el pago son estados propios. «Completa» se calcula: aceptada, firmada y, si tiene precio, pago verificado.

## App

- **Calendario:** por meses y en lista, con las secciones de mis hijos y lo de todo el grupo. Se distingue por palabra, no solo por color.
- **Actividad:** fechas, lugar, precio, qué llevar, fecha límite, plazas y quién la organiza.
- **Inscribir:** hijos convocados (los que no, con el motivo) → leer y firmar la autorización → pagar, si toca → «Lucía está inscrita».
- **Sin plazas:** «Apuntarme a la lista de espera», sin firmar nada todavía.
- **Plaza ofrecida:** con su plazo para aceptar.
- **Cancelar:** explica qué pasa con el dinero y pide confirmación.
- **Calendario sincronizado** con Google, Apple y Outlook mediante un enlace ICS propio, que se puede anular. Lleva título, hora y lugar, nunca nombres de los hijos.

## Web del kraal

- Crear y editar una actividad, con plantilla de autorización y vista previa de lo que verá la familia.
- **Inscritos:** autorización y pago por educando, incompletas primero, y «Recordar a 3 familias».
- **Lista de espera:** «Ofrecer plaza». Cambiar las plazas.
- Inscribir en el momento.
- La columna «Ficha de salud» de la imagen («Revisar alergias») solo la ve quien tiene acceso a la salud. A los demás no se les enseña la columna.
- Cambiar fecha, lugar o precio con inscritos avisa a las familias. Si cambia lo autorizado, se pide firmar de nuevo.

## Entre módulos

`actividades` llama a la interfaz pública `FirmarDocumento` de `grupo` (síncrona) y publica `actividades.inscripcion-aceptada.v1` e `actividades.inscripcion-cancelada.v1`, que consume `tesoreria`. Si la firma falla, no hay inscripción.

## Criterios de aceptación

- Inscribir a dos hijos en una salida gratuita lleva menos de un minuto.
- Dos familias aceptan a la vez la última plaza: entra una y a la otra se le ofrece la lista de espera.
- Pasada la fecha límite en la hora del grupo, el servidor rechaza la inscripción aunque la pantalla siguiera abierta.
- Un tutor sin derecho de firmar ve la actividad y quién puede inscribir.
- Una plaza ofrecida y no aceptada a tiempo pasa a la siguiente persona.
- Cancelar libera la plaza y anula el pago no realizado.
- Un consejo no aparece en la API de familias ni en el ICS.
- Anular el enlace ICS lo deja sin servicio de inmediato.

## Fuera

Checklist sin conexión, participantes del kraal y temporales, acceso médico por actividad, acta y votaciones.
