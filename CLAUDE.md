# mikraal

Plataforma para Grupos Scout. Foco actual: la **app de familias** (registro, inscripciones, documentación) y, en la web del kraal, la gestión de lo que envían las familias. El resto del producto no se construye todavía.

El trabajo está repartido en paquetes: @docs/paquetes/README.md. Trabaja en un solo paquete cada vez y no adelantes alcance de otro.

## Reglas que no se negocian

- **Un monorepo y un único backend.** Monolito modular en Java 21 + Spring Boot. Nada de microservicios, Kafka, Temporal, Kubernetes, GraphQL ni repositorios separados. El BFF existe, pero es una capa del backend (ver «Dos públicos, dos API»).
- **Datos de menores y de salud.** El mínimo dato, visible solo para quien lo necesita. Los datos de salud van cifrados por campo y todo acceso queda auditado. Nunca aparecen en logs, trazas, eventos, notificaciones, correos ni en la caché o el almacenamiento del navegador.
- **Aislamiento entre grupos.** El tenant es el grupo. Toda tabla con datos de grupo lleva `tenant_id` y RLS forzado. Un test de fuga que falla bloquea el merge.
- **Accesibilidad WCAG 2.2 AA** en web y apps.
- **Solo datos sintéticos** en el repositorio, en tests y en local.

## Estructura

```
backend/            Build de Gradle propio
  app/              Arranque y configuración
    bff/family/     API de la app de familias: /v1/family/**
    bff/kraal/      API de la web del kraal: /v1/kraal/**
  platform/         Tenant, outbox, cifrado, auditoría, errores. Sin lógica de dominio
  modules/access/      Cuentas, vínculo cuenta-persona, permisos (OpenFGA), auditoría
  modules/groups/      Personas, tutores, secciones, rondas, inscripción, documentos, firmas, salud
  modules/treasury/    Pagos, justificantes, recibos
  modules/activities/  Eventos, avisos, tablón, notificaciones
contracts/
  openapi/          Un YAML por módulo: es la fuente, se escribe antes que el código.
                    `make contracts` genera de ahí family.yaml y kraal.yaml, uno por cliente
  events/           Un esquema JSON por tipo y versión de evento
web/                Espacio de trabajo de pnpm, Next.js + TypeScript
  family/           App de familias: PWA. Solo llama a /v1/family
  kraal/            Web del kraal, con shadcn/ui. Solo llama a /v1/kraal
  common/           Lo que de verdad comparten: formatos, catálogos de texto, cliente HTTP, tokens
infra/local/        Docker Compose
bruno/              Colecciones para probar la API: family, kraal y journeys
docs/               Paquetes, diseño y decisiones
```

## Backend

- Cada módulo tiene su esquema de PostgreSQL 17 y su rol. Sin joins ni claves foráneas entre esquemas.
- Un módulo solo usa la interfaz pública de otro (comandos, consultas, eventos). Lo comprueban las pruebas de arquitectura en cada build.
- Entre módulos: eventos con outbox transaccional, sobre CloudEvents, versionados e idempotentes, entregados dentro del proceso. Llamada directa solo para consultas y para firmar autorizaciones.
- `SET LOCAL app.tenant_id` al abrir cada transacción. El valor sale de la sesión validada, nunca de un parámetro de la petición. Sin grupo fijado no hay filas.
- Dos roles por módulo: el dueño de las tablas (solo migraciones) y el de la aplicación, sin `BYPASSRLS`. Vistas con `security_invoker`. Nada de `SECURITY DEFINER`.
- Permisos en un único punto de decisión (OpenFGA tras la interfaz `Permissions`). Nunca `if` de roles repartidos por el código.
- Toda acción con efecto es un comando con actor: quién y en nombre de qué cargo o vínculo.
- Los procesos largos son máquinas de estado explícitas en tabla, con transiciones probadas.
- Identificadores UUIDv7, que el cliente puede generar. Los `POST` son idempotentes por ese id.
- Lo que tiene vigencia (pertenencias, tutores, cargos) lleva `valid_from`/`valid_to` y no se sobrescribe. Lo que viaja al móvil lleva `version` y `deleted_at`.
- Fechas en UTC y zona horaria del grupo (hay grupos en Canarias). Importes en céntimos.
- Errores HTTP en `application/problem+json` con un `code` estable. El texto lo pone el cliente en el idioma de la persona.

