# Glosario de nombres en inglés

Decisión del 19 dic 2026: **todo el código está en inglés** (Java, SQL, API, eventos, permisos, configuración,
Makefile, Bruno, pruebas y comentarios). Siguen en español `docs/` y los textos que leen las personas (correos y
catálogos `es-ES`, `ca-ES`, `ca-ES-valencia`, `eu-ES`). Los datos de la semilla (nombres de personas inventadas)
son datos, no código.

Este glosario manda: un término de dominio se escribe siempre igual en todas las capas. Si falta uno, se añade
aquí antes de usarlo.

## No se traducen

| Término | Por qué |
|---|---|
| mikraal | Marca, siempre en minúsculas |
| kraal | Nombre propio del equipo de responsables scout; la API sigue siendo `/v1/kraal/**` |
| scouter | Se usa igual en inglés |
| `Mikraal-App` | Cabecera de la app (marca) |

## Módulos, esquemas y paquetes

| Antes | Ahora | Notas |
|---|---|---|
| `plataforma` | `platform` | Paquete `app.mikraal.platform` |
| `modulos/` | `modules/` | |
| `acceso` | `access` | Esquema `access`, roles `access_owner` / `access_app` |
| `grupo` (módulo) | `groups` | Esquema `groups` (`group` es palabra reservada de SQL) |
| `tesoreria` | `treasury` | |
| `actividades` | `activities` | |
| `interno` | `internal` | Paquete con lo que no es interfaz pública |
| `*_dueno` / `*_app` | `*_owner` / `*_app` | Roles de PostgreSQL |
| `bff/familia`, `bff/kraal`, `comun` | `bff/family`, `bff/kraal`, `common` | |

## Dominio

