# 09 · Inicio y pendientes

**Objetivo:** al abrir la app, la familia sabe en cinco segundos si tiene algo que hacer. La web del kraal responde lo mismo para quien revisa.

**Depende de:** 04, 05, 06 · **Dónde:** `bff/family` y `bff/kraal` · **Sesiones:** 2

Referencia: [familias-inicio.png](../diseno/pantallas/familias-inicio.png).

## Pantalla de familias

1. Cabecera: símbolo, nombre del grupo. Los avisos (11) van en la barra inferior, con el número sin leer, y no en una campana (decidido el 29 dic 2026).
2. `h1` «Hola, Ana».
3. Selector de hijo. **La imagen mezcla a los dos hijos con una seleccionada**, así que hay que fijar el comportamiento: se añade «Todos», que es el valor inicial, y elegir a un hijo filtra la pantalla. Con un solo hijo, o si solo se gestiona a sí misma, no hay selector.
4. **Pendiente**, con el número total. El primero lleva botón; los demás son filas. A partir de cuatro, «Ver los 6 pendientes».
5. **En manos del grupo:** lo enviado y sin resolver («Tarjeta sanitaria de Lucía · en revisión desde el jue 5 nov»). No está en la imagen; evita la duda de «¿les habrá llegado?».
6. **Próximo** y **Avisos**, que aparecen con 12 y 11. Hasta entonces, no se enseña el hueco.

Sin pendientes: «Estás al día. Te avisaremos cuando el grupo necesite algo».

## De dónde salen los pendientes

No se crean ni se tachan a mano: se **calculan** del estado real. Cada módulo expone los suyos con la misma interfaz, `ProveedorDePendientes`, y `bff/family` los une.

| Pendiente | Módulo | Solo si el tutor puede |
|---|---|---|
| Documento que falta, caducado o rechazado | `grupo` | Documentar |
| Documento o consentimiento sin firmar | `grupo` | Firmar |
| Datos por confirmar en un periodo | `grupo` | Documentar |
| Borrador de inscripción a medias | `grupo` | Es quien lo empezó |
| Renovación (10) | `grupo` | Firmar |
| Autorización de actividad (12) | `actividades` | Firmar |
| Pago (13) | `tesoreria` | Pagar |

**Orden:** vencidos, luego fecha límite más próxima, luego obligatorios y, por último, antigüedad. Los de varios hijos con el mismo texto se agrupan («Firmar derechos de imagen · Lucía y Mario»).

Cada pendiente lleva tipo, hijos, fecha límite y destino. El texto lo compone la app, para que salga en su idioma.

## Web del kraal

**Resumen** con lo que espera una decisión de **esta persona**: inscripciones, documentos, salud y datos, cada uno con su número, la antigüedad del más viejo y el enlace a la bandeja ya filtrada. No es el tablero de tareas de las pantallas, que queda para la Fase 2.

## Técnica

- `GET /v1/familia/inicio` y `GET /v1/kraal/resumen`.
- Si un módulo falla, el resto se muestra y se indica qué falta: nunca «Estás al día» cuando en realidad no se sabe.
- Se actualiza al volver a la app, al deslizar y tras cada gestión.
- Sin conexión, la app abre y lo dice; lo ya cargado sigue a la vista con su hora mientras no se cierre. No se guarda ninguna copia de los pendientes en el dispositivo (S5).

## Criterios de aceptación

- Firmar un documento lo quita de la lista al volver, sin recargar a mano.
- Si lo firma Javier, desaparece también en la app de Ana.
- Un tutor sin derecho de pagar no ve pagos pendientes.
- «En revisión» nunca cuenta como pendiente de la familia.
- Con un proveedor caído, la pantalla carga el resto y no dice «Estás al día».
- p95 por debajo de 500 ms con 3 hijos y 20 pendientes.
- Cada fila abre la gestión correcta, con el hijo ya elegido.

## Fuera

Tareas manuales, tablero, cronología y comentarios.
