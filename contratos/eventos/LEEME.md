# Esquemas de eventos

Un esquema JSON (draft 2020-12) por tipo y versión, con el nombre del tipo: `acceso.cuenta-creada.v1.json`.
El esquema describe el campo `data` del sobre CloudEvents; el sobre lo pone la plataforma (`specversion`,
`id`, `source`, `type`, `time`, `tenantid`, `schemaversion`).

- Publicar un evento sin esquema, o que no lo cumple, falla.
- Un cambio incompatible es un tipo nuevo (`.v2`); el anterior se mantiene mientras haya consumidores.
- Los eventos nunca llevan datos de salud ni más datos personales de los imprescindibles: mejor identificadores.

En el paquete 00 no hay eventos de dominio todavía.