| Español | Inglés | Notas |
|---|---|---|
| grupo (scout) | group | Tabla `groups.scout_group` |
| tenant / grupo activo | tenant / active group | `app.tenant_id` no cambia |
| sección | section | `ardillas, castores, manada, tropa, esculta, clan` son valores del grupo y se quedan como datos |
| ronda | round | Curso scout (p. ej. 2026–27) |
| persona | person | |
| educando | member | Niño, niña o joven del grupo |
| tutor / tutora | guardian | |
| tutela | guardianship | |
| derechos del tutor | guardian rights | |
| titular (18–21 años con cuenta) | holder | Relación FGA `holder` |
| titularidad | holdership | |
| pertenencia | membership | |
| cargo | role | coordinación de grupo → `group_coordinator`, de sección → `section_coordinator`, secretaría → `secretary`, tesorería → `treasurer` |
| coordinación | coordinator | |
| secretaría | secretary | |
| familia | family | API `/v1/family/**` |
| hijo / hija | child | `/v1/family/children` |
| estado de los documentos de un hijo | document count | `ChildDocumentCount`: `upToDate`, `total` y `yours` (los que tocan a quien mira) |
| censo | roster | `/v1/kraal/members` |
| espacio de trabajo | workspace | `GET /v1/kraal/workspace`: grupo, ronda abierta, cargos y destinos de quien trabaja |
| destino (del menú) | destination | `Destination`, declarado por cada área: `applications`, `roster`, `families`, `documents`, `communication`, `settings` |
| entrada (quién puede abrir una lista) | entry | `Entry`: por cargo del grupo o de sección; la misma protege la operación |
| ficha | record | ficha de hijo → `ChildRecord`, mi ficha → `MyRecord` |
| invitación | invitation | |
| buzón (índice por hash o por cuenta) | inbox | `invitation_inbox`, `application_inbox` |
| mayoría de edad | coming of age | evento `groups.member-came-of-age.v1` |
| inscripción / solicitud de inscripción | enrollment / enrollment application | `/v1/family/enrollments`; tabla `enrollment_application` |
| leer y firmar | read-and-sign | Clase de tipo de documento (`documentClass`) |
| firma | signature | Tabla `groups.signature`; `/v1/family/signatures` |
| consentimiento (sí o no) | consent (`answerKind: yes-no`) | Respuestas `yes` y `no` |
| enterado (normas) | acknowledgement (`answerKind: acknowledge`) | Respuesta `signed` |
| versión del texto | text version | Tabla `groups.document_text`; `/v1/kraal/document-types/{id}/versions` |
| redacción | wording | `guardian`, `adult`, `on-behalf` |
| calidad de quien firma | capacity | `guardian`, `holder`, `on-behalf` |
| huella | fingerprint (SHA-256) | Campo `sha256` |
| copia de la firma | signature copy | PDF en `/v1/family/signatures/{id}/copy` y `/v1/kraal/signatures/{id}/copy` |
| lista de espera | waiting list | estado `waitlisted` |
| alcance de quien decide inscripciones (sus secciones, o todo el grupo) | enrollment scope | `EnrollmentScope`; lo usan la bandeja y su número en el resumen |
| admitir / rechazar / retirar | admit / reject / withdraw | estados `admitted`, `rejected`, `withdrawn` |
| borrador / enviada | draft / submitted | |
| plazo (de inscripción) | enrollment period | `enrollmentOpen` |
| tope de plazas | capacity | |
| ficha pública | public profile | `groups.public_profile` |
| enlace del grupo | group link | `/v1/family/links/{code}` |
| petición de vínculo («Ya estoy en este grupo») | link request | `/v1/family/link-requests` |
| bloqueo de cuenta | account block | |
| ajustes | settings | `/v1/kraal/settings` |
| cuenta | account | |
| sesión | session | |
| contexto (grupo activo de la sesión) | context | `/v1/session/context` |
| condiciones | terms | `/v1/terms/current` |
| segundo paso | second factor | |
| documento | document | |
| firma | signature | |
| consentimiento | consent | |
| ficha de salud | health record | `/v1/family/children/{id}/health`, `/v1/kraal/members/{id}/health` |
| solicitud de cambio de la ficha | health change request | `groups.health_change_request`; `/v1/kraal/health-change-requests` |
| versión aprobada de la ficha | approved version | `groups.health_record_version` |
| alergias / medicación / dieta / enfermedades o lesiones / observaciones | allergies / medication / diet / conditions / observations | Bloques de la ficha |
| contactos de emergencia | emergency contacts | En orden |
| sí / no / sin responder | yes / no / unanswered | Campo `answer` de cada bloque |
| campos propios del grupo | extra fields / health form | `groups.health_form_field`; `/v1/kraal/health-form` |
| declaración (los datos son correctos) | declaration | Se firma al enviar la ficha |
| consultas (quién la abrió) | accesses | `/v1/family/children/{id}/health/accesses` |
| solicitud de cambio de datos | data change request | `groups.member_data_change_request`; `/v1/family/children/{id}/data-change-requests`, `/v1/kraal/data-change-requests` |
| datos del educando | member data | `name`, `surnames`, `birthDate`, `address`, `phone`, `school` |
| domicilio | address | `line`, `postalCode`, `municipality`, `province` |
| colegio | school | Solo si el grupo lo pide (`askSchool`) |
| decisión por campo | field decision | `approve` o `reject`, con `reason` si se rechaza |
| periodo de actualización | update period | `groups.update_period`; `/v1/family/update-periods`, `/v1/kraal/update-periods`. Fecha límite (`deadline`), secciones (`sectionIds`, vacío = todas) y mensaje |
| respuesta del periodo (confirmación) | update confirmation | `groups.update_confirmation`: una por educando y periodo; `POST /v1/family/update-periods/{id}/confirm` |
| bloques de la revisión: datos, tutores, documentos, salud | blocks: `data`, `guardians`, `documents`, `health` | |
| «Todo sigue igual» / «Cambiar» | unchanged / changed | Respuesta de cada bloque |
| «Sin rellenar» | not-filled | Solo en salud y solo lo dice el servidor: se dejó igual sin haber nada en la ficha |
| seguimiento (respondidas y pendientes) | tracking | `/v1/kraal/update-periods/{id}/tracking` |
| recordatorio | reminder | `groups.update_reminder`; `/v1/kraal/update-periods/{id}/remind`, uno al día por cuenta |
| cerrar el periodo | close | `/v1/kraal/update-periods/{id}/close` |
| inicio (de la app de familias) | home | `/v1/family/home` (paquete 09) |
| pendiente | pending item | Calculado, nunca guardado: `pending.items` |
| en manos del grupo | in group's hands | `inGroupHands`: enviado y sin resolver; nunca cuenta como pendiente |
| proveedor de pendientes | pending provider | Interfaz `PendingProvider` en `platform/pending` |
| adelantar las lecturas (del inicio) | read ahead | Interfaz `HomeReadAhead` de `groups`; la pide el inicio antes de preguntar nada |
| primera lectura (de un área del inicio) | first read | Interfaz interna `HomeFirstRead` de `groups`; todas van en una transacción (`HomeReads`) |
| destino (de una fila) | target | `screen`, `memberIds`, `referenceId`, `forMe` |
| al día («Estás al día») | up to date | `upToDate`: nada pendiente y todos los proveedores respondieron |
| datos por confirmar (en un periodo) | update confirmation | Pendiente `update-confirmation`, proveedor `update-periods`; destino `update-period` |
| renovación de ronda | renewal | Paquete 10. Por educando y ronda: `groups.renewal`; `GET /v1/family/renewal` |
| paso (de la renovación) | step | `decision`, `data`, `health`, `documents`, `consents`, `summary`; `currentStep`, `steps` |
| sigue / no continúa | continues / not-continuing | Respuesta del paso `decision`; estado `not_continuing` |
| sin cambios / con cambios | unchanged / changed | Respuesta de los pasos `data` y `health` (`changed` con `changeRequestId`) |
| revisados / después | reviewed / later | Respuesta del paso `documents` |
| completar la renovación | complete | `POST /v1/family/renewal/members/{id}/complete`; estado `completed`, `completedBy` |
| en calidad de | capacity | `guardian`, `holder`, `on-behalf` (quién hizo cada paso) |
| seguimiento de la renovación | renewal tracking | `GET /v1/kraal/rounds/{id}/tracking`; `fullView`, `totals`, `sections` |
| ronda planificada / nueva ronda | planned round | `groups.round` con `status = 'pending_setup'`; en la API `status: planned`. `/v1/kraal/rounds` |
| abrir la renovación | open renewal | `POST /v1/kraal/rounds/{id}/open-renewal`; `renewalOpenedAt`, `renewalDeadline` (fecha límite) |
| cancelar una ronda planificada | cancel | `POST /v1/kraal/rounds/{id}/cancel`; `status: cancelled` |
| tope por sección de la ronda | round section capacity | `groups.round_section`; `capacities`, `acceptOverCapacity` |
| «Se queda este año» | stay | `groups.round_stay`; `PUT /v1/kraal/rounds/{id}/members/{memberId}/stay` |
| vista previa de la renovación (pasos de sección) | renewal preview | `preview`: `members` (`from`, `to`, `roundAge`, `outcome`), `sections` (`expected`, `staying`, `overCapacity`), `families`, `toResolve` |
| paso de ronda | round turnover | `RoundTurnover`, `RoundTurnoverTask`; `round.started_at`, `status: closed` |
| baja (de un educando) | withdrawal | `groups.withdrawal`; `POST /v1/kraal/members/{id}/withdrawal`; estado `withdrawn` del seguimiento |
| último día | last day | `lastDay`: el último en el grupo, incluido |
| antiguo grupo | former group | Relación `former_group` de OpenFGA: solo queda la ficha |
| recordar la renovación | remind | `POST /v1/kraal/rounds/{id}/remind`; `groups.renewal_reminder` |
| ampliar la fecha límite | extend the deadline | `PUT /v1/kraal/rounds/{id}/renewal-deadline` |
| edad de ronda | round age | Año de inicio de la ronda − año de nacimiento (S45) |
| renueva / supera la edad / sin sección | renews / over-age / no-section | `outcome` de cada educando en la vista previa |
| espacio de trabajo (web del kraal: grupo, ronda, persona y destinos) | workspace | `Workspace` en `web/kraal/lib/workspace` |
| destino (del menú de la web del kraal) | destination | `applications`, `roster`, `families`, `documents`, `communication`, `activities`, `payments`, `settings` |
| ruta (de la barra superior) | trail | |
| bandeja de revisión (componente) | review tray | `ReviewTray` |
| cola que se atiende una a una (web) | queue | `useQueue`: la abierta, lo que queda y lo que se acaba de resolver |
| se ha adelantado otra persona | overtaken | `Overtaken`: ya estaba resuelto al enviar la decisión |
| plazas ocupadas de una sección | occupancy | `SectionOccupancy` en el contrato, `Occupancy` en la web |
| visor de archivos | file viewer | `FileViewer` |
| puerta (lo que se ve sin sesión) | door / session gate | `Door`, `SessionGate` |
| resumen (web del kraal) | summary | `/v1/kraal/summary` (parte 2 del paquete 09) |
| área del resumen / lista de espera / peticiones de vínculo | summary area / waitlist / link requests | `areas[].key`: `enrollments`, `waitlist`, `link-requests`, `documents`, `health`, `data-changes` |
| cola de revisión (lo que espera una decisión) | review queue | Interfaz `ReviewQueueProvider` en `platform/pending`; `count`, `oldestSince`, `inbox` (bandeja y filtro) |
| tesorería / pago / justificante / recibo | treasury / payment / proof of payment / receipt | |
| aviso (de un scouter a su sección) | notice | Paquete 11. `activities.notice`; `/v1/family/notices`, `/v1/kraal/notices` |
| tablón / anuncio | board / announcement | `activities.announcement`; `/v1/family/announcements`, `/v1/kraal/announcements` |
| fijado | pinned | Hasta el final de su fecha en la hora del grupo |
| borrador / programado / publicado / retirado (un anuncio) | draft / scheduled / published / withdrawn | `status`; `AnnouncementStateMachine` |
| confirmación de lectura | reading confirmation | `requestConfirmation`; `POST …/confirm`; `activities.announcement_reading`; pendiente `reading-confirmation` |
| adjunto | attachment | `activities.announcement_file`; `POST /v1/kraal/announcement-files` |
| añadir al calendario | calendar entry | `calendar` del anuncio |
| cuenta de correo del grupo | group email account / mailbox | `/v1/kraal/email-account`; `activities.group_email_account`; `GroupMailbox`, `MailboxProvider` |
| a quién llega un aviso | notice audience | `GET /v1/kraal/notice-audiences`: `families`, `recipients` (cuentas), `membersNotReached` (educandos por los que no lo recibe nadie) |
| quien lo envía / quien lo recibe | sender / recipient | `activities.notice_recipient`; fijados al enviar |
| marcar como leído / sin leer | mark as read / unread | `POST /v1/family/notices/{id}/read`; `read`, `unread` |
| notificación (lo que se le dice a una cuenta, sea por el canal que sea) | notification | `activities.notification`; `kind`, `dedup_key` |
| entrega por un canal | delivery | `activities.notification_delivery`; `delivered`, `undelivered`, `inProgress` |
| cola de notificaciones | notification queue | Interfaz `NotificationQueue`; `mikraal.activities.notifications.interval-ms` |
| notificación automática (sale de un evento, no la escribe nadie) | automatic notification | `AutomaticNotifications`; a quién, con `NotificationAudiences` de `groups` |
| preferencias de notificación / silenciar | notification preferences / silence | `activities.notification_preference`; `/v1/family/notification-preferences`; `canSilence`, `notification-channel-required` |
| tipos de notificación: avisos, respuestas, lo que pide el grupo, recordatorios, cambios de situación | notices, resolutions, requests, reminders, membership | `NotificationType`; en el código, `Topic` |
| agrupación / varias novedades | grouping / several | `batch_id`; `kind: several`; `mikraal.activities.notifications.grouping-ms` |
| horas de silencio | quiet hours | `QuietHours`; `mikraal.activities.notifications.quiet-hours` |
| purga | purge | `NotificationQueue.purge()` |
| solicitud de un educando resuelta (sin decir cuál) | member request resolved | `groups.member-request-resolved.v1`; `kind: request-resolved` |
| texto publicado / documento por caducar | text published / document expiring | `groups.text-published.v1`, `groups.document-expiring.v1` |
| recordatorio pedido | reminder requested | `groups.renewal-reminder-requested.v1`, `groups.update-reminder-requested.v1`; tarea `FamilyReminders` |
| dispositivo (navegador que recibe push, con su suscripción de Web Push) | device | `activities.device`; `PUT` y `DELETE /v1/family/devices/{id}` |
| canal de push | push channel | `PushChannel` en `platform/push`; `WebPushChannel` es el real y `PushEndpoints` la lista de servicios permitidos; `LocalPushChannel` y `GET /v1/dev/pushes` solo en local |
| actividad | activity | Paquete 12. `activities.activity`; `/v1/family/activities`, `/v1/kraal/activities` |
| reunión / salida / campamento / actividad general / consejo | meeting / outing / camp / general / council | `type`. Un consejo no llega nunca a las familias |
| borrador / publicada / cancelada (una actividad) | draft / published / cancelled | `status`; `ActivityStateMachine` |
| calendario | calendar | `GET /v1/family/calendar` |
| enlace del calendario (ICS) | calendar link | `/v1/family/calendar-link`; `activities.calendar_link`; se abre en `GET /v1/calendars/{token}.ics` |
| autorización de una actividad | activity authorization | `ActivityAuthorizations` (módulo `groups`); `GET …/activities/{id}/authorization`; su tipo de documento es la propia actividad (`purpose`) |
| a quién convoca / convocado | whom it is for / called | `called`, `sectionIds`, `allSections` |
| condiciones de la inscripción | sign-up conditions | `signUp`: `until`, `priceCents`, `places`, `waitlist`, `offerHours`, `authorizationDetails` |
| lista de espera por orden de llegada / la elige la coordinación | waitlist by arrival / coordination | `waitlist` |
| qué llevar / quién la organiza | what to bring / organizer | `whatToBring`, `organizer` |
| inscripción (en una actividad) | signup | `activities.activity_signup`; `…/activities/{id}/signups`, `/v1/family/activity-signups/{id}`. No es `EnrollmentApplication`, que es la del grupo |
| aceptada / en espera / plaza ofrecida / pendiente de autorización / cancelada / caducada / rechazada | accepted / waiting / place-offered / authorization-pending / cancelled / expired / declined | `status`; `ActivitySignupStateMachine` |
| por firmar / por firmar otra vez / firmada | to-sign / to-sign-again / signed | `authorization` |
| completa (una inscripción) | complete | Aceptada, firmada y, si tiene precio, pagada. Se calcula |
| lista de espera / ofrecer una plaza | waitlist / offer a place | `…/activities/{id}/waitlist`, `…/signups/{id}/offer`; `offeredUntil` |
| inscribir en el momento | sign up on the spot | `sign_up_on_the_spot`; `origin: kraal` |
| plazas libres / ocupadas | free places / taken | `freePlaces`; `taken` |
| recordar a las familias (de una actividad) | remind the families | `POST /v1/kraal/activities/{id}/remind`; `reminder`, `reminded`, `alreadyRemindedToday` |
| actividad nueva / cambiada / cancelada (al avisar) | activity published / changed / cancelled | `kind: activity-published`, `activity-changed`, `activity-cancelled`; `ActivityNews` |
| plaza ofrecida / por firmar / recordatorio (al avisar) | place offered / to sign / reminder | `kind: activity-place-offered`, `activity-to-sign`, `activity-reminder` |
| pendientes de una actividad en el inicio | activity pending items | `activity-to-sign`, `activity-to-sign-again`, `activity-place-offered`; pantalla `activity` |
| pago / cuota / pago individual | payment / fee / individual payment | `treasury.payment` (`kind`: `fee`, `activity`, `individual`); `treasury.fee`; `/v1/family/payments`, `/v1/kraal/payments`, `/v1/kraal/fees` |
| plazo | instalment | `instalment: { position, of }`; `treasury.fee_instalment` |
| pendiente / en revisión / rechazado / pagado / anulado | pending / in-review / rejected / paid / cancelled | `status`; `PaymentStateMachine`. Vencido: `overdue`, se calcula |
| referencia (concepto de la transferencia) | payment reference | `reference`; `PaymentReference` |
| justificante | proof | `treasury.proof`; `…/payments/{id}/proofs` |
| recibo | receipt | `treasury.receipt`; `…/payments/{id}/receipt`. Nunca «invoice» |
| marcar como pagado a mano / deshacer | paid by hand / undo | `treasury.payment_by_hand` (`transfer`, `cash`, `other`); `…/payments/by-hand`, `…/payments/{id}/undo`; `treasury.payment-reopened.v1` |
| quién ha pagado | payment board | `/v1/kraal/payment-board`; de qué es: `source` |
| ingresos y gastos / movimiento | ledger / movement | `treasury.movement` (`expense`, `income`); `/v1/kraal/ledger` |
| no pedir un pago (perdonarlo) | waive | `treasury.payment-waived.v1` |
| devolución | refund | `treasury.refund`; `…/payments/{id}/refund` (`refunded`, `not-refunded`) |
| cuenta del grupo / titular | group account / holder | `treasury.group_account`; `/v1/kraal/treasury-settings`; `…/group-accounts/{id}/acknowledge` |
| descuento por hermanos | sibling discount | `siblingDiscount`; `twoPercent`, `threeOrMorePercent` |
| plan de pagos / por confirmar / ajustar | payment plan / proposed / adjust | `treasury.payment_plan`; `/v1/kraal/payment-plans` |
| pendientes de un pago en el inicio | payment pending items | `payment-to-send`, `payment-rejected`, `payment-in-review`; pantalla `payment` |
| pedido (lo que abre el grupo) / artículo / talla | order form / item / size | `treasury.order_form`; `/v1/kraal/order-forms`, `/v1/family/order-forms` |
| pedido (lo que pide una familia para un hijo) / entregado | order / delivered | `treasury.member_order` (`placed`, `delivered`, `cancelled`); `…/orders` |
| unidades que hay que encargar | units | `OrderedUnits` |
| copia de mis datos | data export | `groups.data_export`; `/v1/family/data-exports` (`preparing`, `ready`, `failed`, `expired`) |
| petición de derechos: baja / borrado | rights request: withdrawal / erasure | `groups.rights_request`; `/v1/family/rights-requests`, `/v1/kraal/rights-requests` (`submitted`, `accepted`, `rejected`, `cancelled`, `completed`) |
| eliminar la cuenta | account deletion | `access.account_deletion`; `/v1/accounts/me/deletion` |
| plazo de conservación / categoría | retention / category | `mikraal.privacy.retention`; `profile`, `documents`, `health`, `signatures`, `payments`, `activities`, `audit` |
| identidad bloqueada | blocked identity | `groups.blocked_identity` |
| inventario de datos personales | personal data inventory | `backend/personal-data.yaml` |
| semilla | seed | `make seed` |
| outbox | outbox | |
| auditoría | audit | |
| cifrado de campos | field encryption | |
| actor (quién y en nombre de qué) | actor / on behalf of | |
| vigencia (`desde` / `hasta`) | validity (`valid_from` / `valid_to`) | |
| borrado | deleted | `deleted_at` |
| tipo de documento | document type | `document_type`: clase (`provide`, `form`, `read-and-sign`), categoría (`medical`, `administrative`), revisor y vigencia (`round`, `expiry-date`, `permanent`) |
| aportar / formulario / leer y firmar | provide / form / read-and-sign | Clases de documento |
| solicitud de cambio | change request | `change_request`: `submitted → approved | adjusted | rejected | withdrawn` |
| aprobar / ajustar / rechazar / retirar | approve / adjust / reject / withdraw | «Ajustada» es aprobada con correcciones del grupo |
| versión vigente | current version | `document_version`, con `valid_from` / `valid_to` |
| estado del documento | document status | `missing`, `in-review`, `up-to-date`, `expiring-soon`, `expired` (falta, en revisión, al día, por caducar, caducado) |
| quién revisa | reviewer | `section_coordinator`, `secretary`, `group_coordinator` |
| petición de documento | document request | El kraal pide un documento a varios educandos |
| fichero / subida | file / upload | `document_file`; `POST /v1/family/files` devuelve la URL de subida |
| enlace de lectura | file link | Firmado, de 5 minutos: `/v1/files/content?token=` |
| bandeja | inbox | |

