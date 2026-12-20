# Paquetes de la app de familias y su gestión en el kraal

Cada paquete es un corte completo: datos, API, app de familias y las pantallas web con las que el kraal responde (admitir una inscripción, aprobar un documento). Manda la experiencia de la familia; la web cubre solo lo relacionado con familias.

Si hay que repartir el trabajo, el orden dentro de un paquete es: backend, app y web. Pero un paquete sin su parte web no se puede publicar: la familia se quedaría esperando una respuesta que nadie puede dar.

## Orden

| # | Paquete | Depende de | Backend | App | Web |
|---|---|---|---|---|---|
| **Base** | | | | | |
| 00 | [Monorepo y backend](00-monorepo-y-backend.md) | — | Terminado | — | — |
| 01 | [App base y sistema de diseño](01-app-base-y-diseno.md) | 00 | Terminado | Pendiente | Pendiente |
| **Prioridad: entrar, inscribirse y documentar** | | | | | |
| 02 | [Registro y acceso](02-registro-y-acceso.md) | 00, 01 | Terminado | Pendiente | Pendiente |
| 03 | [Familia, hijos y derechos](03-familia-hijos-y-derechos.md) | 02 | Terminado | Pendiente | Pendiente |
| 04 | [Inscripción nueva en el grupo](04-inscripcion-nueva.md) | 03 | Pendiente | Pendiente | Pendiente |
| 05 | [Entrega y revisión de documentos](05-entrega-de-documentos.md) | 03 | Pendiente | Pendiente | Pendiente |
| 06 | [Firma y consentimientos](06-firma-y-consentimientos.md) | 05 | Pendiente | Pendiente | Pendiente |
| 07 | [Ficha de salud](07-ficha-de-salud.md) | 05, 06 | Pendiente | Pendiente | Pendiente |
| 08 | [Cambios de datos y periodo de actualización](08-cambios-de-datos.md) | 05, 07 | Pendiente | Pendiente | Pendiente |
| 09 | [Inicio y pendientes](09-inicio-y-pendientes.md) | 04, 05, 06 | Pendiente | Pendiente | Pendiente |
| 10 | [Renovación de ronda](10-renovacion-de-ronda.md) | 06, 07, 08, 09 | Pendiente | Pendiente | Pendiente |
| **Después** | | | | | |
| 11 | [Avisos, tablón y notificaciones](11-avisos-y-notificaciones.md) | 03, 09 | Pendiente | Pendiente | Pendiente |
| 12 | [Calendario y actividades](12-calendario-y-actividades.md) | 06, 09, 11 | Pendiente | Pendiente | Pendiente |
| 13 | [Pagos por transferencia](13-pagos.md) | 04, 09, 11, 12 | Pendiente | Pendiente | Pendiente |
| 14 | [Derechos sobre los datos y baja](14-derechos-rgpd.md) | 02–13 | Pendiente | Pendiente | Pendiente |

Primera versión que se puede enseñar a una familia: **00 a 06**. Se registra, inscribe a su hija, la admiten, entrega un documento y firma los consentimientos.

## Fuera de estos paquetes

Panel completo del kraal, censo con importador, cargos y nombramientos, asistente «abrir nueva ronda», tesorería interna (extracto, gastos, impagos), lista de salida sin conexión, tareas del kraal, tarjeta y Bizum, chat, fotos, becas, gamificación, relación con la asociación e IA.

## Definición de terminado

- Todos los criterios de aceptación del paquete tienen un test automático, o una comprobación manual descrita cuando no es posible.
- Test de fuga entre grupos (datos en el grupo A, actuar como B, esperar cero resultados o rechazo) para cada endpoint y cada consumidor de eventos nuevo.
- Test de permisos para cada operación: quien puede, quien no y quien no ha iniciado sesión.
- Pantallas probadas (la web, en claro y oscuro), con letra al 200 %, con TalkBack y VoiceOver, y con los estados de carga, vacío, error y sin conexión.
- Ningún dato personal en logs ni trazas (hay un test que lo busca).
- Contrato OpenAPI y migraciones incluidos; pruebas de arquitectura en verde.
- Cada operación tiene peticiones de Bruno que pasan ([guía](../bruno.md)).
- Textos en catálogos.

## Cómo usarlo con Claude Code

**Todo el backend de una vez:** pega el prompt de [docs/prompts/backend.md](../prompts/backend.md). Deja la app y la web para después, y la tabla de arriba lleva la cuenta de cada parte.

**Las pantallas de entrada y solicitud de plaza de la app:** pega el prompt de [docs/prompts/app-entrada.md](../prompts/app-entrada.md).

**Paquete a paquete:** Desde la raíz del repositorio: `/paquete 00`. Claude lee el paquete, propone un plan y espera tu visto bueno. Abre una sesión nueva para cada paquete; los marcados con varias sesiones, pártelos como indican.

Antes del paquete que bloquean, hay que cerrar las decisiones señaladas como **bloquea** en [decisiones-abiertas.md](../decisiones-abiertas.md).
