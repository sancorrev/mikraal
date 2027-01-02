# Paquetes de la app de familias y su gestión en el kraal

Cada paquete es un corte completo: datos, API, app de familias y las pantallas web con las que el kraal responde (admitir una inscripción, aprobar un documento). Manda la experiencia de la familia; la web cubre solo lo relacionado con familias.

Si hay que repartir el trabajo, el orden dentro de un paquete es: backend, app y web. Pero un paquete sin su parte web no se puede publicar: la familia se quedaría esperando una respuesta que nadie puede dar.

## Orden

| # | Paquete | Depende de | Backend | App | Web |
|---|---|---|---|---|---|
| **Base** | | | | | |
| 00 | [Monorepo y backend](00-monorepo-y-backend.md) | — | Terminado | — | — |
| 01 | [App base y sistema de diseño](01-app-base-y-diseno.md) | 00 | Terminado | En curso ¹ | En curso ⁴ |
| **Prioridad: entrar, inscribirse y documentar** | | | | | |
| 02 | [Registro y acceso](02-registro-y-acceso.md) | 00, 01 | Terminado | En curso ² | En curso ⁶ |
| 03 | [Familia, hijos y derechos](03-familia-hijos-y-derechos.md) | 02 | Terminado | En curso ⁵ | En curso ⁶ |
| 04 | [Inscripción nueva en el grupo](04-inscripcion-nueva.md) | 03 | Terminado | En curso ³ | En curso ⁶ |
| 05 | [Entrega y revisión de documentos](05-entrega-de-documentos.md) | 03 | Terminado | En curso ⁵ | En curso ⁶ |
| 06 | [Firma y consentimientos](06-firma-y-consentimientos.md) | 05 | Terminado | En curso ⁵ | En curso ⁶ |
| 07 | [Ficha de salud](07-ficha-de-salud.md) | 05, 06 | Terminado | En curso ⁵ | En curso ⁶ |
| 08 | [Cambios de datos y periodo de actualización](08-cambios-de-datos.md) | 05, 07 | Terminado | En curso ⁵ | En curso ⁶ |
| 09 | [Inicio y pendientes](09-inicio-y-pendientes.md) | 04, 05, 06 | Terminado | En curso ⁵ | En curso ⁶ |
| 10 | [Renovación de ronda](10-renovacion-de-ronda.md) | 06, 07, 08, 09 | Terminado | En curso ⁷ | En curso ⁷ |
| **Después** | | | | | |
| 11 | [Avisos, tablón y notificaciones](11-avisos-y-notificaciones.md) | 03, 09 | Terminado | En curso ⁷ | En curso ⁷ |
| 12 | [Calendario y actividades](12-calendario-y-actividades.md) | 06, 09, 11 | Terminado | En curso ⁸ | En curso ⁸ |
| 13 | [Pagos por transferencia](13-pagos.md) | 04, 09, 11, 12 | Terminado | En curso ⁹ | En curso ⁹ |
| 14 | [Derechos sobre los datos y baja](14-derechos-rgpd.md) | 02–13 | Terminado | En curso ¹⁰ | En curso ¹⁰ |
| 15 | [Entero o a plazos, pedidos y lotería](15-plazos-pedidos-y-loteria.md), sin la lotería por ahora | 09, 11, 12, 13 | En curso ¹¹ | En curso ¹¹ | En curso ¹¹ |
| 16 | [Pagar en la app y banco conectado](16-cobro-en-la-app-y-banco.md), aplazado | 13, 15 | — | — | — |
| 17 | [Control de pagos, ingresos y gastos](17-control-de-pagos.md) | 13, 15 | Terminado | — | En curso ¹² |

Lo que falta en la app (29 dic 2026), con el detalle en [progreso-app.md](../progreso-app.md):