## Derechos de un tutor

| Antes | Ahora | Relación de OpenFGA |
|---|---|---|
| ver | view | `can_view` |
| documentar | documents | `can_submit_documents` |
| firmar | sign | `can_sign` |
| pagar | pay | `can_pay` |
| avisos | notices | `receives_notices` |
| recoger | pickup | `can_pick_up` |

## OpenFGA

| Antes | Ahora |
|---|---|
| tipos `cuenta`, `grupo`, `seccion`, `educando`, `solicitud` | `account`, `group`, `section`, `member`, `application` |
| `coordinacion`, `secretaria`, `tesoreria` | `coordinator`, `secretary`, `treasurer` |
| `titular`, `tutor`, `solicitante` | `holder`, `guardian`, `applicant` |
| `ver_salud` | `view_health` |
| `gestionar_familias` | `manage_families` |
| `ver_censo` | `view_roster` |
| `ver_en_kraal` | `view_in_kraal` |
| `gestionar_derechos` | `manage_rights` |
| `gestionar_inscripciones` | `manage_enrollments` |
| `gestionar_tipos_documento` | `manage_document_types` |
| `gestionar_campos_ficha_salud` | `manage_health_form` |
| `gestionar_periodos_actualizacion` | `manage_update_periods` |
| `gestionar_rondas` | `manage_rounds` |
| `enviar_avisos` | `send_notices` |
| `ver_avisos` (en el kraal) | `view_notices` |
| `publicar_anuncios` | `publish_announcements` |
| `gestionar_actividades` | `manage_activities` |
| `ver_actividades` (en el kraal) | `view_activities` |
| `seguir_actividades` (la familia) | `follow_activities` |
| `inscribir_en_el_momento` | `sign_up_on_the_spot` |
| `gestionar_cuenta_correo` | `manage_email_account` |
| `revisar_como_coordinacion_seccion`, `…_secretaria`, `…_coordinacion_grupo` | `review_as_section_coordinator`, `review_as_secretary`, `review_as_group_coordinator` |

