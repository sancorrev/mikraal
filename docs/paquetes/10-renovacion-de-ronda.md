# 10 · Renovación de ronda

**Objetivo:** en septiembre, una familia que ya está en el grupo renueva a todos sus hijos en una sola pasada.

**Depende de:** 06, 07, 08, 09 · **Módulo:** `grupo` · **Sesiones:** 2–3

Es el flujo con más uso simultáneo del año, y el que decide si el grupo adopta mikraal.

## Reglas

- La renovación es el paso 6 del asistente «abrir nueva ronda». Aquí se construye solo ese paso, con una versión reducida de la apertura; el asistente completo llega con el panel del kraal.
- Datos precargados de la ronda anterior. Los **consentimientos no se precargan**: se firman de nuevo.
- La sección nueva se calcula sola. La coordinación puede marcar que un educando se quede uno o más años, y la familia ve el resultado, no el cálculo.
- A quien tiene de 18 a 21 años lo puede renovar él mismo o su familia. Si los dos empiezan, es la misma renovación. Cumplir 18 a medias no la interrumpe.
- Quien supera la edad de clan no entra en la renovación: lo resuelve la coordinación.
- No continuar es una opción a la vista y sin insistencias. Genera un aviso a la secretaría, que tramita la baja; no la ejecuta la familia.
- Renovar no depende de que se aprueben los cambios enviados: se completa al enviarlos y firmar.
- Las cuotas se crean después (13). Quien viene de la ronda anterior no pasa por plan de pagos.

## Estados (por educando y ronda)

```
pendiente → en_curso → completada
    └─────────┴→ no_continua     (reversible hasta que se tramita la baja)
```

## App

1. **Entrada:** pendiente destacado en Inicio, «Renovar la ronda 2027–28», con la fecha límite.
2. **Quién continúa:** cada hijo con su sección nueva («Mario sigue en Manada») y «Continúa» o «No continúa». Sin respuesta marcada.
3. **Datos:** la revisión por bloques de 08, uno por hijo. Lo común se confirma una vez.
4. **Salud:** abrir y confirmar o cambiar, por hijo.
5. **Documentos** que caducan o faltan. Se pueden dejar para después.
6. **Consentimientos:** firma conjunta cuando el texto es el mismo.
7. **Resumen:** qué queda hecho, qué revisa el grupo y qué falta. «Terminar renovación».

Se guarda por paso, para continuar otro día. Si el otro tutor ya hizo una parte, aparece hecha y con su nombre. Un tutor sin derecho de firmar llega hasta donde puede y sabe quién debe terminar.

## Web del kraal

- **Ajustes del grupo > Nueva ronda:** fechas, tope de plazas por sección, revisión de los pasos de sección (con «Se queda este año») y «Abrir renovación». Antes de abrir se enseña a cuántas familias afecta.
- **Seguimiento:** por sección, renovadas, a medias, sin empezar y que no continúan, con «Recordar».
- **No continúan:** lista para que la secretaría tramite la baja, que cierra la pertenencia con fecha, sin borrar el historial.

## API y eventos

`GET /v1/familia/renovacion` · `PUT …/educandos/{id}` · `POST …/educandos/{id}/completar` · `POST /v1/kraal/rondas` · `POST /v1/kraal/rondas/{id}/abrir-renovacion` · `GET …/{id}/seguimiento` · `POST /v1/kraal/educandos/{id}/baja`

`grupo.ronda-abierta.v1`, `grupo.renovacion-completada.v1`, `grupo.persona-dada-de-baja.v1`.

## Criterios de aceptación

- Renovar a dos hijos sin cambios lleva menos de 3 minutos desde el móvil.
- Nacido en 2017: manada en 2026–27 y, en 2028–29, 11 años, aún manada; en 2029–30, 12, tropa.
- Cerrar la app en el paso 4 y volver al día siguiente continúa en el 4.
- Si los dos tutores renuevan a la vez, no se duplica nada y ninguno pierde lo que ha escrito sin aviso.
- Con una sección nueva por encima de su tope, la coordinación lo ve **antes** de abrir la renovación.
- Abrir la renovación dos veces no duplica nada.
- La ronda anterior sigue consultable, con sus firmas.
- Prueba de carga: 200 grupos abren la misma tarde, con lecturas p95 < 500 ms y escrituras < 1 s.

## Fuera

Revisión de cargos, pertenencias de scouters, cuotas y paso de clan a scouter de apoyo.