## Dos públicos, dos API

- La app solo llama a `/v1/family/**` y la web solo a `/v1/kraal/**`. Comunes a ambas: cuenta, sesión y archivos.
- Cada una tiene sus propios tipos de respuesta. No se reutiliza un tipo del kraal en la API de familias ocultando campos: así una nota interna no se puede escapar por descuido.
- `bff/*` solo compone, adapta y pagina. Sin reglas de negocio, sin tablas y sin acceso a la base de datos: llama a las interfaces públicas de los módulos.
- Los permisos se comprueban en el módulo, no solo en el BFF.
- Un cambio incompatible en `/v1/family` exige versión nueva, porque puede haber una versión anterior abierta o guardada en el móvil. La web del kraal se despliega a la vez que el backend.

## App de familias (PWA) y web del kraal

- La app de familias es una **PWA**, decidido el 20 de diciembre de 2026. No crees apps nativas. Son dos aplicaciones separadas, con despliegue y dominio propios: la del kraal nunca se carga en el móvil de una familia, ni al revés.
- Las reglas de negocio las decide el servidor. El cliente solo valida para ayudar a quien escribe.
- La app de familias abre sin conexión y lo dice, pero consultar, enviar, firmar y pagar requieren conexión. Los borradores se guardan en el dispositivo, salvo los campos de salud, y se borran al enviar y al cerrar sesión. El *service worker* guarda el armazón de la app, **nunca respuestas con datos personales**.
- Sesión en cookie `HttpOnly`, `Secure` y `SameSite`. Ningún token en `localStorage`, `IndexedDB` ni al alcance de JavaScript.
- Diseño: lee `docs/diseno/app/guia-app.md` (app, manda sobre todo lo demás; para lo que aún no está diseñado, `docs/diseno/guia-familias.md`) o `docs/diseno/guia-web-kraal.md` (web) antes de tocar una pantalla. Los colores, espacios y textos salen de los tokens y catálogos, nunca a mano. Para diseñar o programar una pantalla usa además la skill `frontend-design` (`.claude/skills/`): donde choque con la guía o con una pantalla aprobada, mandan estas.
- Todos los textos en catálogos: `es-ES`, `ca-ES`, `ca-ES-valencia`, `eu-ES`. Valenciano cae a catalán y cualquiera a castellano. Si falta traducción, deja solo el castellano: no la inventes.

## Nombres

- **Todo el código en inglés**: Java, SQL, API, eventos, permisos, configuración, Makefile, Bruno, pruebas y comentarios. Los términos de dominio salen de `docs/glosario.md` y se escriben igual en todas las capas (`EnrollmentApplication`, `member`, `guardian`, `round`).
- En español: `docs/` y los textos que leen las personas (correos y catálogos de idioma). Los paquetes de `docs/paquetes/` conservan los nombres en español con que se escribieron (rutas, eventos, campos): al programar se traducen con el glosario.
- La marca se escribe «mikraal», siempre en minúsculas. «kraal» no se traduce.

## Cómo trabajar

1. Lee el paquete entero y `docs/decisiones-abiertas.md`. Si algo lo contradice, pregunta antes de programar.
2. Empieza por el contrato OpenAPI y los criterios de aceptación convertidos en tests.
3. Orden: backend → app de familias → web del kraal.
4. Cada endpoint nuevo lleva sus peticiones de Bruno, según `docs/bruno.md`.
5. Las versiones de las dependencias: la última estable compatible, fijada en el catálogo de versiones.
6. Un paquete está terminado cuando se cumplen sus criterios y la «Definición de terminado» de `docs/paquetes/README.md`.