## Makefile

| Antes | Ahora |
|---|---|
| `make arriba` / `abajo` / `limpiar` | `make up` / `down` / `clean` |
| `make semilla` | `make seed` |
| `make contratos` | `make contracts` |
| `make registro` | `make logs` |
| `make bruno`, `make test` | sin cambios |
| `make bruno-cobertura` | `make bruno-coverage` |

## Contratos y Bruno

| Antes | Ahora |
|---|---|
| `contratos/` | `contracts/` |
| `contratos/errores.yaml` | `contracts/errors.yaml` |
| `contratos/generado/familia.yaml`, `kraal.yaml` | `contracts/generated/family.yaml`, `kraal.yaml` |
| `contratos/eventos/` | `contracts/events/` |
| `x-publico: familia / kraal / comun`, `x-paquete` | `x-audience: family / kraal / common`, `x-package` |
| `bruno/familia`, `bruno/recorridos` | `bruno/family`, `bruno/journeys` |
| códigos de error (`peticion-no-valida`…) | inglés en kebab-case (`invalid-request`…), tabla en `contracts/errors.yaml` |

## Códigos de error

| Antes | Ahora |
|---|---|
| peticion-no-valida | invalid-request |
| no-autenticado | unauthenticated |
| sin-permiso | forbidden |
| no-encontrado | not-found |
| metodo-no-permitido | method-not-allowed |
| formato-no-aceptable | not-acceptable |
| conflicto | conflict |
| sin-grupo-activo | no-active-group |
| clave-de-ronda-destruida | round-key-destroyed |
| demasiado-grande | payload-too-large |
| tipo-no-admitido | unsupported-media-type |
| demasiados-intentos | too-many-requests |
| error-interno | internal-error |
| no-disponible | unavailable |
| permisos-no-disponibles | permissions-unavailable |
| version-app-requerida | app-version-required |
| version-no-admitida | app-version-unsupported |
| alta-pendiente | signup-pending |
| correo-sin-verificar | email-not-verified |
| mayoria-de-edad-no-confirmada | adulthood-not-confirmed |
| condiciones-desactualizadas | terms-outdated |
| sin-vinculo-en-el-grupo | not-linked-to-group |
| sesion-cerrada | session-closed |
| segundo-paso-requerido | second-factor-required |
| sin-derecho | missing-right |
| invitacion-de-otro-correo | invitation-for-another-email |
| invitacion-usada | invitation-used |
| invitacion-caducada | invitation-expired |
| invitacion-anulada | invitation-cancelled |
| aun-no-es-mayor-de-edad | not-yet-adult |
| derechos-los-decide-el-titular | rights-decided-by-holder |
| no-es-titular | not-a-holder |
| plazo-cerrado | enrollment-closed |
| inscripcion-incompleta | enrollment-incomplete |
| transicion-no-permitida | transition-not-allowed |
| inscripcion-ya-resuelta | enrollment-already-decided |
| seccion-llena | section-full |
| sin-seccion | no-section |
| limite-de-solicitudes | application-limit-reached |
| no-admite-solicitudes | applications-not-accepted |
| grupo-sin-verificar | group-not-verified |
| tipo-de-archivo-no-admitido | file-type-not-allowed |
| archivo-demasiado-grande | file-too-large |
| archivo-sin-subir | file-not-uploaded |
| archivo-no-disponible | file-not-available |
| falta-fecha-de-caducidad | expiry-date-required |
| documento-ya-caducado | document-already-expired |
| solicitud-ya-resuelta | change-request-already-resolved |
| tipo-de-documento-archivado | document-type-archived |
| revisor-no-permitido | reviewer-not-allowed |
| enlace-caducado | link-expired |
| version-de-texto-superada | text-version-outdated |
| texto-no-coincide | text-mismatch |
| respuesta-decidida-por-el-titular | answer-decided-by-holder |
| falta-redaccion | wording-missing |
| texto-en-borrador | draft-text-not-allowed |
| no-es-de-leer-y-firmar | not-read-and-sign |
| ficha-de-salud-ilegible | health-record-unreadable |
| periodo-cerrado | update-period-closed |
| ya-confirmado | update-already-confirmed |
| ficha-de-salud-sin-abrir | health-record-not-opened |
| sin-ronda-abierta | no-open-round |
| ronda-solapada | round-overlaps |
| ronda-no-planificada | round-not-planned |
| renovacion-ya-abierta | renewal-already-open |
| renovacion-sobre-el-tope | renewal-over-capacity |
| renovacion-fuera-de-plazo | renewal-deadline-passed |
| renovacion-cerrada | renewal-closed |
| renovacion-cambiada | renewal-changed |
| renovacion-incompleta | renewal-incomplete |
| renovacion-ya-completada | renewal-already-completed |
| renovacion-no-abierta | renewal-not-open |
| educando-dado-de-baja | member-withdrawn |
| aviso-sin-destinatarios | notice-without-recipients |
| anuncio-cambiado | announcement-changed |
| anuncio-retirado | announcement-withdrawn |
| dato-del-anuncio-fijo | announcement-field-fixed |
| confirmacion-no-pedida | confirmation-not-requested |
| proveedor-de-correo-no-disponible | email-provider-not-available |
| conexion-de-correo-caducada | email-connection-expired |
| conexion-de-correo-rechazada | email-connection-rejected |
| actividad-cambiada | activity-changed |
| actividad-cancelada | activity-cancelled |
| actividad-terminada | activity-finished |
| dato-de-la-actividad-fijo | activity-field-fixed |
| plazas-de-la-actividad-ocupadas | activity-places-taken |
| inscripcion-en-la-actividad-cerrada | activity-signup-closed |
| actividad-completa | activity-full |
| actividad-con-plazas | activity-not-full |
| ya-inscrito-en-la-actividad | already-signed-up |
| oferta-de-plaza-caducada | activity-offer-expired |
| inscripcion-no-admite-el-cambio | activity-signup-not-open |
| proveedor-de-correo-sin-respuesta | email-provider-unavailable |
| pago-no-admite-el-cambio | payment-not-open |
| lo-que-queda-por-pagar-ha-cambiado | payments-left-changed |
| pedido-del-grupo-cambiado | order-form-changed |
| pedido-del-grupo-cerrado | order-form-closed |
| ya-hay-un-pedido | order-exists |
| pedido-cambiado | order-changed |
| pedido-no-admite-el-cambio | order-not-editable |
| falta-la-cuenta-del-grupo | group-account-missing |
| hay-que-volver-a-entrar | sign-in-again-required |
| nada-que-devolver | refund-not-due |
| plan-de-pagos-cambiado | payment-plan-changed |
| plan-de-pagos-no-abierto | payment-plan-not-open |

