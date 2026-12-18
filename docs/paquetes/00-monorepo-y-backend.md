# 00 · Monorepo y backend

**Objetivo:** un repositorio que arranca con un comando, con el aislamiento entre grupos y los permisos resueltos antes de que haya funcionalidad.

**Depende de:** nada · **Sesiones:** 3 (repositorio y módulos · tenant, outbox y cifrado · permisos, semillas y CI)

## Alcance

1. **Estructura** de carpetas de `CLAUDE.md`, con `Makefile`: `make arriba`, `make abajo`, `make test`, `make semilla`, `make contratos`, `make bruno`.
2. **Backend** Java 21 + Spring Boot con los cuatro módulos, `plataforma` y `app`. Pruebas de arquitectura (Spring Modulith o ArchUnit) que fallan si un módulo usa algo interno de otro, o si `bff/*` toca una tabla o contiene un tipo del otro público.
3. **PostgreSQL 17**: un esquema y dos roles por módulo, migraciones por módulo (Flyway).
4. **Tenant**: contexto por transacción con `SET LOCAL app.tenant_id`, RLS activado y forzado con `USING` y `WITH CHECK`. Una transacción de negocio sin grupo se rechaza antes de llegar a la base de datos.
5. **Tablas sin grupo**: lista explícita y revisada (`grupo`, catálogos, cuentas). El vínculo cuenta-persona se protege con una política por `app.cuenta_id`, porque hay que leerlo antes de saber el grupo.
6. **Outbox** por módulo, escrito en la misma transacción que el cambio. Entrega dentro del proceso, con reintentos y registro de eventos ya procesados. Sobre CloudEvents con `tenant_id` y `schema_version`. Un evento sin grupo va a una tabla de errores y genera alerta. El proceso de entrega recorre los grupos de uno en uno.
7. **Cifrado de campo** por sobre: clave maestra tras una interfaz `AlmacenDeClaves` (KMS en producción, clave local en desarrollo) y una clave de datos por grupo y ronda. Destruir la clave deja ilegibles los datos.
8. **Auditoría** de solo inserción: quién, en nombre de qué cargo o vínculo, qué dato, cuándo y con qué motivo.
9. **Permisos**: OpenFGA tras la interfaz `Permisos`, con el modelo en `modulos/acceso` y pruebas del modelo.
10. **Ficheros**: interfaz sobre almacenamiento compatible con S3, prefijo por grupo y URLs firmadas que caducan en minutos.
11. **Correo**: interfaz `CanalCorreo`; en local, un buzón de pruebas.
12. **CI** en GitHub Actions con filtro por carpeta (tocar `web/` no compila iOS).

13. **Bruno**: las tres colecciones con su entorno local, el inicio de sesión, `make bruno` y `make bruno-cobertura`, según [docs/bruno.md](../bruno.md).

## Modelo de permisos inicial

| Tipo | Relaciones |
|---|---|
| `grupo` | `coordinacion`, `secretaria`, `tesoreria` |
| `seccion` | `grupo`, `coordinacion`, `scouter` |
| `educando` | `grupo`, `seccion`, `titular` (la propia persona, si es mayor de edad), `tutor`, `puede_ver`, `puede_documentar`, `puede_firmar`, `puede_pagar`, `recibe_avisos`, `puede_recoger` |
| `solicitud` | `educando` o `solicitante`, `seccion` |

Derivadas: `titular` puede todo sobre sí mismo. `ver_salud` = titular, tutor con `puede_ver`, coordinación de su sección o coordinación de grupo. La secretaría **no** la tiene.

Los cargos se cargan por semilla: su pantalla de gestión queda fuera de esta fase.

## Semilla

Dos grupos, para poder probar fugas: «Brezo 214» (Madrid) y «Drago 77» (Canarias). En Brezo, seis secciones, ronda 2026–27 abierta, cargos, y la familia de las pantallas: Ana Campos y Javier Herrero, tutores de Lucía (nacida en 2014) y Mario (2017). Incluye a Sofía Navarro, de 18 años, en clan y titular de su ficha; a un educando de clan que aún tiene 17; y una persona que es a la vez familia en Brezo y scouter en Drago. Todo inventado, con correos `@example.com`.

## Criterios de aceptación

- `make arriba && make semilla` deja todo en marcha en una máquina limpia con Docker.
- Una conexión del rol de aplicación sin grupo devuelve cero filas en todas las tablas con datos de grupo.
- Con el pool reducido a una conexión, dos peticiones seguidas de grupos distintos no se mezclan.
- Al quitar a propósito una política RLS, el test de fuga falla.
- Un revisor de migraciones rechaza una tabla nueva sin `tenant_id` no nulo, RLS forzado y políticas, salvo que esté en la lista.
- Un módulo que importa una clase interna de otro no compila en CI.
- Si la transacción se deshace, no sale el evento. Si el consumidor recibe dos veces el mismo evento, actúa una vez.
- Tras destruir la clave de una ronda, sus campos cifrados no se pueden leer y el resto sí.
- `make contratos` genera `familia.yaml` y `kraal.yaml`; en el primero no hay ninguna ruta ni tipo del kraal.
- `GET /salud` responde, y un fallo devuelve `application/problem+json` sin trazas internas.

## Fuera

Infraestructura en AWS, despliegue, SNS/SQS y caducidad automática de rondas (la clave por ronda ya la deja preparada).
