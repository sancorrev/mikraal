# Esquemas de eventos

Un esquema JSON (draft 2020-12) por tipo y versión, con el nombre del tipo: `acceso.cuenta-creada.v1.json`.
El esquema describe el campo `data` del sobre CloudEvents; el sobre lo pone la plataforma (`specversion`,
`id`, `source`, `type`, `time`, `tenantid`, `schemaversion`).

- Publicar un evento sin esquema, o que no lo cumple, falla.
- Un cambio incompatible es un tipo nuevo (`.v2`); el anterior se mantiene mientras haya consumidores.
- Los eventos nunca llevan datos de salud ni más datos personales de los imprescindibles: mejor identificadores.

**Eventos de cuenta** (paquete 02): los que tratan de la cuenta, única en la plataforma, y no de un grupo. Su
esquema lleva `"x-ambito": "cuenta"` y el sobre lleva `cuentaid` en lugar de `tenantid`. Cualquier otro tipo
sin grupo va a `plataforma.eventos_error`.

| Tipo | Paquete | Ámbito |
|---|---|---|
| `acceso.cuenta-creada.v1` | 02 | cuenta |
| `grupo.tutor-vinculado.v1` | 03 | grupo |
| `grupo.titular-vinculado.v1` | 03 | grupo |
| `grupo.derechos-tutor-cambiados.v1` | 03 | grupo |
| `grupo.mayoria-de-edad-alcanzada.v1` | 03 | grupo |
| `acceso.cuenta-vinculada.v1` | 03 | grupo |
| `grupo.educando-dado-de-alta.v1` | 03 | grupo |
| `grupo.inscripcion-enviada.v1` | 04 | grupo |
| `grupo.inscripcion-en-espera.v1` | 04 | grupo |
| `grupo.inscripcion-admitida.v1` | 04 | grupo |
| `grupo.inscripcion-rechazada.v1` | 04 | grupo |