## Eventos

| Antes | Ahora |
|---|---|
| `acceso.cuenta-creada.v1` | `access.account-created.v1` |
| `acceso.cuenta-vinculada.v1` | `access.account-linked.v1` |
| `grupo.tutor-vinculado.v1` | `groups.guardian-linked.v1` |
| `grupo.titular-vinculado.v1` | `groups.holder-linked.v1` |
| `grupo.derechos-tutor-cambiados.v1` | `groups.guardian-rights-changed.v1` |
| `grupo.mayoria-de-edad-alcanzada.v1` | `groups.member-came-of-age.v1` |
| `grupo.educando-dado-de-alta.v1` | `groups.member-registered.v1` |
| `grupo.inscripcion-enviada.v1` | `groups.enrollment-submitted.v1` |
| `grupo.inscripcion-en-espera.v1` | `groups.enrollment-waitlisted.v1` |
| `grupo.inscripcion-admitida.v1` | `groups.enrollment-admitted.v1` |
| `grupo.inscripcion-rechazada.v1` | `groups.enrollment-rejected.v1` |
| `grupo.solicitud-cambio-enviada.v1` | `groups.change-request-submitted.v1` |
| `grupo.solicitud-cambio-resuelta.v1` | `groups.change-request-resolved.v1` |
| `grupo.documento-pedido.v1` | `groups.document-requested.v1` |
| `grupo.documento-firmado.v1` | `groups.document-signed.v1` |
| `grupo.consentimiento-cambiado.v1` | `groups.consent-changed.v1` |
| `grupo.cambio-ficha-salud-enviado.v1` | `groups.health-change-submitted.v1` |
| `grupo.ficha-salud-actualizada.v1` | `groups.health-record-updated.v1` |
| `grupo.datos-educando-cambiados.v1` | `groups.member-data-changed.v1` |
| `grupo.periodo-actualizacion-abierto.v1` | `groups.update-period-opened.v1` |
| `grupo.datos-confirmados.v1` | `groups.data-confirmed.v1` |
| `grupo.ronda-abierta.v1` | `groups.round-opened.v1` |
| `grupo.renovacion-completada.v1` | `groups.renewal-completed.v1` (ronda, educando y sección) |
| `grupo.persona-dada-de-baja.v1` | `groups.person-withdrawn.v1` (educando, sección, ronda y último día) |
| `grupo.educando-cambiado-de-seccion.v1` | `groups.member-section-changed.v1` |
| `acceso.sesiones-cerradas.v1` | `access.sessions-closed.v1` (cuenta; evento de cuenta, sin grupo) |
| `actividades.aviso-enviado.v1` | `activities.notice-sent.v1` (aviso y sección) |
| `actividades.anuncio-publicado.v1` | `activities.announcement-published.v1` |
| `actividades.lectura-confirmada.v1` | `activities.reading-confirmed.v1` |
| `actividades.actividad-publicada.v1` | `activities.activity-published.v1` (tipo y secciones) |
| `actividades.actividad-cambiada.v1` | `activities.activity-changed.v1` (qué cambió, nunca el contenido) |
| `actividades.actividad-cancelada.v1` | `activities.activity-cancelled.v1` |
| `actividades.inscripcion-aceptada.v1` | `activities.signup-accepted.v1` (con la firma y el precio) |
| `actividades.inscripcion-cancelada.v1` | `activities.signup-cancelled.v1` (con el motivo) |
| `tesoreria.pagos-pedidos.v1` | `treasury.payments-requested.v1` (educando y sus pagos) |
| `tesoreria.pago-verificado.v1` | `treasury.payment-verified.v1` |
| `tesoreria.pago-perdonado.v1` | `treasury.payment-waived.v1` |
| `tesoreria.pago-rechazado.v1` | `treasury.payment-rejected.v1` (sin el motivo) |
| `tesoreria.pago-no-pendiente.v1` | `treasury.payment-no-longer-due.v1` |
| `tesoreria.pago-vencido.v1` | `treasury.payment-overdue.v1` |
| `tesoreria.recibo-emitido.v1` | `treasury.receipt-issued.v1` |
| `tesoreria.devolucion-pendiente.v1` | `treasury.refund-due.v1` |
| `tesoreria.plan-pagos-propuesto.v1` | `treasury.payment-plan-proposed.v1` |
| `tesoreria.cuenta-del-grupo-cambiada.v1` | `treasury.group-account-changed.v1` (sin el número) |
| `acceso.cuenta-eliminada.v1` | `access.account-deleted.v1` (cuenta; evento de cuenta, sin grupo) |
| `grupo.copia-de-datos-lista.v1` | `groups.data-export-ready.v1` (nunca de quién son los datos) |
| `grupo.peticion-derechos-enviada.v1` | `groups.rights-request-submitted.v1` |
| `grupo.peticion-derechos-por-vencer.v1` | `groups.rights-request-due.v1` |
| `grupo.peticion-derechos-resuelta.v1` | `groups.rights-request-resolved.v1` (sin el motivo) |
| `grupo.educando-borrado.v1` | `groups.member-erased.v1` |