- ¹ **01:** aviso de versión nueva, decir que no hay conexión en la bienvenida, pantalla de arranque del iPhone, y los componentes de dentro que aún no hacen falta (importe). Probar en móviles reales.
- ² **02:** entrar con el proveedor y la sesión en cookie ya funcionan en local. Las páginas del proveedor llevan el diseño de mikraal.
  Hechas también 20 a 23: tus datos, sesiones, invitaciones y elegir grupo. Faltan elegir el proveedor de producción (D4), condiciones
  y cambiar la contraseña desde la app (necesita backend, S251).
- ³ **04:** ya funciona con la API real, desde buscar grupo hasta enviar la solicitud. «Para mí», «Ya estoy dentro», escanear el QR, y seguir o retirar una solicitud enviada.
- ⁵ **03 y 05 a 09:** hechas las pantallas 15 a 31, con la ficha propia de un titular, la de salud, los cambios de datos y la revisión en un
  periodo. Falta probar en móviles reales.
- ⁷ **10 y 11:** hechas la renovación (32), los avisos y el tablón (33) y las notificaciones (34). En la web
  del kraal, preparar la ronda, abrir y seguir la renovación, el tablón, los avisos de sección y el correo del grupo. Aprobado su aspecto.
  Falta probar en móviles reales, con lectores de pantalla y en Safari, una notificación de verdad, con las claves de producción, y
  conectar una cuenta de correo de verdad.
- ⁸ **12:** hechas en la app el calendario, la actividad, inscribir, firmar, cancelar y el enlace (35 a 38). En la web
  del kraal, la lista, cada actividad con quién va, crear, editar, publicar, recordar, ofrecer plaza, inscribir en el momento y cancelar.
  Falta probar en móviles reales, con lectores de pantalla y en Safari.
- ⁹ **13:** hechas en la app la lista, cada pago con cómo pagarlo, enviar el justificante y los recibos (39 a 42). En la web del kraal,
  los justificantes, pedir un pago, las cuotas, los planes de quien entra, las devoluciones, la cuenta y el descuento, y «Cuotas y pagos»
  en el inicio. Falta probar en móviles reales, con lectores de pantalla y en Safari, y decir a la familia que un pago se ha devuelto (S440).

- ¹⁰ **14:** hechas en la app «Tus datos y privacidad» (43 a 48): la copia, los plazos, pedir la baja o el borrado y eliminar la cuenta. En la web
  del kraal, responder esas peticiones y dar de baja. Falta probar en móviles reales, con lectores de pantalla y en Safari, y los textos
  legales de verdad (D6).

- ¹¹ **15:** hechos en el servidor, la app (39, 40 y 49 a 51) y la web del kraal pagar entero o a plazos y los pedidos (polar, uniformidad).
  Falta probar en móviles reales, con lectores de pantalla y en Safari. La lotería está pospuesta.
- ¹² **17:** hechas quién ha pagado, marcar a mano, el archivo para Excel e ingresos y gastos, con su aspecto aprobado. Falta
  probar lo mismo que en el 15.

Lo que falta en la web del kraal, con el detalle en [progreso-web-kraal.md](../progreso-web-kraal.md):

- ⁴ **01:** la base está hecha y el servidor dice qué destinos ve cada persona (S200). Falta probar en WebKit, con lectores
  de pantalla y en móviles reales.
- ⁶ **02 a 09:** el inicio enseña cómo va el grupo y lo que espera respuesta (09). Se entra con el proveedor y segundo paso, y se responde a inscripciones, lista de espera, documentos, cambios de
  salud y de datos, y peticiones de vínculo. Se consulta el censo y la ficha, con lo que firmó cada familia, y se pide a las
  familias que revisen sus datos. También se crean los documentos y los textos para firmar, se piden, se invita a las familias y se
  cambian los ajustes del grupo. Aprobado el aspecto de las partes 2 y 3 (documentos, familias y ajustes).
  Faltan alta, derechos y documento de custodia (03), bloquear y desbloquear una cuenta (04), el formulario de salud del grupo (07) y
  activar el segundo paso por primera vez (02).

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
