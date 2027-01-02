# Progreso del backend

Lo lleva quien ejecuta [docs/prompts/backend.md](prompts/backend.md). Cada paquete se cierra con `make test`,
`make bruno` y `make bruno-coverage` en verde, y se para a revisión tras el 00, el 07 y el 14.

| # | Paquete | Estado | Commit |
|---|---|---|---|
| 00 | Monorepo y backend | Terminado y aprobado | `feat(00): monorepo y backend` |
| 01 | App base (solo backend) | Terminado | `feat(01): versión mínima, códigos de error e idioma` |
| 02 | Registro y acceso | Terminado | `feat(02): registro y acceso` |
| 03 | Familia, hijos y derechos | Terminado | `feat(03): familia, hijos y derechos` |
| 04 | Inscripción nueva | Terminado | `feat(04): inscripción nueva` |
| 05 | Entrega y revisión de documentos | Terminado | `feat(05): entrega y revisión de documentos` |
| 06 | Firma y consentimientos | Terminado | `feat(06): firma y consentimientos` |
| 07 | Ficha de salud | Terminado y aprobado | `feat(07): ficha de salud` |
| 08 | Cambios de datos y periodo de actualización | Terminado (en dos partes) | `feat(08): solicitudes de cambio de datos (parte 1 de 2)` y `feat(08): periodos de actualización (parte 2 de 2)` |
| 09 | Inicio y pendientes | Terminado (en dos partes) | `feat(09): inicio de la app de familias y proveedores de pendientes (parte 1 de 2)` y `feat(09): resumen del kraal y datos por confirmar (parte 2 de 2)` |
| 10 | Renovación de ronda | Terminado (en tres partes) | `feat(10): planificar la ronda y abrir la renovación (parte 1 de 3)`, `feat(10): renovación de la familia y seguimiento (parte 2 de 3)` y `feat(10): baja, paso de ronda y carga (parte 3 de 3)` |
| 11 | Avisos, tablón y notificaciones | Terminado (en tres partes) | `feat(11): avisos de sección, cola de notificaciones y dispositivos (parte 1 de 3)`, `feat(11): notificaciones automáticas, preferencias y purga (parte 2 de 3)` y `feat(11): tablón, adjuntos y cuenta de correo del grupo (parte 3 de 3)` |
| 12 | Calendario y actividades | Terminado (en dos partes) | `feat(12): actividades, calendario e inscripciones (parte 1 de 2)` y `feat(12): avisos, recordatorios y pendientes de las actividades (parte 2 de 2)` |
| 13 | Pagos por transferencia | Terminado | `feat(13): transfer payments, proofs, receipts, fees, payment plans and refunds (backend)` |
| 14 | Derechos sobre los datos y baja | Terminado y aprobado (31 dic 2026) | `feat(14): data export, account deletion, rights requests and erasure (backend)` |
| 15 | Entero o a plazos, pedidos y lotería | Hechas las partes 1 (entero o a plazos) y 2 (pedidos). La lotería, pospuesta | `feat(15): pay all that is left at once…`, `feat(15): orders (backend)` |

**Para continuar:** el servidor de 00 a 14 está aprobado y las pantallas del 14, hechas. Del [15](paquetes/15-plazos-pedidos-y-loteria.md) está hecho el servidor de las partes 1 (entero o a plazos) y 2 (pedidos); y también sus pantallas en las dos webs. El [17](paquetes/17-control-de-pagos.md), hecho, en el servidor y en la web del kraal. La lotería está pospuesta y no se programa.

Lee este fichero, `CLAUDE.md`, `docs/glosario.md`, `docs/decisiones-abiertas.md` y
`docs/paquetes/14-derechos-rgpd.md`; después `make up && make seed && make test && make bruno`. 

**Entorno de la nube (22 dic 2026):** Maven Central respondió 429 a Gradle. Se usó, solo en la máquina de la sesión y
fuera del repositorio, un `~/.gradle/init.d/mirror.gradle` que antepone el espejo de Google
(`maven-central.storage-download.googleapis.com/maven2`). Si vuelve a pasar, crea ese fichero; el repositorio no cambia.

---

## 17 · Control de pagos, ingresos y gastos (31 dic 2026, hecho el servidor)

Tesorería ve quién ha pagado, marca pagos sin justificante, lo deshace y lleva los ingresos y gastos de cada ronda. No se pregunta cuánto
hay en el banco. Decisiones S477 a S483.

**Dónde está.** En `treasury`: `PaymentControlJdbc` (la tabla, marcar y deshacer), `BoardFile` (el CSV), `LedgerJdbc` (ingresos y gastos) y
`Sources` (de qué es cada cosa). Quien cambia un pago sigue siendo solo `PaymentBook`. **Migraciones:** `V6` de `treasury` y `V12` de
`activities`. **Contrato:** 7 operaciones del kraal, los errores `payments-not-open`, `payment-not-by-hand` y `payment-has-refund`, y el
evento `treasury.payment-reopened.v1`, que avisa a la familia y deja la inscripción de una actividad otra vez sin pagar.

| Criterio | Prueba (`PaymentControlTest`, `LedgerTest`) |
|---|---|
| Marcar deja pagos y recibos; repetirlo no duplica | `marking_all_the_parts_leaves_one_receipt_…`, `several_families_at_once_get_a_receipt_each` |
| Todo o nada, y el justificante se responde primero | `all_or_none_and_a_proof_gets_its_answer_first`, `two_people_marking_the_same_leave_one_receipt` |
| Una actividad pagada a mano figura como pagada | `of_an_activity_it_completes_the_signup_until_it_is_undone_…` |
| Deshacer deja el recibo anulado, sin reutilizar su número | `undoing_leaves_all_as_it_was_with_the_receipt_void_…` |
| Quien se va queda con lo que pagó | `whoever_leaves_stays_with_what_they_paid` |
| El archivo dice lo mismo, queda auditado y no ejecuta fórmulas | `the_file_has_the_same_and_it_is_audited_who_took_it` |
| Lo que pagan las familias cuenta solo; lo anulado no cuenta | `what_families_pay_counts_by_itself_…`, `a_voided_movement_stays_but_does_not_count` |
| Fuga, permisos y sin sesión | `only_whoever_handles_the_money_and_never_of_another_group` (en las dos), `IsolationAndSeedTest` |

**Comprobado (31 dic 2026):** batería entera, 848 pruebas y 0 fallos. Bruno sobre una base recién creada: recorridos 545, familia 568 y kraal
972 peticiones, todas bien; 257 de 257 operaciones con petición. Pruebas de los contratos en verde.

---

## 15 · Pedidos (parte 2, 31 dic 2026, solo el servidor)

El grupo abre un pedido con artículos, precios y tallas. Quien pide algo para un hijo debe un pago con el total; quien no pide, nada.
Decisiones S469 a S475.

**Dónde está.** En `treasury`: `OrderBook` (el único que escribe pedidos), `OrderRules` (qué vale y cuánto cuesta, sin base de datos),
`OrderStateMachine`, `OrderFormsJdbc` (tesorería) y `FamilyOrdersJdbc` (familia). El pago es uno más, de tipo `order`: justificante, recibo,
vencido y devolución salen de lo que ya había. **Migración:** `V5` de `treasury`. **Contrato:** 5 operaciones de la familia y 8 del kraal, y
los errores `order-form-changed`, `order-form-closed`, `order-exists`, `order-changed` y `order-not-editable`.

| Criterio | Prueba (`OrdersTest`) |
|---|---|
| Quien no pide no tiene pago; quien pide dos veces con el mismo id tiene uno | `only_whoever_orders_owes_and_it_is_paid_like_anything_else` |
| Dos tutores a la vez hacen un solo pedido | `two_guardians_at_once_place_one_order` |
| Se cambia hasta que se cierra o se envía el justificante | `an_order_changes_until_its_proof_is_sent`, `it_closes_by_itself_after_the_last_day` |
| Las unidades por talla coinciden, sin lo anulado | `handing_over_and_cancelling`, `closing_can_cancel_what_nobody_paid`; Bruno `journeys/18-the-group-hoodie` |
| Cambiar un precio no toca lo ya pedido | `changing_the_form_keeps_what_was_ordered`, `OrderRulesTest` |
| Quien deja el grupo no debe lo que no pagó | `whoever_leaves_the_group_no_longer_owes_what_they_ordered` |
| Fuga, permisos y sin sesión | `only_whoever_may_pay_orders_and_only_the_treasury_manages`, `IsolationAndSeedTest` |

**Comprobado (31 dic 2026):** batería entera, 832 pruebas y 0 fallos. Bruno sobre una base recién creada: recorridos 545, familia 568 y kraal
920 peticiones, todas bien; 250 de 250 operaciones con petición. Pruebas de los contratos en verde. En las webs solo se han añadido el tipo
`order` y sus textos: tipos y pruebas unitarias en verde (49, 215 y 327); las de navegador no se han repetido.

**Las pantallas**, hechas el mismo día: [app](progreso-app.md#dentro-de-la-app-parte-8-31-dic-2026) y [web del kraal](progreso-web-kraal.md).

---

## 15 · Entero o a plazos (parte 1, 31 dic 2026, solo el servidor)

Un cobro del grupo, con sus plazos: la familia paga el siguiente o todo lo que queda, con una transferencia, un justificante y un recibo.
Vale para las cuotas, que ya tenían plazos, y para las actividades, que los estrenan. Decisiones S462 a S468.

**Dónde está.** En `treasury`, `PaymentData` y `PaymentBook` (los pagos de un mismo justificante cambian juntos), `Receipts` y
`SignupInstalments` (el reparto de lo que queda de una actividad). En `activities`, los plazos de las condiciones y
`ActivityCharges.owedFrom`. **Migraciones:** `V4` de `treasury` y `V11` de `activities`. **Contrato:** ninguna operación nueva; campos nuevos en
las que había y el error `payments-left-changed`. **Eventos:** `payment-verified` y `payment-waived` dicen si la inscripción ya no debe nada.

| Criterio | Prueba (`InstalmentsTest`) |
|---|---|
| 195 € en 3 plazos de una vez: un justificante, una respuesta, un recibo | `a_fee_in_three_parts_paid_at_once_is_one_transfer_one_answer_and_one_receipt` |
| Un plazo y después el resto suman la cuota | `the_first_part_and_then_the_rest_add_up_to_the_fee` |
| Un justificante que no vale deja cada plazo como estaba | `a_proof_that_is_not_good_leaves_each_part_as_it_was` |
| Dos tutores a la vez no pagan dos veces | `two_guardians_at_once_one_a_part_and_the_other_all_only_the_first_counts` |
| Campamento de 290 € en dos plazos: completo cuando está todo pagado | `a_camp_in_two_parts_is_complete_when_all_of_it_is_paid`; Bruno `journeys/17-a-camp-in-parts` |
| Quien se inscribe tarde, y cambiar los plazos con gente inscrita | `whoever_signs_up_late_…`, `changing_the_parts_…`, `what_the_treasury_forgives_…`; `SignupInstalmentsTest` |
| Fuga, permisos y sin sesión | `only_whoever_can_pay_and_never_from_another_group`, `IsolationAndSeedTest` |

**Lo que encontraron las pruebas**

- Al quitar los plazos de una actividad, quien ya había pagado el primero dejaba de deber el resto. Corregido.
- Dos pruebas del 14 fallaban si se ejecutaban después del mediodía: la semilla se cargaba con la hora real y las pruebas van a las 12:00. Ahora
  se carga con la hora del principio del día. Solo era de las pruebas.

**Resultados (31 dic 2026).** Batería completa del backend: 815 pruebas; falló una de rendimiento (`FeesTest.many_members_at_once`, 6,3 s con
la máquina ocupada en otra cosa, máximo 5), que repetida sola tres veces tarda 1,6 s. Bruno: 1937 peticiones, 0 fallos, y todas las operaciones tienen
la suya. Webs: tipos y pruebas unitarias en verde; sus pantallas no cambian todavía.

---

## 14 · Derechos sobre los datos y baja (31 dic 2026, hecho el servidor)

Pantallas hechas: en la app, Familia > Tus datos y privacidad; en la web del kraal, Solicitudes > Bajas y borrado de datos, y tramitar una baja.

| Parte | Qué |
|---|---|
| 1 | Inventario de datos personales y la copia de mis datos |
| 2 | Eliminar la cuenta de mikraal |
| 3 | Pedir la baja o el borrado, responder, borrar, y los textos legales |

**Dónde está.** En `platform/personaldata`, los contratos que cumple cada módulo (`PersonalDataExporter`, `PersonalDataEraser`,
`WithdrawalEffect`) y los plazos (`Retention`). En `groups`, `DataExportsJdbc`, `DataExportDocument`, `RightsRequestsJdbc`,
`RightsRequestStateMachine`, `GroupsEraser` y `BlockedIdentities`. En `access`, `AccountDeletionJdbc` y `ConfiguredLegalTexts`.
`activities` y `treasury` llevan su exportador y su borrador. El inventario es `backend/personal-data.yaml`. Decisiones S445 a S458.

**Contrato:** 15 operaciones entre `groups.yaml` y `access.yaml`. **Migraciones:** `V6` de `access`, `V16` de `groups`, `V10` de
`activities` y `V3` de `treasury`. **Eventos:** seis (en el glosario). **Permisos:** ninguno nuevo; responde quien ya gestiona a las
familias (`manage_families`).

| Criterio | Prueba (`DataRightsTest` si no dice otra) |
|---|---|
| La descarga de Ana lleva lo de Lucía y Mario de todos los módulos y nada de otra familia | `the_copy_has_everything_of_the_family_and_nothing_of_anybody_else` (con una familia inventada que tiene algo en cada módulo) y `the_copy_of_the_seeded_family_has_its_documents_and_no_label_is_missing` (con Ana, Sofía y Carmen) |
| Sin «ver la ficha» no se recibe la ficha de salud | `without_the_right_to_see_the_record_it_is_not_in_the_copy_and_losing_it_closes_an_earlier_one` |
| Solo con la sesión de quien la pidió, y caduca | la primera; Bruno `family/17-your-data` |
| Sin cuenta no se entra, y la ficha sigue en el grupo | `whoever_deletes_their_account_cannot_sign_in_again_and_the_members_record_stays`; Bruno `journeys/13-your-data`, con el proveedor de verdad |
| Cuenta en dos grupos: avisa de los dos | `an_account_in_two_groups_is_told_that_it_affects_both` |
| Interrumpido a medias, sigue sin repetir | `if_it_stops_halfway_it_goes_on_without_repeating_what_was_done` |
| Una tabla sin declarar hace fallar la build | `PersonalDataInventoryTest` |
| Un borrado no deja nada de lo que se borra | `an_accepted_erasure_leaves_nothing_the_retention_does_not_keep`: recorre el inventario y busca a la persona en cada tabla |
| Fuga, permisos y sin sesión | `who_can_ask_and_who_can_answer`, `IsolationAndSeedTest`; Bruno, en las tres carpetas y en `journeys/14-isolation` |

**Lo que encontraron las pruebas**

- La copia no llevaba las autorizaciones de actividad firmadas. Ahora sí.
- Preparar la copia contaba como haber abierto la ficha de salud, y dejaba confirmar los datos sin mirarla. Ahora se audita aparte.
- Si la copia terminaba justo al eliminar la cuenta, quedaba un aviso para una cuenta que ya no existe.

**Resultados del cierre (31 dic 2026).** Batería completa del backend: 798 pruebas, 0 fallos y 0 saltadas. Webs: 571 pruebas (49 comunes, 203
de la app, 319 del kraal) y tipos en verde. Contratos: 8. `make up`, `make seed` y `make bruno` dos veces seguidas, todo en verde: 1913
peticiones, y las 237 operaciones tienen la suya. No se han repetido las pruebas de pantalla de las webs: el único cambio en ellas es un
texto de error en el catálogo del kraal.

**Pendiente (nada escondido en el código)**

- Las pantallas. Mientras tanto, la app no reconoce el destino `privacy` de los avisos y abre el inicio, y la web del kraal cuenta estas
  peticiones como «Otras gestiones», sin enlace.
- Los plazos y los textos legales son borradores (D6). Producción no arranca con ellos.
- El plazo de las copias de seguridad se fija con el alojamiento (D4).

**Qué revisar con más cuidado**

- S453: los plazos de conservación y qué se borra si se pide.
- S451: que pueda pedir la baja o el borrado un solo tutor con derecho a firmar. El otro lo ve la secretaría en la petición.
- S449: que ser el único tutor o la única coordinación avise, pero no impida eliminar la cuenta.

## 05 · Corrección: pedir un documento a varios (S422, 30 dic 2026)

Se pedía a todos los elegidos, también a quien ya lo había entregado. `DocumentReviewJdbc.request` se salta ahora a quien lo tiene
al día o en revisión: ni fila, ni evento, ni aviso, y la respuesta lo dice en `settledMemberIds`. Si no falta a nadie, no guarda
nada. `POST /v1/kraal/document-requests/options` da lo que se puede pedir a unas personas y a quién le falta. Qué es «hace falta»
está en un solo sitio, `DocumentData.Item.needed()`, que usan también las notificaciones.

El aviso ya se descartaba antes al salir si no hacía falta. Lo que fallaba era el registro de la petición, y lo que decía la web.

Pruebas: `DocumentsTest` (a varios, permisos, fuga y sin sesión) y Bruno `kraal/05-documents/74` a `79`.

## 13 · Pagos por transferencia (30 dic 2026, hecho)

Aquí, el servidor. Las pantallas están hechas: [progreso-app.md](progreso-app.md) y [progreso-web-kraal.md](progreso-web-kraal.md).

| Parte | Qué |
|---|---|
| 1 | Cuenta del grupo, pagos con su referencia, justificantes, verificar y rechazar, recibos y pago individual |
| 2 | Pago de una actividad con precio, qué pasa si cambia o se cancela, y devoluciones |
| 3 | Cuotas por plazos, descuento por hermanos, plan de quien entra, fuera de plazo, avisos, pendientes y resumen |

**Dónde está.** Módulo `treasury`: `PaymentBook` (todos los pasos de un pago), `PaymentStateMachine`, `FamilyPaymentsJdbc`,
`PaymentManagementJdbc`, `ProofFiles`, `Receipts`, `TreasurySettingsJdbc`, `FeesJdbc`, `FeeBook`, `FeeCalculator`, `PaymentPlansJdbc`,
`ActivityPayments` y `MemberFees` (consumidores de eventos) y `OverdueTask`. `treasury` consulta a `activities` (`ActivityCharges`) y a
`groups` (`BillableMembers`); `activities` solo escucha sus eventos (`SettledSignups`). Decisiones S428 a S441.

**Contrato:** `treasury.yaml`, 28 operaciones nuevas entre familia y kraal. **Migraciones:** `V2` de `treasury` y `V9` de `activities`.
**Eventos:** diez de `treasury` (en el glosario). **Permiso:** `manage_payments`. **Menú del kraal:** destino `payments`; mientras no
tenga pantalla, la web no lo enseña.

| Criterio | Prueba |
|---|---|
| Copiar el concepto da la referencia, sin espacios | El servidor la da sin espacios: `PaymentReferenceTest`. Copiarla es de la app |
| Una inscripción recién admitida no muestra pagos hasta confirmar el plan | `whoever_comes_in_sees_nothing_until_the_treasury_confirms_their_plan` |
| Un hermano nuevo recalcula solo los plazos futuros | `a_new_sibling_lowers_what_is_still_to_come_and_nothing_else` |
| Los plazos suman exactamente el total | `the_parts_always_add_up_to_the_total`, `a_fee_in_parts_is_asked_of_its_section_with_the_discount` |
| Veinte verificaciones a la vez, recibos sin repetir ni huecos | `twenty_at_once_do_not_repeat_nor_skip_a_receipt` |
| Recibir dos veces `inscripcion-aceptada` crea un solo pago | `signing_up_asks_for_the_price_once_and_paying_it_completes_the_signup` |
| Sin derecho de pagar no se ven importes ni justificantes | `only_whoever_can_pay_sees_it_and_only_their_own_proof` |
| Cancelar una actividad pagada no borra el pago | `cancelling_the_activity_leaves_each_payment_where_it_should`; Bruno `journeys/09-paid-activity` |
| Cambiar la cuenta: entrar otra vez, avisar y auditar | `changing_the_account_asks_to_sign_in_again_tells_everyone_and_is_audited`; Bruno `kraal/20-payments`, con el proveedor de verdad |
| Fuera de plazo, en la hora del grupo y una vez | `it_is_overdue_by_the_groups_clock_and_told_once_but_not_if_the_proof_was_sent` |
| Fuga, permisos y sin sesión | `nothing_of_a_group_is_seen_from_another`, `an_event_of_another_group_changes_nothing`, `only_the_treasury_and_the_group_coordination_handle_the_money`; Bruno, en las tres carpetas |

**Lo que encontró Bruno y no las pruebas:** se podía aceptar un justificante ya rechazado si había otro en revisión, y una actividad con
precio y sin fecha límite no llegaba a pedir el pago. Corregidos, cada uno con su prueba.

**Resultados del cierre (30 dic 2026).** Batería completa del backend: 774 pruebas, 0 fallos y 0 saltadas. Webs: 533 pruebas (49 comunes, 187 de la
app y 297 del kraal) y comprobación de tipos en verde. `make bruno` dos veces seguidas en verde (1801 peticiones y 4299 comprobaciones en
cada pasada) y `make bruno-coverage`: 218 de 218 operaciones con petición.

**Añadido para las pantallas: cálculo previo de una cuota (S441).** `POST /v1/kraal/fees/preview` dice a cuántos se pediría y cuánto
pagaría cada uno, sin guardar nada. Usa el mismo cálculo que crear la cuota. Pruebas en `FeesTest` y `PaymentsTest` (permisos, fuga y sin
sesión) y Bruno `kraal/20-payments/102` a `105`. Con el módulo `app` (516 pruebas), `FeesTest.many_members_at_once` falló una vez con la
máquina cargada y pasó al repetirlo. `make bruno` dos veces seguidas en verde y `make bruno-coverage`: 219 de 219 operaciones.

**Pendiente (nada escondido en el código)**

- La familia todavía no ve si se le devolvió el dinero (S440).
- Pago parcial, avisar a la tesorería de cada justificante y recibos en otros idiomas: no se construyen ahora (S430, S432, S439).

**Qué revisar con más cuidado**

- S428: que la secretaría no vea los pagos.
- S433: que perdonar el pago deje la inscripción completa.
- S437: el descuento baja con un hermano nuevo y no sube si uno se va.

## 12 · Calendario y actividades (30 dic 2026, hecho)

Solo el servidor. Las pantallas de la app y de la web, y los próximos eventos en el inicio del kraal, quedan para cuando se decidan.

| Parte | Qué |
|---|---|
| 1 | Actividades con sus estados, calendario de la familia y enlace ICS, autorización firmada, plazas, fecha límite, lista de espera, cancelar e inscribir en el momento |
| 2 | Avisos de actividad nueva, cambiada, cancelada, plaza ofrecida y firma en el momento, recordatorio de la coordinación y pendientes en el inicio de la familia |

**Dónde está.** Módulo `activities`: `ActivitiesJdbc` (preparar, publicar, cambiar, cancelar y el calendario), `CalendarLinksJdbc`,
`SignupData` (lecturas) y `SignupBook` (pasos de una inscripción), `ActivityNews` (qué se dice), `ActivityRelevance` (si sigue siendo
verdad al salir y si puede esperar a la mañana), `ActivityRemindersJdbc` y `ActivitiesPendingProvider`. La firma es de `groups`
(`ActivityAuthorizations`), llamada de forma síncrona. Decisiones S395 a S415 y S423.

**Contrato:** `activities.yaml` (familia: calendario, actividad, enlace, autorización, inscripción, espera y cancelar; kraal: actividades,
inscritos, ofrecer plaza y recordar) y tres clases de pendiente nuevas en el inicio. **Migraciones:** `V6` a `V8` de `activities`.
**Eventos:** `activity-published`, `-changed`, `-cancelled`, `signup-accepted` y `signup-cancelled`. **Permisos:** `manage_activities`,
`view_activities`, `follow_activities` y `sign_up_on_the_spot`.

| Criterio | Prueba |
|---|---|
| Inscribir a dos hijos en una salida gratuita lleva menos de un minuto | Una firma y una petición: `two_siblings_are_signed_up_by_signing_once`; Bruno `family/15-activity-signups`. El tiempo con una persona se mide cuando haya pantalla |
| Dos familias aceptan a la vez la última plaza | `of_two_families_at_once_for_the_last_place_one_gets_in_and_the_other_can_wait` |
| Pasada la fecha límite en la hora del grupo, se rechaza | `past_the_last_day_of_the_groups_clock_the_server_refuses_it`, `the_days_to_sign_up_go_by_the_clock_of_the_group` |
| Un tutor sin derecho de firmar ve la actividad y quién puede inscribir | `a_guardian_without_the_right_to_sign_sees_it_and_who_can`, `only_who_can_sign_for_them_signs_them_up` |
| Una plaza ofrecida y no aceptada a tiempo pasa a la siguiente persona | `by_order_of_arrival_a_free_place_is_offered_to_the_next_and_if_nobody_accepts_to_the_one_after`, `an_offered_place_is_told_only_to_whoever_it_is_for_and_then_to_the_next`; Bruno `journeys/11-waiting-list` |
| Cancelar libera la plaza y anula el pago no realizado | `cancelling_frees_the_place_and_says_so_to_whoever_charges`. El evento sale; el pago lo anula el 13 |
| Un consejo no aparece en la API de familias ni en el ICS | `a_council_never_reaches_a_family`, `the_link_shows_what_its_owner_can_see_when_it_is_opened`; tampoco se avisa: `what_takes_no_signups_is_only_in_the_calendar_and_a_council_is_never_told` |
| Anular el enlace ICS lo deja sin servicio de inmediato | `revoking_the_link_or_changing_it_stops_the_one_before_at_once` |
| Si la firma falla, no hay inscripción | `if_the_signature_fails_nobody_is_signed_up` |
| Cambiar fecha, lugar o precio avisa; si cambia lo autorizado, se firma otra vez | `a_change_of_date_place_or_price_is_told_to_the_families_with_somebody_in_it`, `if_what_was_authorized_changes_it_is_signed_again_and_the_place_is_kept` |
| «Recordar a 3 familias» | `the_kraal_reminds_once_a_day_the_families_that_have_to_sign`, `two_people_reminding_at_once_remind_each_family_once`; Bruno `kraal/19-activity-signups` |
| Ficha de salud, solo para quien puede abrirla | `the_kraal_sees_first_who_lacks_something_and_only_its_members` |
| Fuga entre grupos, permisos y sin sesión | `neither_a_family_nor_nobody_nor_another_group`, `only_whoever_manages_the_activity_reminds_and_while_there_is_time`, `IsolationAndSeedTest`; Bruno, en las cuatro carpetas |
| Los avisos no dicen qué actividad, ni dónde, ni quién | `NotificationTemplatesTest`, `a_new_activity_is_told_once_to_the_families_it_calls_without_saying_which_one`; Bruno `journeys/11-waiting-list` |

**Lo que pedían las pantallas (S423, 30 dic 2026).** Solo se añade, sin cambiar nada de lo que había:

| Para | Qué | Prueba |
|---|---|---|
| Calendario de la familia | `signUp` (si está abierto y hasta cuándo), `authorization` y `canSignUp` de cada hijo | `ActivitySignupsTest`, `ActivityFlowTest`; Bruno `family/14-activities/06` |
| Inscritos del kraal | `toSign`: con plaza y sin firma, sin contar el pago | `ActivitySignupsTest`; Bruno `kraal/19-activity-signups` |
| Crear y editar | `POST /v1/kraal/activities/authorization-preview`: el texto de lo que aún no se ha guardado y cuántas firmas dejarían de valer | `whoever_prepares_one_reads_the_authorization_before_saving_it`, `what_the_authorization_says_has_the_same_limits_before_saving_it`; Bruno `kraal/18-activities` |
| Inscribir en el momento | `GET /v1/kraal/activities/{id}/signup-candidates`: a quién puede inscribir quien mira | `a_scouter_chooses_among_theirs_who_are_not_in_it_yet`; Bruno `kraal/19-activity-signups` |

Con esto, `make test`: 742 pruebas del backend, 0 fallos y 0 saltadas. `make bruno` dos veces seguidas en verde (1643 peticiones, 863
pruebas y 3126 comprobaciones en cada pasada) y `make bruno-coverage`: 190 de 190 operaciones con petición.

**Resultados del cierre del servidor (30 dic 2026).** `make test`: 737 pruebas del backend, 0 fallos y 0 saltadas. Webs: 451 pruebas (48 comunes, 159 de la app
y 244 del kraal) y comprobación de tipos en verde. `make bruno` dos veces seguidas en verde (1627 peticiones, 854 pruebas y 3095 comprobaciones en cada pasada) y `make bruno-coverage`: 187 de
187 operaciones con petición. La primera pasada encontró cinco peticiones de `kraal/17-workspace` y una de `journeys/16-both-webs` que
esperaban el menú del kraal sin «actividades», el destino que añadió la parte 1; se pusieron al día.

**Pendiente (nada escondido en el código)**

- **13:** pago de una actividad con precio (hasta entonces, esas inscripciones no llegan a «completas»), su recordatorio, lo que ve
  tesorería y qué se dice del dinero al cancelar.
- **Textos legales:** la plantilla de autorización es una muestra marcada «BORRADOR» (D6).
- **Pantallas:** app (calendario, actividad, inscribir, lista de espera) y web (actividades, inscritos). El inicio de la app ya recibe las
  tres clases nuevas de pendiente; mientras no haya pantalla, salen como «Algo pendiente · Actualiza la app para verlo».

**Qué revisar con más cuidado**

- S402 y S396: qué cambios obligan a firmar otra vez, y que la plaza se conserva mientras tanto.
- S413: los únicos avisos que pueden sonar de noche.
- S407: el kraal no puede cancelar la inscripción de nadie.

## 03 · La ficha del kraal, sin correos ni motivos de custodia para quien no los gestiona (29 dic 2026, hecha)

`GET /v1/kraal/members/{id}` daba a cualquiera que abriese la ficha, también a monitores y a la coordinación de una sección, los
correos de las invitaciones y el motivo de cada cambio de derechos, que puede hablar de custodia. La web no los enseñaba, pero
llegaban al navegador (S385).

| Quién | `invitations` | `rightsHistory` | Permiso |
|---|---|---|---|
| Coordinación de grupo | Sí | Sí | `manage_families` en el grupo y `manage_rights` en el educando |
| Secretaría | Sí | No | `manage_families` en el grupo |
| Coordinación de sección y monitores | No | No | — |

- Lo decide el módulo (`RosterJdbc`), con los permisos que ya existían para invitar y para cambiar derechos, en una sola consulta a
  OpenFGA. A quien no le toca, el campo no le llega: ni vacío ni con un aviso.
- En el contrato los dos campos dejan de ser obligatorios. La web del kraal se despliega a la vez, así que no hace falta otra versión.
- Nadie pierde lo que necesita: los tutores, lo que puede hacer cada uno y si tienen cuenta siguen llegando a todos.
- Prueba: `the_record_gives_the_addresses_and_the_custody_reasons_only_to_whoever_manages_them`, que incluye otro grupo. Bruno:
  `kraal/03-roster/17`, `36`, `38` y `39`.

## Acceso: páginas del proveedor (28 dic 2026)

El backend no cambia: sigue hablando OIDC estándar. Lo nuevo vive en `infra/local/keycloak/extension`, que Gradle compila como
`:keycloak-extension` (S240 a S250). Detalle en [su README](../infra/local/keycloak/README.md) y en
[progreso-app.md](progreso-app.md).

- `ProviderPagesTest` (18 pruebas): la misma página con y sin cuenta, los límites, los enlaces caducados, usados o abiertos en otro
  navegador, el segundo factor al recuperar, el bloqueo, los idiomas y que Keycloak no escriba correos, enlaces ni contraseñas.
- `:keycloak-extension:test`: versión de Keycloak igual en los tres sitios, clases que existen, ningún color a mano, ningún texto
  en inglés y el límite de correos.
- El Keycloak de las pruebas (`LocalKeycloak`) lleva la misma extensión que el de `make up`.

## 02 · Un grupo activo por web (28 dic 2026, hecha)

Quien es familia en un grupo y scouter en otro ya puede tener abiertas las dos webs en el mismo navegador, cada una en su
grupo (S212). La ruta y la respuesta no cambian: `PUT /v1/session/context` y `activeGroupId`.

- `Sessions.resolve` y `Sessions.setGroup` reciben la web. La saben por la cookie con la que se ha entrado
  (`SessionCookieFilter`), **nunca por un parámetro de la petición**. Con `Bearer` no hay web y vale el grupo de `access.session`.
- Tabla `access.session_web_group` (`V5__active_group_per_web.sql`), con RLS forzado por cuenta, como `access.session`: es de
  donde sale el grupo, así que se lee antes de tenerlo. Está en `backend/tables-without-group.yaml` con su motivo.
- Se borra con la sesión. No se copia el grupo que hubiera elegido: se elige una vez más.

| Qué se comprueba | Prueba |
|---|---|
| Cambiar en una web no cambia en la otra, con Keycloak real | `WebSessionTest.changing_group_in_one_web_does_not_change_it_in_the_other_of_the_same_browser` y Bruno `journeys/16-both-webs` |
| Cada web y el `Bearer`, el suyo | `SessionAndContextTest.each_web_and_the_token_have_their_own_group` |
| Permisos: solo en una sesión propia y abierta, y en un grupo donde se está | `SessionAndContextTest.in_a_web_too_only_ones_own_session_open_and_in_a_group_one_is_in` |
| Fuga: solo lo ve su cuenta, ni siquiera ese grupo | `IsolationAndSeedTest.the_active_group_of_each_web_is_visible_only_to_its_account_not_even_to_that_group` |

`make load` pasa (ms): lecturas p50 143, p95 310, p99 396; escrituras 193, 396 y 527. Entra con `Bearer`: no mide la cookie.

---

## 02 · Sesión del navegador (28 dic 2026, hecha)

La app entra en las páginas del proveedor y vuelve con la sesión en una cookie. Contrato en `contracts/openapi/access.yaml`:

| Operación | Ruta |
|---|---|
| En qué paso está este navegador | `GET /v1/session` |
| Empezar a entrar o a crear la cuenta | `POST /v1/session/sign-in` |
| Vuelta del proveedor | `GET /v1/session/callback` |
| Cerrar esta sesión, aquí y en el proveedor | `DELETE /v1/session` |

**Dónde está.** `access` tiene la interfaz `WebSessions` y, dentro, `OidcWebSessions` (el recorrido), `HttpOidcClient` (OIDC
estándar, nada propio de Keycloak), `WebSessionStore` y `SignInAttempts` (tablas nuevas, `V3__web_sessions.sql`).
`app/security/SessionCookieFilter` cambia la cookie por su token **antes** de validarlo, así que hay un solo camino: firma,
sesión cerrada y segundo paso se miran igual que con `Bearer`. `Webs` lee qué webs hay: la de familias y, desde el 28 de diciembre, la del kraal.
`platform/encryption/OpaqueSecret` cifra con una clave que solo tiene el navegador (S189).

| Qué se comprueba, con un Keycloak y un Mailpit reales en contenedores | Prueba de `WebSessionTest` |
|---|---|
| Registro completo, correo de Mailpit, «Tus datos» y vuelta al grupo | `a_new_person_signs_up_…`, `if_the_app_is_closed_halfway_…` |
| Identificador opaco, distinto en cada entrada; el puesto de antemano no vale | `the_browser_only_gets_an_opaque_identifier_…` |
| `state`, `nonce`, PKCE y emisor que no cuadran; código e intento usados dos veces; intento caducado | `a_state_that_is_not_…`, `a_nonce_or_a_code_verifier_…`, `a_code_works_once_…`, `an_attempt_expires_…` |
| Sin redirecciones abiertas | `the_way_back_is_only_ever_a_path_of_the_web` |
| CSRF, y cookie con `Bearer` a la vez | `with_the_cookie_only_its_own_web_…`, `a_cookie_and_a_token_at_once_…` |
| Cookie inventada, caducada y cerrada; cerrar aquí, todas y con el proveedor caído | `a_made_up_an_expired_…`, `closing_this_session_…`, `closing_all_sessions_…`, `if_the_provider_does_not_answer_…`, `if_closing_all_did_not_reach_…` |
| 16 peticiones a la vez con el token caducado: una renovación y ninguna pierde la sesión | `many_requests_at_once_…`; cerrar mientras se renueva: `closing_while_it_is_being_renewed_…` |
| Una cuenta no ve la sesión de otra; fuga entre grupos | `each_session_is_its_accounts_…` |
| Sin segundo paso no se llega a `/v1/kraal` tampoco con cookie | `without_second_factor_…` |
| Ni tokens, ni correos, ni identificadores en registros, base de datos o direcciones | `neither_the_log_nor_the_database_…` |
| Limpieza de lo caducado | `what_has_expired_is_deleted_…` |

Además, `OpaqueSecretTest` y una prueba nueva del realm en `SeedAndKeycloakTest`. Ninguna prueba de arquitectura se ha tocado.

**Bruno.** Las cuatro operaciones en `family/02-account` y `kraal/02-account`, y el recorrido `journeys/15-browser-session`,
que entra por el formulario de Keycloak. `make bruno` ya no guarda cookies por su cuenta: van escritas en cada petición.

**Qué revisar con más cuidado:** `SessionCookieFilter` (qué cookie vale en cada ruta), `OidcWebSessions.accessToken` (la
renovación) y `HttpOidcClient` (la validación del token de identidad).

**Configuración de producción:** `mikraal.web-session.webs` y, por web, `origin`, `landing`, `client-id` y `client-secret`;
más las direcciones de autorización, tokens y revocación. Sin ellas el backend arranca y no deja entrar con cookie. Además,
`idle-minutes`, `max-hours` y `sign-in-minutes` de cada web (sin ellas no arranca), y la administración del proveedor, que hace
falta para cerrar sesión (S211).

**Resultados** (tras fusionar la rama): `make test`, 594 pruebas del backend en 67 clases, 0 fallos. `make bruno`, dos veces
seguidas en verde con las mismas cifras: familia 401 peticiones y 820 comprobaciones, kraal 607 y 1178, recorridos 370 y 632.
`make bruno-coverage`: 163 de 163, 1378 peticiones.

`make load`, en la misma máquina, antes y después (ms). La prueba entra con `Bearer`: dice que ese camino no se ha
encarecido. **No mide la cookie**, que añade una consulta a la base de datos por petición.

| | p50 | p95 | p99 | máx. |
|---|---|---|---|---|
| Lecturas, antes | 164 | 333 | 429 | 639 |
| Lecturas, después | 163 | 327 | 406 | 647 |
| Escrituras, antes | 223 | 397 | 508 | 763 |
| Escrituras, después | 219 | 402 | 494 | 762 |

**Duración:** la decidió el usuario después (S192). Está en la sección siguiente.

Supuestos S189 a S199 y S207.

---

## 01, 02 y 05 · Lo que pedían las pantallas aprobadas (28 dic 2026, hecha)

Cuatro cosas: el espacio de trabajo del kraal (S200), el estado de los documentos en la lista de hijos, el contrato mal escrito
(S203) y cuánto dura la sesión (S192), con la web del kraal como segunda web en local (S191).

### Espacio de trabajo: `GET /v1/kraal/workspace`

- Cada área declara su destino con un bean `Destination` (`platform/navigation`), junto a la operación que lo sirve. La `Entry`
  que lleva es **la misma** que protege la lista, no una copia. Un área nueva entra sin tocar las demás.
- `KraalWorkspaceJdbc` reúne los destinos y pregunta a OpenFGA una sola vez. El BFF solo compone.
- Actividades y Pagos no se ofrecen: no hay ningún destino declarado.

| Qué se comprueba (`KraalWorkspaceTest`) | Prueba |
|---|---|
| Cada destino sale si, y solo si, su lista responde 200. Todos los cargos de la semilla | `each_position_is_offered_exactly_what_its_lists_let_in` |
| Lo mismo en un grupo recién creado, sin educandos | `also_in_a_group_that_has_just_started_without_members` |
| Fuga: un cargo en otro grupo no abre nada en este | `a_position_in_another_group_opens_nothing_in_this_one` |
| Cargo, sección, zona horaria (Canarias) y ronda; sin ronda abierta, falta | `it_says_the_group_…`, `without_an_open_round_…` |
| Cargo terminado, familia, sin segundo paso, sin grupo y sin sesión | `a_position_that_has_ended_…`, `families_people_without_…` |
| Un solo viaje a OpenFGA | `everything_is_asked_in_a_single_trip` |

### Estado de los documentos: `documents` en `GET /v1/family/children`

Tres números por hijo: `upToDate`, `total` y `yours` (los que tocan a quien mira). La regla de a quién le toca es
`DocumentData.Item.familyTurn()`, y la usan el inicio y esta lista. Una lectura para los documentos de todos los hijos y una pregunta de permisos;
lo que ya hacía la lista (nombre, sección y derechos) sigue yendo hijo a hijo. En
`FamilyHomeTest`: `each_child_says_the_same_as_their_documents_and_the_home_at_every_step` compara los tres sitios en cada paso
(entregar, rechazar, aprobar, firmar, pedir otro y caducar); además, derechos, derecho retirado, fallo del cálculo y fuga.

### Duración de la sesión

| | Sin uso | Desde que se entra | Al entrar |
|---|---|---|---|
| Familias | 30 días | 30 días | Pide la contraseña si hace más de 30 minutos que se escribió |
| Kraal | 2 horas | 10 horas | Pide siempre contraseña y segundo paso |

- La aplica `OidcWebSessions`, por web. El proveedor guarda 31 días para no acabar antes que el backend.
- **Precisión:** cuenta toda petición con la cookie y se apunta una vez por minuto; la sesión puede acabar hasta un minuto
  antes, nunca después.
- Contra Keycloak de verdad: quien acaba de entrar en la app de familias tiene que volver a escribir contraseña y código para
  el kraal; si alguien quita `prompt` o `max_age` de la dirección, `auth_time` lo delata y no se abre la sesión.
- Pruebas en `WebSessionTest`, `WebSessionLimitsTest`, `HttpOidcClientTest` y `SeedAndKeycloakTest`. Migración
  `access/V4__web_session_limits.sql`. Bruno: `journeys/16-both-webs`.

### Contrato (S203)

`summary` es una referencia y 43 descripciones están enteras. `contracts/tools/written.mjs` lo comprueba al generar: con el
contrato anterior señala 44 fallos. Comparado antes y después, no cambia nada más.

**Qué revisar con más cuidado:** `OidcWebSessions.finish` y `close`; el cambio en quién abre la bandeja de cambios (S214); y
`SessionCookieFilter` con las dos cookies a la vez (S216).

**Resultados** (tras fusionar la rama): `make test`, 623 pruebas del backend en 70 clases, 0 fallos; contratos 8 de 8.
`make bruno`, dos veces seguidas en verde con las mismas cifras: familia 403 peticiones y 823 comprobaciones, kraal 627 y 1204,
recorridos 387 y 653. `make bruno-coverage`: 164 de 164. Web: unitarias 47 y 73, `e2e:real` 10 de 10, `e2e:kraal` 91 de 91.
La primera pasada de `make test` dio 4 fallos en `NoticesTest`: las familias de las pruebas nuevas entraban en la tropa, y sus
avisos ya no cabían en una pasada de envío (200 entregas por grupo). Las pruebas nuevas usan ahora la manada. `NoticesTest`
sigue teniendo ese límite: quien añada familias a la tropa en otra prueba puede volver a encontrárselo.

`make load` pasa (ms): lecturas p50 155, p95 310, p99 388; escrituras 210, 374 y 455; inicio, p95 302. No mide la lista de
hijos ni la cookie.

Supuestos S208 a S217.

---

## Fusión con la PWA y Web Push (28 dic 2026, hecha)

Se ha fusionado `claude/gracious-darwin-18owf9`, la app de familias como PWA. En lo que toca a la app manda esa rama. No
se ha perdido ningún supuesto ni decisión. `Mikraal-App` lleva solo la versión en contratos, backend, pruebas y Bruno.

**Dispositivos.** `PUT /v1/family/devices/{id}` recibe la suscripción del navegador (`endpoint`, `keys.p256dh`,
`keys.auth`) en vez de plataforma y token. Migración `activities/V5__web_push_subscriptions.sql`, que borra los registros
anteriores porque no hay forma de convertirlos. Se mantiene: es de la cuenta, el endpoint es de la última cuenta que lo
registró, diez por cuenta y baja automática con 404 o 410.

**Direcciones permitidas.** `PushEndpoints`: `https`, lista cerrada de servicios, sin puerto, usuario ni fragmento, y
escrita como la escribe un navegador. Se mira al registrar y antes de enviar. No se siguen redirecciones.

**Envío real.** `WebPushChannel` cifra (`WebPushEncryption`) y firma (`Vapid`) sin librerías nuevas. Fuera de `local` se
activa con `mikraal.push.vapid.public-key`, `private-key` y `subject`; sin ellas el push falla, avisa y el correo sale.
Si un push se da por perdido, lo que no se puede silenciar sale por correo aunque se eligiera solo push (S184).

| Qué se comprueba | Prueba |
|---|---|
| Direcciones internas, parecidas o mal escritas, rechazadas | `PushEndpointsTest`, `NoticesTest`, Bruno `family/12-notices/23` |
| Ejemplo del RFC 8291 byte a byte; un navegador simulado lo abre y otro no | `WebPushChannelTest` |
| Firma VAPID, 404 y 410, redirecciones no seguidas, errores sin datos | `WebPushChannelTest` |
| Cambio de manos, tope, renovación, correo si el push se pierde | `NoticesTest` |
| Ni el endpoint ni las claves en los registros | `LogWithoutPersonalDataTest` |

**Sin probar contra el servicio real:** Web Push solo se ha probado contra un servidor simulado, nunca contra Google,
Mozilla, Apple ni Microsoft (S182). Faltan las claves VAPID y verificar la lista de servicios (S183).

**Enlaces:** los de las invitaciones y de los grupos ya abren la app (S185, resuelto el 29 dic 2026).

**Resultados (28 dic 2026):** backend 536 pruebas, sin fallos ni saltadas; contratos 7 y herramientas de Bruno 4; `make up`
y `make seed` bien; `make bruno` dos veces seguidas, 354 peticiones y 607 comprobaciones cada una; cobertura 155 de 155
operaciones. App: 26 unitarias, compilación y 272 pruebas en Chromium, sin cambiar ninguna captura. WebKit, sin ejecutar: la
red bloquea `cdn.playwright.dev`. No se pasó `make load`: nada de esto toca lo que mide.

Pruebas existentes que cambiaron: las que registraban un token registran ahora una suscripción, y la de datos incorrectos
mira los campos nuevos. Ninguna comprobación se ha relajado.

Supuestos S181 a S185. Qué revisar con más cuidado: `PushEndpoints`, `NotificationsJdbc` (cuándo pasa a correo) y la
migración V5.

## Paso de todo el código a inglés (hecho)

Pedido el 19 dic 2026, durante el 04: todo el código en inglés, también 00–03. Los nombres salen de
[glosario.md](glosario.md). Las migraciones se editaron en su sitio (no hay ninguna base de datos fuera de local y
de las pruebas): quien tenga un entorno anterior lo borra con `docker compose -f infra/local/compose.yml down -v`
(los volúmenes cambiaron de nombre: `mikraal_datos-*` ya no se usan y se pueden borrar).

| Fase | Qué | Estado |
|---|---|---|
| 1 | Directorios, módulos de Gradle y paquetes Java (`platform`, `modules/access`, `groups`, `treasury`, `activities`, `internal`, `bff/family`, `common`) | Hecho |
| 2 | Esquemas, roles, tablas y columnas de PostgreSQL | Hecho |
| 3 | Clases, métodos, campos y variables de Java | Hecho |
| 4 | API: rutas, campos JSON, contratos OpenAPI, códigos de error y eventos | Hecho |
| 5 | Modelo de OpenFGA y derechos | Hecho (CLI de OpenFGA: 6 pruebas, 58 comprobaciones) |
| 6 | Infraestructura local, semilla, Keycloak, Makefile y CI | Hecho |
| 7 | Bruno y sus herramientas | Hecho |
| 8 | Comentarios, nombres de pruebas y mensajes de registro | Hecho |
| 9 | Verificación desde cero y docs | Hecho, ver abajo |

Verificación (19 dic 2026), con el entorno recreado desde cero (volúmenes borrados, `make up`, `make seed`):

- `make bruno`, dos veces seguidas con el mismo resultado y los mismos números que antes del cambio: family 50
  peticiones y 122 asserts, kraal 60 y 139, journeys 96 y 181.
- `make test`: contratos 7/7, herramientas de Bruno 4/4; backend en verde salvo dos pruebas que dependen del 04
  a medias: `ContractsTest` (las operaciones del 04 están en el contrato y aún no tienen controlador en el BFF) e
  `IsolationAndSeedTest` (las tablas nuevas del 04 no tienen todavía filas en la semilla para probar la fuga).
  Se cierran con el 04; no se ha relajado ninguna prueba.
- `make bruno-coverage`: 35/55; las 20 que faltan son las operaciones del 04.

Qué sigue en español a propósito: `docs/`, los textos de los correos y los valores de los catálogos de idioma, y
los datos sintéticos de la semilla (nombres de personas y grupos). Los paquetes de `docs/paquetes/` conservan los
nombres en español con los que se escribieron; al programar se traducen con el glosario. Las secciones de abajo
(00 a 03) describen lo hecho con los nombres de entonces: el glosario da su equivalente.

---|---|---|
| 1 | Directorios, módulos de Gradle y paquetes Java (`platform`, `modules/access`, `groups`, `treasury`, `activities`, `internal`, `bff/family`, `common`) | Pendiente |
| 2 | Esquemas, roles, tablas y columnas de PostgreSQL | Pendiente |
| 3 | Clases, métodos, campos y variables de Java | Pendiente |
| 4 | API: rutas, campos JSON, contratos OpenAPI, códigos de error y eventos | Pendiente |
| 5 | Modelo de OpenFGA y derechos | Pendiente |
| 6 | Infraestructura local, semilla, Keycloak, Makefile y CI | Pendiente |
| 7 | Bruno y sus herramientas | Pendiente |
| 8 | Comentarios, nombres de pruebas y mensajes de registro | Pendiente |
| 9 | `make test`, `make bruno` (dos veces) y `make bruno-coverage` desde cero; CLAUDE.md y docs con los nombres nuevos | Pendiente |

---

## 11 · Avisos, tablón y notificaciones

El paquete marca 3 sesiones. Se parte en tres, cada una cerrada con `make test`, `make bruno` dos veces y
`make bruno-coverage` en verde:

| Parte | Qué | Estado |
|---|---|---|
| 1 | Puerto y cola de notificaciones con reintentos (push y correo, con adaptadores locales), avisos de un scouter a su sección, lectura en la app, totales para el kraal, dispositivos y su baja, prueba de todas las plantillas | Hecha |
| 2 | Notificaciones automáticas a partir de los eventos, preferencias por tipo y canal, agrupación, horas de silencio, recordatorios y purga | Hecha |
| 3 | Tablón y anuncios, confirmación de lectura, adjuntos, cuenta de correo del grupo (Google y Microsoft) y avisos en el inicio de la familia | Hecha |

Dónde va cada cosa que dejaron los paquetes anteriores:

| Pendiente | Parte |
|---|---|
| S52, textos del correo a quien solicita, a catálogo (y el de la invitación, S34) | 1, hecho |
| S52, envío de ese correo por el puerto; avisar de una solicitud o documento resuelto (05) | 2 |
| Documento pedido o por caducar (05) | 2 |
| Texto nuevo que pide firma (06) | 2 |
| Cambio urgente en la ficha de salud, a la coordinación (07) | 2 |
| S88, fecha de nacimiento fuera de la sección, a la coordinación | 2 |
| S96, periodo de actualización abierto y recordatorios automáticos | 2 |
| S118 y S145, renovación abierta **con la fecha límite vigente, no la del evento**; S144, recordatorio de renovación | 2 |
| S37, mayoría de edad; `groups.person-withdrawn.v1` y `groups.member-section-changed.v1` (10) | 2 |
| S34, enlace web universal de la invitación | Depende del dominio (infraestructura): fuera del 11 |
| S40, subir archivos desde el kraal (adjuntos de anuncios) | 3, hecho; el documento de custodia sigue pendiente |

### 11 · parte 1: avisos, cola y dispositivos (hecha)

**Avisos** (`NoticesJdbc`, interfaz `Notices`). Un scouter ve a cuántas familias llegaría (`notice-audiences`), envía y
sigue el aviso en totales. Los destinatarios salen de `groups` (`NoticeAudiences`, la misma consulta que ya usaban los
recordatorios de renovación) y se guardan al enviar, una fila por cuenta con los educandos por los que lo recibe. La
familia los lee por páginas de 50, con filtro por hijo y recuento de sin leer.

**Cola** (`NotificationsJdbc`, interfaz `NotificationQueue`). La notificación se apunta en la misma transacción que su
causa: una por cuenta y `dedup_key`, con una fila por canal en `notification_delivery` y sus propios reintentos (10 s, 40 s,
3 min, 11 min, 43 min y cada hora, ocho intentos). La fila se bloquea mientras sale, así que dos instancias no envían la
misma. Un canal que falla descansa el resto de la pasada de ese grupo y no para al otro. Antes de enviar se comprueba otra
vez el derecho. Las plantillas (`Template`) solo admiten los campos `group` y `section`. Tarea cada 2 s
(`mikraal.activities.notifications.interval-ms`; 0 la para).

**Dispositivos** (`DevicesJdbc`). Tabla `device` protegida por cuenta (RLS) y `device_token_owner` (solo un hash y dos ids,
sin RLS, declarada en `tables-without-group.yaml`) para saber de quién es ahora cada token. Se borran cuando el servicio de
push dice que ya no existen, al quitarlos desde la app y al cerrar todas las sesiones.

**Contrato:** `activities.yaml` 0.2.0 (9 operaciones), `GET /v1/dev/pushes` en `dev.yaml`, error `notice-without-recipients`.
**Eventos:** `activities.notice-sent.v1` y `access.sessions-closed.v1`. **Migración:** `V2__notices_notifications_and_devices.sql`.
**OpenFGA:** `send_notices` y `view_notices` en `section` (13 pruebas y 130 comprobaciones con la CLI). **Semilla:** un aviso
ya enviado en cada grupo.

| Criterio | Prueba (`NoticesTest` si no se dice otra) |
|---|---|
| Un aviso a tropa llega a los tutores de tropa con ese derecho, y a nadie más | `a_notice_reaches_exactly_the_accounts_with_the_right_in_that_section` (contra una consulta independiente), `with_two_children_in_the_section_it_arrives_once_and_says_whom_it_is_about`, `without_the_right_nothing_waiting_is_delivered_and_what_was_received_is_no_longer_shown`; Bruno `journeys/12-notice-to-a-section` |
| Un scouter de manada no puede enviar a tropa | `only_a_scouter_of_that_section_can_send_to_it` (Carmen, de la manada de Drago, a su tropa); Bruno `kraal/14-notices` |
| Reintentar un envío no lo duplica | `sending_again_with_the_same_id_changes_nothing_and_with_another_text_is_a_conflict` (8 a la vez), `two_instances_sending_at_once_do_not_repeat_it`, `a_phone_that_fails_is_retried_without_repeating_the_one_that_worked_nor_stopping_the_email`, `when_every_retry_fails_it_is_given_up_and_counted_as_not_delivered` |
| Una prueba recorre todas las plantillas y falla con salud, importe o motivo | `NotificationTemplatesTest` (todos los catálogos de textos del servidor, en todos los idiomas; uno nuevo falla hasta que se revisa, y hay casos que demuestran que la prueba detecta), `TemplateTest`, `neither_push_nor_email_nor_the_event_carry_the_text_the_sender_or_the_child` |
| Con las notificaciones denegadas, todo se consulta en la app | `without_any_phone_it_goes_by_email_and_is_read_in_the_app` |
| Los dispositivos que ya no existen se dan de baja solos | `a_phone_the_push_service_no_longer_knows_is_deleted_and_not_tried_again`, `closing_every_session_removes_that_accounts_phones_and_nobody_elses` (consumidor del evento, con otra cuenta de por medio), `a_phone_that_changes_hands_only_gets_the_last_persons` |
| Fuga entre grupos de cada endpoint y consumidor | `from_another_group_nothing_is_seen_read_or_sent`, `a_notice_of_one_group_queues_nothing_in_the_other`, `a_phone_is_only_seen_and_removed_by_its_account`, `IsolationAndSeedTest` |
| Permisos: puede, no puede, sin sesión | `the_kraal_that_follows_the_section_sees_its_notices_and_nobody_else`, `every_operation_needs_a_session_and_the_kraals_the_second_factor` |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (push y correo que fallan con el token y la dirección en el mensaje del error) |
| Un anuncio deja de estar fijado al pasar su fecha; cuenta de correo del grupo desconectada | Parte 3, abajo |

Resultados (26 dic 2026): `make test`: 369 pruebas del backend, 0 fallos, 0 omitidas (28 en `NoticesTest`, 3 en
`NotificationTemplatesTest`, 3 en `TemplateTest`), contratos 7/7, herramientas 4/4. `make bruno`, dos ejecuciones completas
seguidas en verde y con los mismos números: familia 347 peticiones y 728 asserts, kraal 522 y 1021, recorridos 329 y 573.
`make bruno-coverage`: 136/136 operaciones, 1198 peticiones.

Cambios fuera del 11 que conviene saber:

- El sobre de los eventos de cuenta llevaba `cuentaid`, un resto sin traducir; ahora lleva `accountid`, como ya decía
  `contracts/events/README.md`. `AccountEventsTest` esperaba el nombre antiguo y se corrigió con él. El despachador fija la
  cuenta del evento en el contexto, porque las tablas por cuenta la necesitan.
- Los correos de la solicitud y de la invitación salen de catálogos (`enrollment-update`, `invitation`), con el mismo texto.

Sin probar contra el servicio real: el push (entonces APNs y FCM; ahora Web Push, S182). El correo se prueba
con Mailpit. Esta parte no toca el inicio de la familia ni añade trabajo a sus peticiones, así que no se pasó `make load`.

Supuestos S147 a S156. Qué revisar con más cuidado:

1. `NotificationsJdbc.next`: qué se bloquea, cuándo se reintenta y qué se deja por imposible.
2. `device_token_owner`, la única tabla nueva sin RLS.
3. S148: el push y el correo no llevan el texto del aviso. Protege los datos, pero obliga a entrar en la app.

### 11 · parte 2: notificaciones automáticas (hecha)

**De evento a notificación.** `AutomaticNotifications` (en `activities`) es un solo consumidor de 18 tipos de evento. Pregunta
a `groups` a quién toca (`NotificationAudiences`) y encola ids con una `dedup_key` estable, nunca un texto.

| A quién | Qué |
|---|---|
| Quien solicita plaza | Cada cambio de su solicitud, a su dirección aunque no esté en el grupo |
| Familia y titular | Solicitud respondida, documento pedido o por caducar, texto para firmar, periodo abierto, renovación abierta, recordatorios, mayoría de edad, baja y cambio de sección |
| Coordinación (solo correo) | Cambio en una ficha de salud por revisar («hay algo por revisar») y fecha de nacimiento fuera de la sección |

**Al entregar** (`NotificationsJdbc.look`) se vuelve a mirar el derecho en OpenFGA, si sigue haciendo falta y la fecha límite
vigente (S145). Las **preferencias** (`NotificationPreferences`, cinco tipos por dos canales, tabla por cuenta con RLS) también
son las de ese momento. La **agrupación** junta lo del mismo tipo, cuenta y canal en 3 minutos; `batch_id` hace que un
reintento repita el mismo mensaje. Las **horas de silencio** (`QuietHours`) aplazan a las 8:00 de la zona del grupo sin gastar
intento. La **purga** borra lo terminado hace 90 días, después de guardar los totales de cada aviso, y los móviles sin
registrar en 270.

**En `groups`:** `FamilyRemindersTask` (cada hora) publica los recordatorios de 7 días y 1 día antes y los documentos por
caducar. Los recordatorios que pide el kraal y los cambios de una solicitud ya no mandan correo desde allí: publican un
evento. Solo la invitación sigue saliendo directa.

**Contrato:** `activities.yaml` 0.3.0 (`GET` y `PUT /v1/family/notification-preferences`), error `notification-channel-required`.
**Eventos nuevos, solo con ids:** `groups.member-request-resolved.v1`, `groups.text-published.v1`,
`groups.document-expiring.v1`, `groups.renewal-reminder-requested.v1` y `groups.update-reminder-requested.v1`.
**Migraciones:** `activities` V3 y `groups` V13.

| Qué se pedía | Prueba (`AutomaticNotificationsTest` si no se dice otra) |
|---|---|
| La respuesta sobre la ficha de salud es igual que cualquier otra | `the_answer_about_a_health_record_reads_the_same_as_any_other` (salud, documento y datos, aprobados y rechazados: el mismo push y el mismo correo; salud y datos publican además el mismo evento); Bruno `journeys/06-health-record/25-27` |
| El derecho se mira otra vez al entregar: familia, solicitante y coordinación | `a_family_that_loses_the_right_while_it_waits_is_not_told`, `whoever_applies_is_told_at_their_address_and_nothing_once_they_withdraw`, `the_coordination_of_the_section_is_told_there_is_something_to_review_while_there_is` |
| Fecha límite vigente | `the_renewal_is_told_with_the_deadline_of_now_not_the_events`, `once_the_deadline_passed_or_it_was_done_nothing_is_told` |
| Horas de silencio, Canarias y cambio de hora | `nothing_automatic_leaves_at_night_by_each_groups_clock`, `the_night_the_clock_changes_it_also_leaves_at_eight`, `QuietHoursTest`; el aviso de un scouter, `what_a_scouter_writes_leaves_at_any_hour_and_at_once` |
| Una reentrega no duplica | `the_same_event_again_tells_nothing_twice`, `two_instances_at_once_neither_repeat_nor_split_what_goes_together` |
| Agrupación | `several_about_the_same_topic_leave_as_one_and_a_retry_repeats_that_same_one` |
| Preferencias | `preferences_start_with_both_channels_and_change_type_by_type`, `only_the_reminders_can_be_silenced_and_a_wrong_change_saves_nothing`, `each_channel_is_the_chosen_one_when_it_leaves_and_what_cannot_be_silenced_always_arrives`; Bruno `family/12-notices/34-42` |
| Recordatorios, uno al día | `a_week_and_a_day_before_the_deadline_whoever_has_not_finished_is_reminded_once`, `an_update_period_is_reminded_too_but_not_on_the_day_it_opens`, `UpdatePeriodTest`, `RoundTurnoverAndWithdrawalTest`; Bruno `journeys/07-update-period/18-20` |
| Purga | `what_finished_long_ago_goes_and_the_notices_totals_stay`, `a_phone_nobody_uses_any_more_goes_and_one_that_changes_hands_leaves_nothing_behind` |
| Fuga entre grupos del consumidor | `an_event_with_another_groups_identifiers_tells_nobody` (los 18 tipos), `IsolationAndSeedTest` |
| Ninguna plantilla ni log con datos | `NotificationTemplatesTest`, `TemplateTest`, `LogWithoutPersonalDataTest` |

Resultados (26 dic 2026): `make test`: 401 pruebas del backend, 0 fallos, 0 omitidas (26 en `AutomaticNotificationsTest`,
28 en `NoticesTest`, 4 en `QuietHoursTest`, 5 en `TemplateTest`), contratos y herramientas en verde. `make bruno`, dos
ejecuciones completas seguidas en verde y con los mismos números: familia 356 peticiones y 744 asserts, kraal 522 y 1021,
recorridos 331 y 575. `make bruno-coverage`: 138/138 operaciones, 1209 peticiones.

Pruebas existentes que cambiaron, y por qué: los recordatorios de `UpdatePeriodTest` y `RoundTurnoverAndWithdrawalTest` salen
ahora de la cola, así que la prueba la mueve y busca el asunto nuevo; `NoticesTest` cuenta solo los push de avisos, porque la
admisión también se notifica; `NotificationTemplatesTest` y `TemplateTest` revisan los textos nuevos y los catálogos quitados.
Ninguna comprobación se ha relajado.

Esta parte no toca el inicio de la familia ni añade trabajo a sus peticiones, así que no se pasó `make load`. El push
seguía sin adaptador ni prueba real (ahora es Web Push, S182).

Supuestos S157 a S167. Qué revisar con más cuidado:

1. S155 y S157: qué puede sonar de noche, y que todo cambio de la ficha de salud avise a la coordinación.
2. S52: la familia que pide plaza ya no recibe el correo al instante; espera unos minutos y, de noche, a las 8:00.
3. `NotificationsJdbc.next` y `with`: qué se bloquea y qué se junta.

### 11 · parte 3: tablón y cuenta de correo del grupo (hecha)

**Tablón.** `AnnouncementsJdbc` (en `activities`), con `AnnouncementStateMachine`: borrador, programado, publicado y
retirado. Quién ve un anuncio se decide al mirar, con el derecho a recibir avisos de hoy (S169). `BoardTask` (cada 30 s)
publica lo programado y manda el recordatorio; bloquea cada fila, así que dos instancias no repiten.

**Adjuntos.** `AnnouncementFilesJdbc`. Las comprobaciones del 05 se han movido a `platform/files/UploadedFiles` y las usan
los dos. El contenido va cifrado con una clave del grupo.

**Cuenta de correo del grupo.** Puerto `MailboxProvider` en `platform/email`, con adaptadores de Google, Microsoft y uno
local. `GroupMailbox` guarda la credencial cifrada por campo y es el único que la lee, para enviar.

**Inicio de la familia.** Proveedor `board`: hasta tres anuncios fijados, cuántos quedan sin leer y cuántos avisos sin leer.
Confirmar una lectura pedida es un pendiente más (`reading-confirmation`).

**Contrato:** `activities.yaml` 0.4.0 (17 operaciones nuevas) y `groups.yaml` 0.14.0 (`board` en el inicio), ocho códigos de
error. **Eventos, solo con ids:** `activities.announcement-published.v1` y `activities.reading-confirmed.v1`. **Migración:**
`activities` V4. **Permisos:** `publish_announcements` (secretaría y coordinación
de grupo; quien coordina una sección, para la suya) y `manage_email_account` (solo la coordinación de grupo).

| Qué se pedía | Prueba (`BoardTest` si no se dice otra) |
|---|---|
| Lo ven las familias de sus secciones y se avisa una vez | `a_published_announcement_is_on_the_board_of_its_sections_families_and_told_once`, `who_changes_section_sees_the_new_ones_and_who_loses_the_right_sees_none` |
| Deja de estar fijado al pasar su fecha, en la hora del grupo (Canarias) | `it_is_pinned_until_its_date_ends_in_the_group_also_in_the_canary_islands` |
| Programado, Canarias y cambio de hora | `a_scheduled_one_appears_at_its_hour_in_the_group_and_once_with_two_instances`, `the_day_the_clock_changes_it_appears_at_the_hour_that_was_written` |
| Recordatorio | `the_reminder_leaves_once_at_nine_on_its_day_by_the_groups_clock` |
| Retirado: no se ve ni manda lo pendiente | `withdrawing_it_takes_it_off_the_board_and_stops_what_was_waiting_and_the_reminder`, `a_reminder_already_waiting_is_not_sent_once_withdrawn_nor_a_scheduled_one_published` |
| Confirmación de lectura | `confirming_is_of_what_was_read_and_the_kraal_sees_who` |
| Adjuntos | `an_attachment_is_checked_like_a_document_kept_encrypted_and_opened_only_by_who_sees_the_announcement`, `what_is_not_what_it_says_too_big_or_never_uploaded_is_refused_and_what_is_left_over_goes`, `UploadedFilesTest` |
| Cuenta desconectada: se avisa a la coordinación por otra vía y el push sigue | `EmailAccountTest.when_it_is_lost_the_coordination_is_told_from_another_address_and_everything_goes_on` (Google y Microsoft simulados); Bruno `journeys/12-notice-to-a-section/25-34` |
| Solo permiso de envío, credencial cifrada y nunca a la vista | `EmailAccountTest.the_families_email_leaves_from_the_groups_mailbox_and_its_credentials_stay_hidden`, `…without_the_permission_to_send_or_with_a_wrong_code_it_is_not_connected`, `MailboxProvidersTest` |
| Fuga entre grupos | `from_another_group_nothing_is_seen_written_or_told`, `EmailAccountTest.one_groups_mailbox_never_sends_anothers_email`, `IsolationAndSeedTest` |
| Permisos | `only_the_secretary_and_the_coordinations_write_on_the_board_and_every_operation_needs_a_session`, `the_secretary_writes_for_the_whole_group_like_the_coordination`, `whoever_coordinates_a_section_writes_only_for_it_and_sees_nothing_that_is_for_others`, `EmailAccountTest.only_the_group_coordination_manages_it_with_a_session_and_the_second_factor` |
| Ninguna plantilla ni log con datos | `NotificationTemplatesTest`, `TemplateTest`, `LogWithoutPersonalDataTest` |

**Criterios de aceptación del paquete, las tres partes:**

| Criterio | Dónde está su prueba |
|---|---|
| Un aviso a tropa llega a los tutores de tropa con ese derecho, y a nadie más | Parte 1: `NoticesTest.a_notice_reaches_exactly_the_accounts_with_the_right_in_that_section` |
| Un scouter de manada no puede enviar a tropa | Parte 1: `NoticesTest.only_a_scouter_of_that_section_can_send_to_it` |
| Reintentar un envío no lo duplica | Partes 1 y 2, en sus tablas |
| Una prueba recorre todas las plantillas | `NotificationTemplatesTest`, también con las tres nuevas |
| Con las notificaciones denegadas, todo se consulta en la app | Parte 1: `NoticesTest.without_any_phone_it_goes_by_email_and_is_read_in_the_app`; los anuncios se leen en `/v1/family/announcements` sin depender del envío |
| Un anuncio deja de estar fijado al pasar su fecha | Parte 3, arriba |
| Cuenta del grupo desconectada: se avisa y el push sigue | Parte 3, arriba |

#### Carga

`make load`, mismo escenario y mismos umbrales. Contenedor de la nube con 4 procesadores y 15 GB, compartidos por backend,
PostgreSQL, OpenFGA y el cliente; 200 grupos, 16 000 educandos, 32 usuarios a la vez. p95 en ms, 28 dic 2026:

| p95 (ms) | Antes, al empezar | Antes, repetida al final | Después, primera versión | Después, definitiva |
|---|---|---|---|---|
| **Lecturas** (objetivo < 500) | 390 | 419 | 422 | **419** |
| **Escrituras** (objetivo < 1000) | 318 | 332 | 329 | **335** |
| Inicio de la familia | 511 | 540 | 532 | **514** |
| Renovación | 273 | 287 | 281 | 274 |
| Guardar un paso | 340 | 354 | 350 | 357 |

La prueba pasa, porque mide todas las lecturas juntas. **El inicio por sí solo no baja de 500 ms de p95**, ni antes (511 y
540) ni ahora (514); en la última medición del 10 fueron 480. Entre dos pasadas del mismo código hay unos 30 ms de
diferencia, así que esta parte no lo empeora, pero tampoco se puede decir que lo mejore. Con un solo usuario, el tablón le
añade unos 0,3 ms a una petición de unos 16. **Resuelto después:** ver «09 · rendimiento del inicio».

Para compensar: las comprobaciones de OpenFGA de `documents` van en una llamada; `health`, `data-changes` y
`update-periods` no miran nada más si no hay nada enviado o abierto; y la renovación de una familia usa el índice en vez de
recorrer el grupo (de 4,3 a 2,9 ms). Lo siguiente sería calcular una sola vez por petición las personas de la cuenta, que
hoy repiten `documents`, `renewal` y el propio inicio.

#### Resultados

28 dic 2026. `make test`: 453 pruebas del backend, 0 fallos, 0 omitidas (20 en `BoardTest`, 11 en `EmailAccountTest`, 15 en
`MailboxProvidersTest`), contratos 7/7, herramientas 4/4. `make up && make seed` y `make bruno`, dos ejecuciones completas
seguidas en verde y con los mismos números: familia 392 peticiones y 804 asserts, kraal 595 y 1154, recorridos 354 y 607.
`make bruno-coverage`: 155/155 operaciones, 1341 peticiones.

Pruebas y peticiones existentes que cambiaron, y por qué:

- `NoticesTest.when_every_retry_fails_…` da 24 vueltas a la cola en vez de 12: según la hora, otro correo de la misma
  familia ocupaba parte de los intentos. Comprueba lo mismo.
- Las clases que leen la semilla tal cual (`IsolationAndSeedTest`, `HealthRecordTest`) van primero y
  `LogWithoutPersonalDataTest` la última: comparten base de datos y otras clases cambian o purgan la semilla.
- `AutomaticNotificationsTest` comparte ahora sus ayudas con las nuevas en `NotificationFlowTest`; las comprobaciones de
  ficheros de `ChangeRequestStateMachineTest` se han movido a `UploadedFilesTest`.
- Bruno: `family/12-notices/26` busca el push por el id de su aviso y `journeys/06-health-record/25` espera al correo
  anterior; las dos fallaban a veces según lo que tardara la cola.

**Sin probar contra el servicio real:** Google y Microsoft (solo un servidor simulado, S180), y el push (ahora Web
Push, S182). Fuera del backend quedan la app y la web del 11.

**Después del cierre (28 dic 2026):** confirmado quién publica (S168): también la secretaría y, para su sección, quien la
coordina. `GET /v1/kraal/announcements` dice en `writesFor` para quién puede escribir la cuenta (`activities.yaml` 0.6.0).
`make test`: 538 pruebas, 0 fallos (ya con Web Push). `make bruno`, dos veces seguidas en verde y con los mismos números:
familia 392 peticiones, kraal 602, recorridos 354. `make bruno-coverage`: 155/155, 1348 peticiones. No toca el inicio de
la familia, así que no se repitió `make load`.

Supuestos S168 a S180. Qué revisar con más cuidado:

1. S172: que un anuncio publicado de noche no avise hasta las 8:00.
2. `GroupMailbox`: qué se da por perdido y qué se reintenta.
3. La consulta `VISIBLE` de `AnnouncementsJdbc`, que decide quién ve cada anuncio y sus adjuntos.

## 10 · Renovación de ronda

El paquete marca 2–3 sesiones. Se parte en tres, cada una cerrada con `make test`, `make bruno` dos veces y
`make bruno-coverage` en verde:

| Parte | Qué | Estado |
|---|---|---|
| 1 | Kraal: planificar la ronda nueva (fechas, fecha límite, tope por sección), vista previa con la sección de cada educando, «Se queda este año», familias afectadas, secciones por encima del tope y abrir la renovación | Hecha |
| 2 | Familia: `GET /v1/family/renewal`, `PUT …/members/{id}`, `POST …/members/{id}/complete`, estado por educando y ronda, pasos guardados, dos tutores a la vez, 18–21, firmas de la ronda nueva, pendiente en el inicio y seguimiento del kraal | Hecha |
| 3 | No continúan y baja (`POST /v1/kraal/members/{id}/withdrawal`), recordar, paso de ronda, ronda anterior consultable, ampliar la fecha límite y prueba de carga | Hecha |

### 10 · parte 1: planificar la ronda y abrir la renovación (hecha)

Módulo `groups` (`RoundsJdbc`, interfaz pública `Rounds`, reglas sin base de datos en `RenewalRules`). Una ronda
planificada es una `round` con `status = 'pending_setup'` (`planned` en la API), su fecha límite de renovación y una
fila por sección en `round_section` con su tope. La vista previa se calcula al leer: los educandos con pertenencia
vigente en la ronda abierta, cada uno con su edad de ronda, su sección ahora y la de la ronda nueva, si se queda y el
resultado (`renews`, `over-age`, `no-section`); por sección, el tope, cuántos irían, cuántos de ellos siguen en la misma
y si se pasa; y cuántos educandos y familias renuevan. «Se queda este año» va en `round_stay` (desmarcar deja la fila con
`stays = false`). Abrir la renovación solo marca fecha y quién, y publica el evento: no se guarda nada por educando
hasta la parte 2 (S112).

BFF: `bff/kraal/RoundsController`, tipos propios del kraal. Contrato `contracts/openapi/groups.yaml` 0.11.0 (7
operaciones: listar, planificar, leer, cambiar, marcar «se queda», abrir la renovación y cancelar; 11 tipos). Errores
`no-open-round`, `round-overlaps`, `round-not-planned`, `renewal-already-open`, `renewal-over-capacity` y
`renewal-deadline-passed`. Evento `groups.round-opened.v1` (id y fechas). Migración
`V10__round_planning_and_renewal_opening.sql` (columnas nuevas en `round`, estado `cancelled`, índice de una renovación
abierta por grupo, tablas `round_section` y `round_stay` con `tenant_id` y RLS forzado; el rol de la aplicación no puede
borrar en `round`, `round_section` ni `round_stay`). OpenFGA: relación `manage_rounds` (solo la coordinación de grupo),
con su prueba en `model.fga.yaml` (11 pruebas y 99 comprobaciones con la CLI). Semilla: la 2027–28 planificada en cada
grupo; en Drago con la renovación abierta (S120).

| Criterio | Prueba |
|---|---|
| Nacido en 2017: manada en 2026–27, aún manada en 2028–29 (11 años) y tropa en 2029–30 (12) | `RenewalRulesTest.born_in_2017_is_cubs_until_2028_29_and_troop_in_2029_30`; `RoundPlanningTest.born_in_2017_stays_in_the_cubs_until_2028_29_and_goes_to_the_troop_in_2029_30` (Mario en la 2027–28 de la semilla y en rondas 2028–29 y 2029–30 de la prueba); Bruno `kraal/11-rounds/10-create` |
| La sección nueva se calcula sola; la coordinación marca que alguien se quede | `the_coordination_marks_who_stays_in_their_section` (Hugo pasa de ir a tropa a quedarse en manada, cambian los recuentos, repetir no cambia nada y se guarda quién; solo educandos vigentes); `RenewalRulesTest.staying_keeps_the_current_section_and_nobody_goes_back`; Bruno `19-stay-hugo`, `20-stay-hugo-again`, `21-stay-not-a-member` |
| Quien supera la edad de clan no entra: lo resuelve la coordinación | `whoever_is_older_than_the_rovers_is_left_out_for_the_coordination` (Sofía con 22, aunque se marque; `toResolve` y recuentos cuadran); `RenewalRulesTest.older_than_the_rovers_…`, `an_age_no_section_covers_…` |
| Con una sección nueva por encima de su tope, la coordinación lo ve **antes** de abrir la renovación | `a_section_over_its_cap_is_seen_before_opening_the_renewal` (vista previa con `overCapacity`, 409 con `sectionIds` sin abrir ni evento, se abre solo con `acceptOverCapacity`; abierta, no se cambia ni cancela y solo una a la vez); Bruno `10-create`, `23-open-over-capacity`, `27-open-another` |
| Antes de abrir se enseña a cuántas familias afecta | `the_families_touched_count_siblings_once` (familia nueva con dos hijos; el número coincide con el calculado en la prueba desde la base de datos); `RenewalRulesTest.members_sharing_a_guardian_are_one_family`; Bruno `10-create` |
| Abrir la renovación dos veces no duplica nada | `opening_the_renewal_twice_duplicates_nothing` (4 a la vez y otra más: misma fecha, un evento, una versión más); Bruno `25-open-seeded`, `26-open-seeded-again` (y la segunda ejecución entera) |
| Fechas: la ronda no se solapa y la fecha límite no ha pasado | `planning_a_round_checks_its_fields_and_is_idempotent` (campos, solapes, idempotencia con 5 reintentos a la vez, cambiar, cancelar); `a_renewal_past_its_deadline_does_not_open` (reloj movido); Bruno `08-create-invalid`, `09-create-overlapping`, `11-create-again`, `15-change`, `41-cancel` |
| La ronda anterior sigue consultable (en esta parte, la lista de rondas; con sus firmas, en la parte 3) | `the_earlier_and_current_rounds_stay_listed`; Bruno `07-list` |
| Fuga entre grupos de cada endpoint | `another_group_never_sees_or_touches_a_round` (las 7 operaciones con Tomás, Marta sobre Drago y sobre Noa, consulta directa con `groups_app` en `round`, `round_section` y `round_stay`); `IsolationAndSeedTest` con las tablas llenas en los dos grupos; Bruno `30-leak-tomas-view` a `37-marta-on-drago-stay` |
| Permisos de cada operación (puede, no puede, sin sesión) | `only_the_group_coordination_manages_rounds` (secretaría, coordinación de sección, scouter, tesorería y una familia: 403; sin segundo paso: 403 `second-factor-required`; sin sesión: 401, en las 7); modelo de OpenFGA; Bruno, un rechazo y una petición sin sesión por operación |
| Dos personas a la vez: no se pierde en silencio lo que guardó la primera (S491, 2 ene 2027) | `two_people_changing_the_same_round_lose_nothing_without_notice` (versión vieja, solo un tope distinto, repetir lo mismo, abrir con una versión vieja y dos a la vez); Bruno `16-change-old-version` |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (planificar con error y bien, marcar a Hugo, leer la vista previa con nombres, abrir sin éxito y cancelar: ni el nombre de la ronda ni los de los educandos) |

Fuera del servidor (web): la pantalla «Ajustes del grupo > Nueva ronda» y el texto de cada resultado. El criterio de
menos de 3 minutos es de la app (parte 2 y app).

Resultados (23 dic 2026), ya fusionado con `fix(04)` de la rama y con el entorno recreado desde cero (`make clean`,
`make up`, `make seed`): `make test`: 297 pruebas del backend, 0 fallos (11 en `RoundPlanningTest`, 5 en
`RenewalRulesTest`), contratos 7/7, herramientas 4/4. `make bruno`, dos ejecuciones completas seguidas en verde:
familia 292 peticiones y 635 asserts, kraal 449 y 880, recorridos 274 y 489. `make bruno-coverage`: 119/119
operaciones, 1015 peticiones.

Supuestos S111 a S120. Cambios fuera del 10 que conviene saber:

- `round.status` admite `cancelled` y el rol de la aplicación ya no puede borrar rondas (nunca lo hacía). Las pruebas
  que crean rondas a mano (`SignaturesTest`, `HealthRecordTest`) siguen como estaban.
- Quien consulte «la ronda abierta» (`status = 'open'`) no ve las planificadas: inscripciones, ficha pública y firmas no
  cambian hasta el paso de ronda (parte 3).
- `LogWithoutPersonalDataTest` planifica una ronda 2033–34 en Brezo con todos los topes a 0 y la cancela.

### 10 · parte 2: renovación de la familia y seguimiento (hecha)

Módulo `groups`: interfaz pública `Renewals`, implementación `RenewalsJdbc`, reglas sin base de datos en
`RenewalStateMachine`. Tabla `groups.renewal` (migración `V11__family_renewal.sql`), una fila por educando y ronda desde
el primer paso, con `tenant_id`, RLS forzado y sin `DELETE` para la aplicación (S121). La lista de quién entra sale de la
vista previa de la parte 1 (`RoundsJdbc.placed`), con la sección congelada de quien ya completó (S129). Firmas de la ronda
nueva con `SignaturesJdbc.signInRound` (S126). Proveedor de pendientes `renewal` (`PendingProviders.RenewalProvider`) y
cola del resumen `renewal-not-continuing` (`ReviewQueues.NotContinuingQueue`).

BFF: `bff/family/RenewalController` (tipos propios de la familia) y `GET /v1/kraal/rounds/{id}/tracking` en
`bff/kraal/RoundsController` (tipos del kraal). Contrato `groups.yaml` 0.12.0: 4 operaciones y 15 tipos nuevos. Errores
`renewal-closed`, `renewal-changed`, `renewal-incomplete`, `renewal-already-completed` y `renewal-not-open`. Evento
`groups.renewal-completed.v1` (ronda, educando y sección). Semilla: Sofía con su renovación empezada en Brezo y Noa en
Drago (S135).

| Criterio | Prueba |
|---|---|
| La familia ve la sección nueva y no cómo se calculó | `RenewalTest.the_family_sees_the_section_of_the_new_round_and_not_how_it_was_worked_out`; Bruno `family/11-renewal/05-ana-renewal` |
| Quien supera la edad de clan no está en la renovación | `whoever_is_over_the_rovers_age_is_not_in_the_family_renewal` |
| Cerrar en el paso 4 y volver al día siguiente sigue en el 4 | `closing_the_app_at_step_4_and_coming_back_the_next_day_goes_on_at_step_4` (reloj movido); `RenewalStateMachineTest` |
| Dos tutores a la vez no duplican y nadie pierde lo escrito | `two_guardians_at_once_duplicate_nothing_and_nobody_loses_what_they_wrote_without_notice` (concurrencia real y 409 `renewal-changed` con la versión); Bruno `family/11-renewal/08-javier-old-version`, `journeys/08-renewal/23-father-old-version` |
| Cada paso comprueba su respuesta (datos y salud con solicitud real; salud abierta en la renovación) | `every_step_checks_its_answer`; Bruno `09-ana-invalid`, `journeys/08-renewal/26` a `28` |
| Completar exige todo menos documentos y crea la pertenencia de la ronda nueva | `completing_needs_every_step_but_documents_and_gives_the_membership_of_the_new_round` (pertenencias antes y después, evento, idempotencia, «se queda» 409); Bruno `10-ana-complete-incomplete`, `journeys/08-renewal/34` a `39` |
| Los consentimientos se firman de nuevo en la ronda nueva; firma conjunta | `the_consents_are_signed_again_for_the_new_round_and_the_same_text_for_both_children`; Bruno `journeys/08-renewal/30` a `33` |
| Un tutor sin «firmar» hace el resto, otro firma | `a_guardian_without_the_sign_right_goes_as_far_as_they_can_and_knows_who_finishes` |
| 18–21: cumplir 18 a medias no interrumpe | `from_18_to_21_the_member_or_the_family_renews_and_turning_18_halfway_does_not_interrupt_it` (reloj movido a medianoche del grupo) |
| «No continúa» llega a la secretaría | `not_continuing_is_an_option_without_insisting_reversible_and_reaches_the_secretary` (resumen, seguimiento parcial, reversible); `KraalSummaryTest` lee la bandeja `renewal-tracking` |
| Seguimiento de la coordinación | `the_coordination_follows_the_renewal_by_section_of_the_new_round`; Bruno `kraal/12-renewal-tracking` |
| Pendiente en el inicio, una fila por ronda | `the_home_shows_one_row_per_round_with_the_children_and_its_deadline`; Bruno `journeys/08-renewal/21` y `37` |
| Fuga entre grupos de cada endpoint y del proveedor | `another_group_never_sees_or_touches_a_renewal` (las 4 operaciones, el inicio y consulta directa con `groups_app`); `IsolationAndSeedTest` con `renewal` llena en los dos grupos; Bruno `family/11-renewal/17` a `19`, `kraal/12-renewal-tracking/13` y `14` |
| Permisos de cada operación (puede, no puede, sin sesión) | `only_the_coordination_and_the_secretary_track_and_only_families_renew`; Bruno `15-carmen-for-lucia`, `kraal/12-renewal-tracking/09` a `11`, `15`, y una petición sin sesión por operación |
| Fecha límite pasada | `after_the_deadline_nothing_is_saved_and_what_was_saved_is_kept` (409 `renewal-closed`, reloj movido) |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (GET, paso inválido con una palabra marcada, completar incompleto y seguimiento en Drago: ni la palabra ni nombres) |

Resultados (23 dic 2026): `make test`: 317 pruebas del backend, 0 fallos (15 en `RenewalTest`, 5 en
`RenewalStateMachineTest`), contratos 7/7, herramientas 4/4. `make up && make seed` y `make bruno` tres ejecuciones
seguidas en verde: familia 314 peticiones y 677 asserts, kraal 465 y 909, recorridos 315 y 552. `make bruno-coverage`:
123/123 operaciones, 1094 peticiones.

Supuestos S121 a S135. Cosas que conviene saber:

- El recorrido `journeys/08-renewal` renueva a una educanda con dos tutores, no a dos hermanos: la firma conjunta de
  hermanos y el «compartido» quedan en `RenewalTest`.
- Las pruebas que crean renovaciones las borran como superusuario con `session_replication_role = replica`, porque las
  firmas son inmutables (disparador `refuse_change`).
- El resumen del kraal de la coordinación y de la secretaría tiene un área más (`renewal-not-continuing`); Bruno
  `kraal/10-summary` y `KraalSummaryTest` lo esperan.
- La relación de sección en OpenFGA y las consultas de «la ronda abierta» no cambian al completar: lo hace el paso de
  ronda (parte 3).

### 10 · parte 2: diseño previo (referencia)

Operaciones: `GET /v1/family/renewal`, `PUT /v1/family/renewal/members/{id}`, `POST
/v1/family/renewal/members/{id}/complete` y `GET /v1/kraal/rounds/{id}/tracking`. Evento
`groups.renewal-completed.v1`.

- **Tabla `renewal`** (migración V11), una fila por educando y ronda, creada cuando la familia empieza (`insert … on
  conflict do nothing`: si los dos tutores empiezan a la vez, es la misma): `status` (`pending` no se guarda: es la
  ausencia de fila; `in_progress`, `completed`, `not_continuing`), `decision` (`continues`, `not-continuing`),
  `current_step`, `steps` (jsonb: por paso, hecho, quién y cuándo, con `capacity` guardián o titular),
  `target_section_id` (la sección congelada al completar), `version` para concurrencia optimista, quién empezó y
  completó. `tenant_id`, RLS forzado, sin `DELETE`. Máquina de estados explícita
  (`RenewalStateMachine`) con sus transiciones probadas: `pending → in_progress → completed`, `pending|in_progress →
  not_continuing` y vuelta atrás desde `not_continuing` mientras no se haya tramitado la baja.
- **GET de la familia**: la renovación abierta del grupo activo (o nada), con fecha límite y, por hijo que la cuenta ve,
  la sección nueva (el resultado, nunca el cálculo ni «se queda»), estado, paso actual, lo hecho por cada tutor con su
  nombre, qué puede hacer esta cuenta (`documents`, `sign`) y quién puede firmar si ella no. Lo común (domicilio,
  tutores) se confirma una vez: el GET lo marca como compartido entre hermanos.
- **PUT por educando**: guarda un paso (`decision`, `data`, `health`, `documents`, `consents`), con el `version` que la app
  tenía delante. Si otro tutor guardó entretanto: 409 `renewal-changed` con el estado actual, para que nadie pierda lo
  escrito sin aviso. Datos: «todo sigue igual» o el id de la solicitud del 08 ya enviada; salud: abierta en la renovación
  (entrada `read` de la auditoría, como S93) o un cambio enviado por el 07; documentos: se pueden dejar para después;
  consentimientos: respuestas con el texto, versión y huella mostrados, guardadas como firmas del 06 **con el `round_id`
  de la ronda nueva** (hay que dar a `SignaturesJdbc` la ronda explícita; hoy usa la de la pertenencia vigente). Firma
  conjunta: la app manda el mismo texto para cada hijo. Los borradores de salud no se guardan en el servidor fuera del
  07.
- **Completar**: decisión `continues`, datos y salud confirmados y los leer-y-firmar obligatorios de la ronda nueva
  respondidos por quien tiene `sign` (o el titular). No espera a que se aprueben los cambios. Crea la pertenencia en la
  ronda nueva y sección congelada con `valid_from` = inicio de la ronda, y cierra la actual con `valid_to` en esa misma
  fecha (no se sobrescribe nada; supuesto nuevo a anotar). Desde entonces «se queda» de ese educando da 409. Evento
  `groups.renewal-completed.v1` (ronda, educando y sección). Quien viene de la ronda anterior no pasa por plan de pagos
  (13).
- **No continúa**: decisión visible, sin insistir; no ejecuta la baja. Deja la fila en `not_continuing` y aparece para la
  secretaría (área nueva del resumen del 09 con un `ReviewQueueProvider`, y en el seguimiento). Reversible hasta la baja.
- **18–21**: el titular o su familia, misma fila. Cumplir 18 a medias no interrumpe: cada paso guarda quién y en qué
  calidad. Los derechos de la familia continúan (D2).
- **Pendiente en el inicio** (09): proveedor `renewal`, tipo `renewal`, obligatorio, con la fecha límite; para quien
  puede actuar; una fila por ronda con los hijos. Destino `renewal`.
- **Seguimiento del kraal**: por sección, renovadas, a medias, sin empezar y que no continúan, con la lista; solo
  `manage_rounds` y la secretaría (para «no continúan»): decidir la relación al hacerlo.
- **Pruebas**: los criterios «cerrar en el paso 4 y volver al día siguiente sigue en el 4» (paso guardado, reloj movido),
  «dos tutores a la vez no duplican y nadie pierde lo escrito» (concurrencia y 409), las firmas de la ronda nueva, fuga y
  permisos de cada operación y del proveedor, log sin datos. Bruno: carpetas `family/11-renewal`, kraal de seguimiento y
  recorrido `journeys/08-renewal` (dos hijos, empezado por un tutor y terminado por el otro). La 2027–28 de Brezo ya
  tiene la renovación abierta en Bruno; las familias del recorrido son nuevas en cada ejecución.

### 10 · criterios de aceptación del paquete y su prueba

| Criterio | Prueba |
|---|---|
| Renovar a dos hijos sin cambios lleva menos de 3 minutos desde el móvil | **Pendiente de la app**: es de uso, con el móvil en la mano. En el servidor, los dos hijos son 19 peticiones contando el inicio y elegir grupo, y ninguna pasa de 0,5 s de p95 con 200 grupos a la vez (`RenewalLoadTest`) |
| Nacido en 2017: manada en 2026–27 y en 2028–29, tropa en 2029–30 | Parte 1: `RenewalRulesTest`, `RoundPlanningTest.born_in_2017_…` |
| Cerrar la app en el paso 4 y volver al día siguiente continúa en el 4 | Parte 2: `RenewalTest.closing_the_app_at_step_4_…` |
| Los dos tutores a la vez: nada duplicado y nadie pierde lo escrito sin aviso | Parte 2: `RenewalTest.two_guardians_at_once_…` |
| Una sección por encima de su tope se ve antes de abrir | Parte 1: `RoundPlanningTest.a_section_over_its_cap_…` |
| Abrir la renovación dos veces no duplica nada | Parte 1: `RoundPlanningTest.opening_the_renewal_twice_…` |
| La ronda anterior sigue consultable, con sus firmas | Parte 3: `RoundTurnoverAndWithdrawalTest.the_earlier_round_can_still_be_consulted_with_its_signatures` (firmas del 06 en la ronda vieja, renovación, paso de ronda: la ronda cerrada se lee, cada firma sale con el nombre de su ronda junto a la nueva y su copia en PDF se abre para la familia y el kraal) |
| 200 grupos la misma tarde, lecturas p95 < 500 ms y escrituras < 1 s | Parte 3: `RenewalLoadTest` (`make load`), cifras abajo |

### 10 · parte 3: baja, paso de ronda y carga (hecha)

Módulo `groups`: `Withdrawals` (`WithdrawalsJdbc`), `RoundTurnover` (`RoundTurnoverTask`, que cada 5 minutos aplica las
bajas cuyo último día pasó y hace el paso de ronda, cada grupo en su transacción), `RenewalReminders` y
`Rounds.extendRenewal`. Migración `V12__withdrawals_reminders_and_round_turnover.sql`: tablas `withdrawal` y
`renewal_reminder` (RLS forzado, sin borrar ni cambiar), `round.started_at` e índices de `membership`. OpenFGA: relación
`former_group` (12 pruebas y 116 comprobaciones con la CLI). `access` consume `groups.person-withdrawn.v1` y
`groups.member-section-changed.v1`. Contrato `groups.yaml` 0.13.0: 3 operaciones nuevas y el filtro del seguimiento;
error `member-withdrawn`. Semilla: Teo (Brezo) e Ico (Drago), dados de baja en octubre, y un recordatorio en cada grupo.

| Qué | Prueba (`RoundTurnoverAndWithdrawalTest` si no se dice otra) |
|---|---|
| Paso de ronda una sola vez, con tres pasadas a la vez: estados, topes, permisos de la sección vieja a la nueva y nadie dado de baja | `on_its_first_day_the_new_round_takes_the_place_of_the_open_one_only_once` |
| En la zona del grupo (Canarias, una hora después) | `the_new_day_is_the_one_of_the_groups_time_zone` |
| Sin abrir la renovación no empieza sola | `a_round_planned_without_opening_its_renewal_never_starts_by_itself` |
| Quien no terminó puede hacerlo después, hasta la fecha límite | `a_family_that_did_not_finish_can_do_it_after_the_round_started_until_the_deadline` |
| Baja: el kraal pierde la salud y las revisiones antes de responder, el historial queda, no es reversible | `a_withdrawal_closes_the_kraals_access_and_keeps_the_history`; `linking_a_guardian_after_the_withdrawal_does_not_bring_the_kraals_access_back` |
| Último día futuro; renovación completada que queda sin efecto; baja tras empezar la ronda; límites del último día | `with_a_future_last_day_everything_stays_until_it_passes`, `whoever_did_not_finish_can_be_withdrawn_after_the_round_started`, `the_last_day_is_within_their_time_in_the_group` |
| Dos bajas y completar a la vez | `two_withdrawals_or_a_withdrawal_and_a_completion_at_once_leave_one_result` |
| Recordar y ampliar | `the_reminder_is_one_a_day_generic_and_only_for_who_has_not_finished`, `the_deadline_only_gets_longer` |
| Fuga por endpoint y por consumidor | `another_group_never_sees_or_touches_any_of_it`, `the_events_of_one_group_never_move_the_permissions_of_another`; `IsolationAndSeedTest` con las tablas nuevas llenas en los dos grupos; Bruno `kraal/13-withdrawals-and-reminders/08`, `23` y `29` |
| Permisos (puede, no puede, sin sesión) | `only_who_may_does_it_and_nobody_without_a_session`; modelo de OpenFGA; Bruno, un rechazo y una petición sin sesión por operación |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (abrir, recordar, baja rechazada y aceptada, seguimiento y paso de ronda) |
| Tiempos con un usuario, dentro de `make test` | `p95_of_the_renewal_is_below_500_ms_for_reads_and_1_s_for_writes` |

**Prueba de carga** (26 dic 2026, `make load`). Entorno: contenedor de la nube con 4 vCPU (Xeon a 2,30 GHz) y 15 GB,
**todo en la misma máquina** (backend, PostgreSQL 17, OpenFGA sobre otro PostgreSQL y el propio cliente), 10 conexiones
por módulo como en producción. 200 grupos, 16 000 educandos; los 200 abren la renovación y 600 familias renuevan a dos
hijos cada una mientras la coordinación mira el seguimiento: 32 usuarios a la vez, sin pausas entre peticiones, 13 797
peticiones en 73 s (189/s).

| ms | n | p50 | p95 | p99 | máx. |
|---|---|---|---|---|---|
| **Lecturas** (objetivo p95 < 500) | 6199 | 148 | **378** | 483 | 783 |
| **Escrituras** (objetivo p95 < 1000) | 7598 | 165 | **309** | 395 | 662 |
| Inicio de la familia | 1200 | 282 | 480 | 590 | 783 |
| Resumen del kraal | 600 | 329 | 403 | 440 | 483 |
| Renovación de la familia | 2400 | 154 | 263 | 331 | 563 |
| Ficha de salud | 1200 | 65 | 127 | 174 | 211 |
| Ronda con vista previa | 199 | 58 | 118 | 154 | 207 |
| Seguimiento | 600 | 44 | 70 | 85 | 96 |
| Guardar un paso | 4800 | 191 | 332 | 411 | 662 |
| Completar | 1200 | 162 | 287 | 367 | 578 |
| Abrir la renovación | 199 | 88 | 167 | 197 | 234 |
| Elegir grupo | 1399 | 35 | 98 | 132 | 260 |

Se cumple, pero **el inicio de la familia va justo** (480 ms de p95). En la primera medición era de 585 ms, tapado por el
total (464 ms): el proveedor `renewal` calculaba la renovación entera, y ahora solo mira lo que enseña el inicio. Lo que
queda son las comprobaciones de OpenFGA, una a una, de los proveedores del 09; agruparlas en una sola llamada es la
siguiente mejora. No es una prueba en el entorno de producción, que está por elegir. El paso de ronda de los 200
grupos tardó 0,6 s, y 9,4 s con los permisos ya movidos.

Resultados (26 dic 2026): `make test`: 334 pruebas del backend, 0 fallos (17 en `RoundTurnoverAndWithdrawalTest`),
contratos 7/7, herramientas 4/4. `make up && make seed` y `make bruno` dos ejecuciones seguidas en verde: familia 314
peticiones y 677 asserts, kraal 495 y 970, recorridos 315 y 552. `make bruno-coverage`: 126/126 operaciones, 1124
peticiones.

Supuestos S136 a S146. Cosas que conviene saber:

- **Por confirmar con el producto:** quien no renovó sigue en su sección hasta que alguien tramite su baja (S138), y una
  baja puesta por error no se puede deshacer desde la API (S141).
- El seguimiento de la renovación enseña también a quien se fue desde que se abrió, aunque su último día sea anterior.
- El paso de ronda mueve los permisos con eventos: durante unos segundos la sección anterior sigue viendo a quien pasa.
  Si un evento agota los reintentos queda la alerta de siempre en el log.
- Un `groups.guardian-linked.v1` atrasado (reintento) que se entregara después del cambio de sección devolvería la
  relación con la sección antigua. Es raro y no se ha resuelto.
- La fecha de Bruno con el reloj movido pasa del 1 de septiembre al 1 de junio de 2027 para que la tarea no abra las
  rondas de la semilla ([bruno.md](bruno.md)). En las pruebas de integración la tarea está parada y se llama a mano.
- Las pruebas de tiempo y carga usan grupos inventados propios (`SyntheticGroups`), que borran al terminar.

### 10 · parte 3: diseño previo (referencia)

- `POST /v1/kraal/members/{id}/withdrawal` (secretaría y coordinación de grupo): cierra la pertenencia con fecha, sin
  borrar el historial, deja la renovación `not_continuing` como tramitada (ya no reversible) y publica
  `groups.person-withdrawn.v1` (solo ids). Lista de «no continúan» para la secretaría (filtro del seguimiento).
- «Recordar»: correo genérico, uno al día por cuenta y ronda, como los recordatorios del 08 (tabla propia).
- Ampliar la fecha límite con la renovación abierta (solo `renewalDeadline`).
- Paso de ronda: cuando llega el inicio de la ronda nueva (tarea del módulo, en la zona del grupo), la abierta pasa a
  `closed`, la planificada con renovación abierta a `open` y los topes de `round_section` a `section.capacity`.
  Decidir si lo hace la tarea o un botón de la coordinación (supuesto nuevo).
- «La ronda anterior sigue consultable, con sus firmas»: prueba con el reloj movido tras el paso de ronda (historial de
  firmas y rondas).
- Prueba de carga: 200 grupos abren la misma tarde, lecturas p95 < 500 ms y escrituras < 1 s. Propuesta: una prueba
  JUnit etiquetada (fuera de `make test`) que crea 200 grupos sintéticos por SQL y lanza peticiones concurrentes, y una
  medición p95 más pequeña dentro de `make test`, como las del 09.

---

## 09 · Inicio y pendientes

### 09 · rendimiento del inicio (28 dic 2026, hecho)

El p95 de `GET /v1/family/home` en `make load` baja de 666–748 ms a **341–360 ms**, en la misma máquina. La respuesta, los
permisos y el contrato no cambian, y no hay migraciones.

**En qué se iba el tiempo.** Medido con una sonda que no está en el repositorio, en una pasada de carga, por inicio:

| Media por inicio | Antes | Después |
|---|---|---|
| Total en el servidor | 495 ms | — |
| Esperar una conexión libre y abrir la transacción | 396 ms, 19 transacciones | 165 ms, 8 transacciones |
| De ellas, en `groups` | 9 | 3 |
| Consultas SQL | 60 ms, 46 | 35 ms, 26 |
| OpenFGA | 19 ms, 1,5 llamadas, con una conexión retenida | 16 ms, 1 llamada, sin retener ninguna |
| CPU de su hilo | 6 ms | — |

El pool de `groups` (10 conexiones para 32 usuarios) estaba ocupado al 97 %, y más de la mitad de ese tiempo era esperar a
OpenFGA con la conexión abierta, sobre todo en la renovación, que preguntaba una a una. **Entorno:** la máquina va al 90 %
de sus 4 núcleos; OpenFGA con su base gasta cerca de 1, PostgreSQL 0,85, y el resto son la JVM (backend y cliente) y el
proxy de Docker. Por eso no se han paralelizado los proveedores (S103): pedirían más conexiones a la vez a un pool ya lleno.
No faltaba ningún índice que se note en esta prueba.

**Cambios, medidos uno a uno** (una pasada cada uno, con la sonda; p95 del inicio en ms):

| Cambio, acumulado | Inicio | Lecturas |
|---|---|---|
| Sin cambios (3 pasadas, sin sonda) | 748, 716, 730 | 590, 589, 572 |
| A. Personas, vínculos y zona horaria, una vez por petición (`RequestMemo`, `Reads.mine`) | 626 | 573 |
| B. La renovación pregunta a OpenFGA de una vez y suelta antes la conexión | 561 | 549 |
| C. Lo primero que mira cada área, en una sola transacción (`HomeReads`); OpenFGA, fuera de ella | 379 | 529 |
| D. A OpenFGA, solo lo que hace falta y sin repetir en la petición | 355 | 540 |

`RequestMemo` no es una caché: vive en el hilo mientras se responde un inicio, va por cuenta y grupo, y se vacía al acabar.
Si falla la lectura conjunta de `HomeReads`, cada área lee por su cuenta y solo falta la que falla.

**`make load` antes y después**, sin sonda. Contenedor de la nube, 4 procesadores Xeon a 2,10 GHz y 15 GB, compartidos por
backend, PostgreSQL, OpenFGA y el cliente. Es más lento que el de las medidas del 11 (514 ms): no se pueden comparar. La
cuarta de «antes» se intercaló entre las de «después», para ver si la máquina había cambiado.

Las tres últimas de «después» son ya con el código final, fusionado con el cambio del tablón (`91fb152`).

| p95 (ms) | Antes: 1 | 2 | 3 | 4 | Después: 1 | 2 | 3 | Final: 1 | 2 | 3 |
|---|---|---|---|---|---|---|---|---|---|---|
| **Inicio de la familia** (objetivo < 500) | 748 | 716 | 730 | 666 | 346 | 350 | 341 | **342** | **360** | **357** |
| Inicio, máximo | 1146 | 1082 | 1273 | 992 | 573 | 557 | 521 | 549 | 555 | 590 |
| **Lecturas** (objetivo < 500) | 590 | 589 | 572 | 539 | 521 | 511 | 526 | **492** | **518** | **507** |
| **Escrituras** (objetivo < 1000) | 485 | 463 | 460 | 433 | 430 | 413 | 419 | **426** | **436** | **426** |
| Renovación | 411 | 382 | 396 | 367 | 333 | 317 | 332 | 324 | 341 | 341 |
| Resumen del kraal | 634 | 691 | 606 | 599 | 689 | 683 | 700 | 679 | 691 | 673 |
| Guardar un paso | 520 | 496 | 491 | 456 | 454 | 440 | 443 | 450 | 461 | 448 |
| `make load` | falla | falla | falla | falla | falla | falla | falla | pasa | falla | falla |

**En esta máquina `make load` sigue fallando casi siempre, antes y después** (de las seis pasadas de después, una pasa),
por el conjunto de las lecturas (492–526 ms). La comprobación nueva, solo del inicio, pasa en las seis. Lo que queda por encima es el **resumen del kraal**, que no se ha tocado: 15
llamadas a OpenFGA por petición y unos 390 ms esperándolas. Su p95 sale algo peor que antes (673–700 frente a 599–691): los
32 usuarios no hacen pausas, así que al responder antes el inicio hay más peticiones a la vez para la misma CPU (S186).
**Resuelto después:** ver «09 · rendimiento del resumen del kraal».

**Qué frena ahora el inicio:** las 3 esperas por una conexión de `groups`, unos 160 ms. La ocupa sobre todo guardar los pasos
de la renovación, que todavía pregunta a OpenFGA dentro de su transacción. Con un periodo de actualización abierto, que esta
prueba no tiene, `update-periods` también pregunta una a una (S187).

| Qué se comprueba | Prueba |
|---|---|
| Lo leído no pasa a otra petición, cuenta, grupo ni hilo; un fallo no se recuerda | `RequestMemoTest` |
| Dos grupos a la vez, 200 inicios con 16 hilos, sin mezclarse | `FamilyHomeTest.two_groups_at_once_never_mix` |
| Un derecho retirado en OpenFGA se nota en el inicio siguiente | `FamilyHomeTest.a_right_withdrawn_is_noticed_in_the_next_home` |
| Con la tabla de un área ilegible, solo falta esa área (cinco áreas) | `FamilyHomeTest.with_the_table_of_one_area_unreadable_only_that_area_is_missing` |
| El inicio por sí solo, por debajo de 500 ms | `RenewalLoadTest` (`make load`) |

La respuesta de antes y la de ahora se compararon para todas las cuentas de la semilla en cada uno de sus grupos (el inicio,
con y sin `memberId`, la renovación, los periodos y los hijos): iguales, salvo las horas. Esa comparación no está en el
repositorio.

**Resultados (28 dic 2026)**, con el código fusionado: `make test`, 544 pruebas del backend, 0 fallos y 0 saltadas (6 nuevas de esta
tarea), contratos 7/7 y herramientas de Bruno 4/4. `make up && make seed`, bien. `make bruno`, dos veces seguidas en verde y
con las mismas cifras: familia 392 peticiones y 803 comprobaciones, kraal 602 y 1170, recorridos 354 y 607.
`make bruno-coverage`: 155 de 155 operaciones, 1348 peticiones. Ninguna prueba existente se ha relajado. Maven Central volvió
a responder 429: se usó el espejo de siempre, solo en la máquina de la sesión.

### 09 · inicio sin áreas fijas (28 dic 2026, hecho)

Refactorización pedida en S188: un área nueva entra en el inicio, y es rápida, sin tocar `HomeReads`, `FamiliesJdbc` ni las
demás áreas. La respuesta, los permisos y el contrato no cambian, y no hay migraciones. Condición del usuario: solo si no viola
ninguna regla de SOLID, ni patrones de arquitectura, ni convenciones.

**Cómo queda**

- `HomeFirstRead` (interna de `groups`): lo primero que mira un área. La cumplen cinco proveedores de `PendingProviders`: salud,
  cambios de datos, inscripciones, periodos y renovación. `DocumentsProvider` no, porque no tiene una primera lectura propia:
  parte de las personas de la cuenta, que se leen siempre.
- `HomeReads` recibe `List<HomeFirstRead>` por el constructor y las hace en una sola transacción de solo lectura, tras las
  personas de la cuenta y el nombre del grupo, que son de todo inicio. Las llamadas estáticas entre áreas ya no existen.
- `HomeReadAhead` (pública, de `groups`): quien compone el inicio pide el adelanto, `HomeController`, y lo hace en una línea a la
  vista. No devuelve nada, así que no puede filtrar datos, y sin ella el inicio dice lo mismo, más despacio.
- `Families.managedPeople()` solo dice a quién gestiona la cuenta, y `FamiliesJdbc` ya no depende de `HomeReads`.

**Qué hace un área nueva de `groups`:** en la clase de su `PendingProvider`, cumplir `HomeFirstRead` con una lectura que se recuerde
en `RequestMemo` y que no pregunte permisos, y declarar su bean con su propia clase, no como `PendingProvider`. **Si es de otro
módulo (12 y 13)**, basta con su `PendingProvider`: las conexiones de `groups` no son las suyas.

**Descartado:** añadir el método a `PendingProvider` (obligaría a `activities` a cumplir algo que solo necesita `groups`); que
`managedPeople()` siguiera pidiéndolo con otro nombre (`FamiliesJdbc` seguiría atada al inicio); y que lo pidiera la primera
área que se consulte (las personas se leen antes: una transacción más).

**Un solo cambio, y solo cuando algo falla:** antes la lectura conjunta solo toleraba errores de base de datos; ahora tolera
cualquiera, porque un área nueva puede fallar de otra forma. Quedarse sin conexiones libres sigue siendo un fallo de todo el
inicio, como antes. Con una tabla ilegible, las áreas que van detrás leen por su cuenta. Como el orden ha cambiado, el inicio
abre entonces entre 1 y 2 conexiones menos, salvo si falla la de rondas: 2 más.

| Qué se comprueba | Prueba |
|---|---|
| Un área que solo conoce la prueba, con su clase y su bean sobre la configuración real de `groups`, se lee con las demás en una sola conexión, y ninguna vuelve a leer | `HomeReadsTest.a_new_area_is_read_with_the_others_just_by_adding_its_class_and_its_bean` |
| Si un área falla, por SQL o por otra causa, las demás responden | `HomeReadsTest.an_area_that_fails_in_any_way_does_not_take_the_others_down`; `FamilyHomeTest.with_the_table_of_one_area_unreadable_only_that_area_is_missing` (de antes) |
| No se pregunta a OpenFGA dentro de la transacción | `HomeReadsTest.permissions_are_not_asked_while_the_connection_is_held` |
| Nada se guarda para el inicio siguiente; sin grupo activo no se lee nada | `HomeReadsTest` (2 pruebas) |
| El inicio completo usa 2 conexiones de `groups`, 3 con una renovación abierta | `FamilyHomeConnectionsTest` |
| El inicio no conoce áreas; solo él pide el adelanto; `HomeReads` no conoce áreas; una primera lectura no llama a los permisos; los beans de las áreas dicen su clase | `ArchitectureTest` (5 reglas nuevas) |

Las cinco reglas se comprobaron estropeando el código a propósito, y fallan cuando deben. La de los permisos solo ve las llamadas
directas de `firstRead`; lo demás lo cubre `HomeReadsTest`.

**La respuesta es la misma.** Se compararon 113 inicios del código de antes y del nuevo: las 12 cuentas de la semilla en cada
uno de sus grupos y sin grupo, sin `memberId`, con el de cada persona suya y con uno ajeno (404); todo ello con la semilla tal cual y con una
renovación abierta; y tres cuentas con siete tablas ilegibles, una a una. Iguales, salvo las horas y el `id` de los errores 500.

**El trabajo es el mismo**, petición a petición, con la semilla y con la renovación abierta. Media de 46 inicios en cada caso:

| Por inicio | Antes | Final |
|---|---|---|
| Llamadas a OpenFGA | 1,22 | 1,22 |
| Transacciones, todos los módulos: semilla / con renovación | 7,67 / 8,00 | 7,67 / 8,00 |
| De ellas, en `groups` | 3,37 / 3,70 | 3,37 / 3,70 |
| Sentencias SQL (una familia de prueba con renovación) | 54 | 54, las mismas en otro orden |

**`make load`**, seis pasadas con cada código, sin tocar escenario ni umbrales. Las tres primeras de cada uno van seguidas; las otras,
intercaladas. Contenedor de la nube, 4 procesadores Xeon a 2,30 GHz y 15 GB, compartidos con PostgreSQL, OpenFGA y el cliente.
**Las doce pasan.** La máquina va más lenta que en el apartado siguiente: no se pueden comparar.

| ms | Antes: 1 | 2 | 3 | 4 | 5 | 6 | Media | Final: 1 | 2 | 3 | 4 | 5 | 6 | Media |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Inicio de la familia, p95** (objetivo < 500) | 319 | 315 | 303 | 269 | 335 | 323 | 311 | 336 | 317 | 339 | 280 | 306 | 348 | 321 |
| Inicio, mediana | 187 | 193 | 182 | 169 | 195 | 186 | 185 | 199 | 195 | 203 | 169 | 192 | 210 | 195 |
| Inicio, p99 | 389 | 398 | 381 | 339 | 416 | 406 | 388 | 439 | 370 | 407 | 352 | 396 | 428 | 399 |
| Inicio, máximo | 557 | 463 | 496 | 438 | 532 | 553 | 506 | 641 | 482 | 538 | 487 | 551 | 530 | 538 |
| **Lecturas, p95** (objetivo < 500) | 327 | 318 | 312 | 285 | 344 | 318 | 317 | 334 | 306 | 321 | 292 | 331 | 342 | 321 |
| Lecturas, máximo | 641 | 647 | 624 | 503 | 640 | 642 | 616 | 641 | 568 | 598 | 510 | 787 | 573 | 613 |
| **Escrituras, p95** (objetivo < 1000) | 407 | 381 | 379 | 343 | 417 | 387 | 386 | 405 | 383 | 397 | 361 | 393 | 424 | 394 |
| Escrituras, máximo | 854 | 816 | 966 | 922 | 796 | 722 | 846 | 890 | 771 | 908 | 744 | 845 | 856 | 836 |
| Renovación, p95 | 329 | 288 | 305 | 269 | 323 | 304 | 303 | 319 | 293 | 303 | 273 | 315 | 327 | 305 |
| Resumen del kraal, p95 | 395 | 423 | 413 | 384 | 439 | 421 | 412 | 413 | 376 | 392 | 375 | 440 | 433 | 405 |
| Seguimiento de la renovación, p95 | 127 | 132 | 126 | 113 | 135 | 123 | 126 | 137 | 118 | 125 | 110 | 130 | 127 | 124 |
| Ficha de salud, p95 | 186 | 174 | 168 | 156 | 194 | 169 | 174 | 181 | 173 | 183 | 160 | 174 | 188 | 176 |
| Guardar un paso, p95 | 432 | 405 | 403 | 363 | 442 | 405 | 408 | 433 | 408 | 420 | 384 | 418 | 445 | 418 |
| Completar, p95 | 378 | 345 | 348 | 327 | 395 | 362 | 359 | 358 | 354 | 369 | 316 | 370 | 396 | 360 |

**¿Es más lento el inicio?** En la carga, su p95 sale de media 10 ms peor (321 frente a 311), dentro de lo que varían dos pasadas
iguales (de 269 a 335 con el código de antes). Como no bastaba para descartarlo, se midió aparte: una sola persona, 5000 inicios por
ejecución, ocho ejecuciones intercaladas de cada copia, y una segunda copia del código de antes como control.

| Media de 8 ejecuciones (ms) | Antes | Antes, segunda copia | Final |
|---|---|---|---|
| Inicio, media | 9,8 | 10,3 | 10,1 |
| Inicio, mediana | 9,3 | 9,9 | 9,7 |
| Inicio, p95 | 13,3 | 14,0 | 14,1 |
| p95, peor ejecución | 15,5 | 17,4 | 18,9 |

El código nuevo se diferencia del de antes lo mismo que dos copias iguales entre sí. Una medida previa, de cuatro ejecuciones y sin
control, había dado 1 ms más (13,2 frente a 12,2), y fue el motivo de repetirla así.

**Una prueba intermitente, de antes.** `RoundTurnoverAndWithdrawalTest.the_reminder_is_one_a_day_…` falló una vez en `make test`.
`ProductionProfileTest` arranca otro backend sobre la misma base de datos, con la cola de notificaciones en marcha cada 2 s, y
seguía vivo al acabar: a veces enviaba él el correo que la otra prueba esperaba. Se reprodujo con el código de antes, alargando la
espera. Ahora ese contexto se cierra al terminar su clase (`@DirtiesContext`). Ninguna comprobación ha cambiado.

**Resultados (28 dic 2026).** `make test`: 567 pruebas del backend, 0 fallos y 0 saltadas (11 nuevas), contratos 7/7 y
herramientas de Bruno 4/4. `make up && make seed`, bien. `make bruno`, dos veces seguidas en verde (código de salida 0) y con las
mismas cifras: familia 392 peticiones y 803 comprobaciones, kraal 602 y 1170, recorridos 354 y 607. `make bruno-coverage`: 155 de
155 operaciones, 1348 peticiones. Las comparaciones y medidas aparte no están en el repositorio.

### 09 · rendimiento del resumen del kraal (28 dic 2026, hecho)

`GET /v1/kraal/summary` pregunta a OpenFGA **6 veces por petición en vez de 15**. En la misma máquina, su p95 en `make load`
baja de 450–463 ms a **302–329 ms**, y el del conjunto de las lecturas, de 331–346 a **240–254 ms**. La respuesta, los
permisos y el contrato no cambian, y no hay migraciones. Condición del usuario: solo si no rompe SOLID, la arquitectura ni las
convenciones.

**En qué se iba el tiempo.** Con una sonda que no está en el repositorio, media de 600 resúmenes, una pasada por variante:

| Acumulado | Llamadas a OpenFGA | Espera por ellas | Esperas por conexión | Total en el servidor | p95 del resumen | p95 de lecturas |
|---|---|---|---|---|---|---|
| Sin cambios | 15 | 298 ms | 9, 40 ms | 354 ms | 493 | 350 |
| A. `objectsWith` y las comprobaciones, una vez por petición (`RequestMemo`) | 8 | 145 ms | 9, 62 ms | 226 ms | 333 | 255 |
| B. Las secciones y el cargo de las inscripciones, en una sola llamada (`EnrollmentScope`) | 6 | 110 ms | 9, 73 ms | 204 ms | 296 | 238 |

Eran 8 comprobaciones sueltas, repetidas entre inscripciones y lista de espera, y 7 `objectsWith`, de los que solo 4 eran
distintos. Con más secciones se ahorra más: antes eran dos llamadas más por cada sección.

**Descartado:** juntar las 9 transacciones. Son unos 40–70 ms, y la forma que hay (una clase como `HomeReads`, que lea
primero lo de todas las áreas) obligaría a tocarla al añadir un área, que es lo que la condición no permite. (`HomeReads` ya no
es así: ver «09 · inicio sin áreas fijas».) S187 no afecta al
resumen: ninguna de sus preguntas a OpenFGA retiene una conexión.

**Dónde se decide.** Cada cola del resumen usa ahora la misma regla de permisos que su bandeja, no una copia: `EnrollmentScope`
(inscripciones y lista de espera), `DocumentAccess.Reviewable`, `HealthRecordsJdbc.reviewable` y
`MemberDataChangesJdbc.reviewable`. Sigue siendo propio de cada cola el SQL que cuenta, porque la bandeja carga filas y el
resumen no; que coincidan lo comprueba `KraalSummaryTest` con cada cargo de la semilla.

**`make load` antes y después**, sin sonda. Contenedor de la nube, 4 procesadores Xeon a 2,30 GHz y 15 GB, compartidos por
backend, PostgreSQL, OpenFGA y el cliente. **Es más rápido que el de «rendimiento del inicio»**: aquí el código de antes ya
pasaba. Para comprobar el caso que fallaba se repitió con dos de los cuatro núcleos ocupados a propósito («lenta»), una pasada
con cada código; ahí sí se reproduce el fallo. No se ha tocado el escenario, los usuarios ni los umbrales.

| p95 (ms) | Antes: 1 | 2 | 3 | Final: 1 | 2 | 3 | Lenta, antes | Lenta, final |
|---|---|---|---|---|---|---|---|---|
| **Lecturas** (objetivo < 500) | 344 | 346 | 331 | **240** | **243** | **254** | **551** | **358** |
| **Resumen del kraal** | 450 | 463 | 451 | **302** | **312** | **329** | 716 | **460** |
| Resumen, máximo | 557 | 551 | 558 | 411 | 381 | 434 | 859 | 796 |
| **Inicio de la familia** (objetivo < 500) | 233 | 228 | 239 | 236 | 235 | 237 | 360 | 368 |
| Inicio, máximo | 327 | 453 | 381 | 336 | 434 | 434 | 652 | 594 |
| **Escrituras** (objetivo < 1000) | 284 | 288 | 286 | 289 | 297 | 304 | 435 | 447 |
| Renovación | 227 | 227 | 235 | 224 | 235 | 247 | 341 | 347 |
| Guardar un paso | 302 | 306 | 302 | 305 | 314 | 320 | 462 | 480 |
| Seguimiento de la renovación | 83 | 80 | 85 | 97 | 94 | 95 | 107 | 139 |
| `make load` | pasa | pasa | pasa | pasa | pasa | pasa | **falla** | **pasa** |

El inicio no cambia: la diferencia (unos 3 ms de media, 8 en la lenta) es menor que la que hay entre dos pasadas iguales. El
seguimiento sube unos 13 ms (32 en la lenta) y las escrituras unos 11 (12 en la lenta), lejos de su objetivo. Lo más probable
es que, sin pausas entre peticiones, al responder antes el resumen haya más a la vez; no se ha medido aparte.

| Qué se comprueba | Prueba |
|---|---|
| Cada cargo de la semilla, también quien no decide nada, ve sus áreas y los números de sus bandejas | `KraalSummaryTest.every_position_of_the_seed_gets_its_areas_with_the_numbers_of_its_inboxes` |
| Un permiso retirado en OpenFGA se nota en la petición siguiente | `KraalSummaryTest.a_permission_withdrawn_is_noticed_in_the_next_summary` |
| Dos grupos a la vez, 210 resúmenes con 16 hilos, sin mezclarse | `KraalSummaryTest.two_groups_at_once_never_mix` |
| Con la tabla de un área ilegible, solo falta esa (inscripciones y lista de espera comparten tabla) | `KraalSummaryTest.with_the_table_of_one_area_unreadable_only_that_area_is_missing` |
| La misma lista se pide una vez por petición; otra cuenta, grupo, relación o tipo es otra pregunta; un fallo no se recuerda | `OpenFgaPermissionsTest` |
| El BFF no decide permisos, el resumen no conoce módulos, solo los `GET` del BFF abren un `RequestMemo` y las dependencias no van por campo | `ArchitectureTest` (4 reglas nuevas) |

Las pruebas nuevas del resumen pasan también con el código de antes: fijan lo que no podía cambiar. Además se compararon el
resumen y las bandejas de las 12 cuentas de la semilla en los dos grupos (168 respuestas) con el código de antes y el de ahora:
iguales, salvo las horas. Esa comparación no está en el repositorio.

**Resultados (28 dic 2026).** `make test`: 556 pruebas del backend, 0 fallos y 0 saltadas (12 nuevas), contratos 7/7 y
herramientas de Bruno 4/4. `make up && make seed`, bien. `make bruno`, dos veces seguidas en verde (código de salida 0) y con
las mismas cifras: familia 392 peticiones y 803 comprobaciones, kraal 602 y 1170, recorridos 354 y 607.
`make bruno-coverage`: 155 de 155 operaciones, 1348 peticiones. Ninguna prueba existente se ha tocado ni relajado.

### 09 · parte 1: inicio de la app de familias (hecha)

`GET /v1/family/home` (`bff/family/HomeController`) une los pendientes de todos los `PendingProvider` (interfaz común
en `platform/pending`, S98) y responde: saludo (`greetingName`), grupo, `people` y `showSelector` (S104), `pending`
(total y filas), `inGroupHands`, `complete`, `unavailable`, `upToDate` y `generatedAt` (S106). Nada se guarda: cada
lectura calcula el estado real, así que firmar, entregar o revisar se refleja en la siguiente lectura de cualquier
tutor. El BFF solo compone: vuelve a comprobar el derecho de cada fila con `Families.managedPeople()` (S99), filtra
por `memberId`, ordena (vencidos, fecha límite, obligatorios, antigüedad) y agrupa por tipo y documento («Firmar
normas · Alba y Bruno»). Un proveedor que falla va a `unavailable` y nunca se dice «al día» (S103).

Módulo `groups` (`PendingProviders`, `PendingScope`), un proveedor por área: `documents` (falta, caducado o rechazado
con `documents`; leer y firmar sin firmar con `sign`; entregas en revisión con `view` o `documents`), `health` (cambio
de ficha en revisión, sin detalle, con `view_health`), `data-changes` (solicitud de datos del 08 en revisión) y
`enrollments` (borrador de la cuenta como pendiente; enviada o en espera, en manos del grupo; en cualquier grupo y sin
grupo activo, S102). Interfaces públicas nuevas: `Families.managedPeople()` y `Groups.name()`. Contrato
`contracts/openapi/groups.yaml` 0.9.0 (1 operación y 9 tipos); sin migraciones, eventos ni cambios en OpenFGA.
Pruebas: `TestSetup.TestPendingProvider` (clave `test`, solo en pruebas) puede fallar a propósito o hacer de proveedor
de pagos del 13 que no filtra.

| Criterio | Prueba (`FamilyHomeTest` salvo otra indicación) |
|---|---|
| Firmar un documento lo quita de la lista al volver, sin recargar a mano | `signing_a_document_removes_it_from_the_list_also_in_the_other_guardians_app`; Bruno `journeys/05-sign-consents/12-home-to-sign` y `23-home-signed` |
| Si lo firma Javier, desaparece también en la app de Ana | La misma prueba: firma el padre y desaparece para la madre, fila agrupada de dos hijos que pasa a uno |
| Un tutor sin derecho de pagar no ve pagos pendientes | `a_guardian_without_the_pay_right_sees_no_payments_and_each_right_shows_its_own` (proveedor de prueba de pagos que no filtra; también sin `sign` ni `documents`). Con pagos reales, en el 13 |
| «En revisión» nunca cuenta como pendiente | `under_review_never_counts_as_pending_and_a_rejection_comes_back_as_pending` (documento y datos; el rechazo vuelve como `document-rejected` sin el motivo); Bruno `journeys/04-deliver-and-review/12`, `17`, `22`, `28` y `family/10-home/02-ana-home` |
| Con un proveedor caído, la pantalla carga el resto y no dice «Estás al día» | `with_a_provider_down_the_rest_loads_and_it_never_says_up_to_date`; `LogWithoutPersonalDataTest` (el mensaje de la excepción, con un nombre, no llega ni al registro ni a la respuesta). Bruno no puede tumbar un proveedor: solo en pruebas |
| p95 por debajo de 500 ms con 3 hijos y 20 pendientes | `p95_is_below_500_ms_with_3_children_and_20_pending` (12 pendientes reales de 3 hijos y 8 pagos del proveedor de prueba; 40 lecturas tras 5 de calentamiento, en el contenedor de pruebas con PostgreSQL y OpenFGA reales) |
| Cada fila abre la gestión correcta, con el hijo ya elegido | `each_row_leads_to_the_right_place_with_the_person_already_chosen` (sigue cada `target` hasta su ruta y espera 200; las del titular, a `/me`); `an_enrollment_draft_…` (destino de la inscripción) |
| Selector: «Todos» y filtro por hijo; sin selector con uno solo | `the_selector_filters_by_one_person_and_only_appears_with_more_than_one`; Bruno `family/10-home/03-ana-home-lucia`, `04-ana-home-other-child`, `08-sofia-home` |
| Orden: vencidos, fecha límite, obligatorios, antigüedad | `the_order_is_overdue_then_deadline_then_mandatory_then_age` (tarjeta caducada con el reloj local) |
| Borrador de inscripción solo para quien lo empezó | `an_enrollment_draft_is_pending_only_for_who_started_it_and_shows_without_a_group`; sin nombre todavía, `a_draft_without_a_name_yet_is_shown_without_it` |
| Pendientes de salud sin detalle | `health_changes_under_review_carry_no_detail`; Bruno `02-ana-home` (sin contenido, mensajes ni notas) |
| Fuga entre grupos | `another_group_never_sees_anything_of_a_family` (Iván en Drago y Ana en Brezo); Bruno `10-leak-ivan-home`, `11-leak-ivan-lucia` |
| Permisos (puede, no puede, sin sesión) | `who_can_use_the_home_and_who_cannot` (401, 426, 400 sin versión, persona del kraal sin hijos: vacío), `without_any_right_on_a_child_…`; Bruno `06-old-app`, `12-no-session-home` |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (inicio completo y con un proveedor que falla con un nombre en el mensaje) |

Fuera del servidor (app): actualizar al volver, al deslizar y tras cada gestión; guardar la última copia con su hora;
el texto de cada fila. Sin pantallas en esta tarea.

Resultados (22 dic 2026), ya fusionado con el 08 parte 2 y con el entorno recreado desde cero (`make clean`, `make up`,
`make seed`): `make test`: 269 pruebas del backend, 0 fallos (14 en `FamilyHomeTest`), contratos 7/7, herramientas
4/4. `make bruno`, dos ejecuciones completas seguidas en verde: familia 292 peticiones y 635 asserts, kraal 376 y 749,
recorridos 268 y 480. `make bruno-coverage`: 111/111 operaciones, 936 peticiones. (Antes de fusionar: 254 pruebas y
104/104 operaciones, también en verde.)

Supuestos S98 a S106. Cambios fuera del 09 que conviene saber:

- La carpeta de familias es `family/10-home` (el 08 parte 2 ocupó `09-update-periods`). Recorridos 04 y 05 renumerados al insertar las lecturas del inicio (04: 12, 17, 22 y 28; 05: 12 y 23).
- `Families` gana `managedPeople()` y `Groups` gana `name()`: quien implemente esas interfaces en pruebas tiene que
  añadirlos.
- El criterio de pagos no se puede probar con datos reales hasta el 13; el proveedor de tesorería tendrá que filtrar
  por `can_pay` en su módulo y declarar `requiredRight: pay`.

### 09 · parte 2: resumen del kraal y «Datos por confirmar» (hecha)

**Resumen del kraal**, `GET /v1/kraal/summary` (`bff/kraal/SummaryController`, segundo paso obligatorio como todo
`/v1/kraal`): lo que espera una decisión de **esta persona**, por área, cada una con `count`, `oldestSince` (el envío
más antiguo) e `inbox` (`name` de la bandeja y `filter` con sus parámetros, p. ej. `{"name": "documents", "filter":
{"status": "submitted"}}`), para que la web abra la bandeja ya filtrada. Áreas, siempre en este orden: `enrollments`,
`waitlist`, `link-requests` (S107), `documents`, `health` y `data-changes`. Un área que la persona no decide no aparece;
la tesorería y un scouter reciben una lista vacía (S108). Un área que falla va a `unavailable` y `complete` pasa a falso.

Interfaz común `ReviewQueueProvider` en `platform/pending` (clave, orden y `queue()`), un proveedor por bandeja en
`groups` (`ReviewQueues`): mismas relaciones de OpenFGA que la bandeja (ListObjects una vez por relación) y una sola
consulta `count(*)` con la fecha más antigua, sin cargar filas, sobre los índices de bandeja que ya había (sin
migración nueva).

**Pendiente «Datos por confirmar»** (S105, S109): proveedor `update-periods` en `groups`
(`PendingProviders.UpdatePeriodsProvider`) sobre `UpdatePeriods.myPeriods()`: un `update-confirmation` por educando de
un periodo abierto sin respuesta, solo si la cuenta puede responder (S92), `requiredRight: documents`, obligatorio,
fecha límite del periodo, sin `reference`, destino `update-period` con el periodo en `target.referenceId`. El BFF
agrupa ahora por `reference` o, sin ella, por `target.referenceId`: los hijos del mismo periodo son una fila y dos
periodos son dos filas.

Contrato `contracts/openapi/groups.yaml` 0.10.0: una operación (`viewKraalSummary`) y 3 tipos (`KraalSummary`,
`SummaryArea`, `SummaryInbox`); descripciones del inicio con el tipo y el destino nuevos. Sin migraciones, eventos ni
cambios en OpenFGA. Pruebas: `TestSetup.TestReviewQueue` (clave `test`, solo en pruebas) puede fallar a propósito.

| Criterio | Prueba |
|---|---|
| Resumen con lo que espera una decisión de esta persona, con número, antigüedad y enlace a la bandeja filtrada | `KraalSummaryTest.each_area_is_what_its_inbox_shows_for_each_position` (coordinación de grupo, secretaría, coordinación de tropa y Drago: cada número y fecha más antigua igual a la bandeja que enlaza, con su filtro); Bruno `kraal/10-summary/07` a `18` |
| La secretaría no cuenta lo médico ni la salud; decidir baja el número al momento | `the_secretary_does_not_count_medical_documents_nor_health_and_deciding_lowers_the_number_at_once` (tarjeta sanitaria y DNI, aprobar, rechazar y resolver datos); Bruno `journeys/04-deliver-and-review/13`, `20` y `24` (sube al entregar, baja al decidir) |
| Con un área caída se muestra el resto y nunca «nada pendiente» | `with_an_area_down_the_rest_loads_and_it_never_says_complete`; `LogWithoutPersonalDataTest` (el mensaje con un nombre no llega al registro ni a la respuesta) |
| p95 | `p95_is_below_500_ms_with_100_open_requests` (100 solicitudes de datos abiertas, 40 lecturas tras 5 de calentamiento) |
| Fuga entre grupos | `another_group_never_counts_anything_of_brezo` (lo que entrega una familia de Brezo no mueve nada en Drago); Bruno `kraal/10-summary/21-leak-tomas`, `22` |
| Permisos (puede, no puede, sin sesión) | `who_can_read_the_summary_and_who_cannot` (401 sin sesión, 403 `second-factor-required` sin segundo paso, tesorería y scouter sin áreas); Bruno `19-elena`, `20-raul`, `23-ana-on-kraal`, `24-no-session` |
| Datos por confirmar: pendiente para quien puede responder hasta que responde cualquiera | `FamilyHomeTest.data_to_confirm_is_pending_for_who_can_answer_until_any_guardian_answers` (una fila para dos hijos, fecha límite, el padre sin `documents` no lo ve, filtro por hijo, dos periodos, cerrar) y `an_answer_by_the_other_guardian_removes_it_for_both` (y Drago no lo ve); Bruno `journeys/07-update-period/17-home-data-to-confirm` y `24-home-confirmed` |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (inicio con periodo abierto y resumen de tres cargos, uno con un área que falla) |

Resultados (22 dic 2026), ya fusionado con `fix(09)` de la rama y con el entorno recreado (`make up`, `make seed`):
`make test`: 277 pruebas del backend, 0 fallos (6 en `KraalSummaryTest` y 16 en `FamilyHomeTest`), contratos 7/7, herramientas 4/4. `make bruno`, dos
ejecuciones completas seguidas en verde: familia 292 peticiones y 635 asserts, kraal 400 y 783, recorridos 274 y 489.
`make bruno-coverage`: 112/112 operaciones, 966 peticiones.

Supuestos S107 a S110. Cambios fuera del 09 que conviene saber:

- `FamilyHomeTest` cierra antes de cada prueba los periodos abiertos de Brezo salvo el de la semilla (S110).
- Recorridos 04 y 07 renumerados al insertar las lecturas del resumen y del inicio (04: 12, 13, 20 y 24; 07: 17 y 24).
- El proveedor de tesorería del 13 tendrá que añadir su área al resumen con otro `ReviewQueueProvider` si el kraal
  decide algo (justificantes), y su pendiente de pago con `requiredRight: pay`.

Fuera del servidor (web): el texto de cada área y juntar `enrollments`, `waitlist` y `link-requests` bajo
«Inscripciones» si se quiere.

**Corregido en la revisión posterior (23 dic 2026).** `make bruno` falló una vez en `journeys/07-update-period`: la
madre recibía 403 `missing-right` sobre el segundo hijo recién admitido. No era de Bruno ni del resumen:

- El hilo de la petición y el repartidor periódico escribían a la vez la misma tupla en OpenFGA, que aborta una de las
  dos con un 409. Se trataba como OpenFGA caído y el evento esperaba al reintento (unos 2 s). Ahora `OpenFgaClient`
  repite la escritura, que es idempotente, hasta 5 veces con una pausa corta (`OpenFgaClientTest`).
- Al admitir, la espera solo miraba que la cuenta estuviera vinculada, cierto desde el primer hijo. Ahora espera
  también a los derechos sobre ese educando
  (`EnrollmentTest.admitting_a_second_child_answers_only_when_the_family_already_has_its_rights`).

---

## 08 · Cambios de datos y periodo de actualización

Terminado en dos partes: solicitudes de datos (parte 1) y periodos de actualización (parte 2).

### 08 · parte 1: solicitudes de datos

Módulo `groups`: los datos del educando (nombre, apellidos, fecha de nacimiento, domicilio, teléfono propio y colegio
si el grupo lo pide) cambian por solicitud (`MemberDataChangesJdbc`, interfaz pública `MemberDataChanges`) con reglas
sin base de datos (`MemberDataRules`). La familia manda solo los campos que cambian con el valor que tenía delante; la
secretaría (o la coordinación de grupo) decide cada campo y ve los tres valores. Las fichas del 03 (familia y kraal)
llevan ahora domicilio, teléfono, colegio y los campos pendientes; la del kraal, además, si la fecha de nacimiento deja
al educando fuera de las edades de su sección. Los ajustes del 04 ganan `askSchool`. BFF:
`bff/family/DataChangesController` y `bff/kraal/DataChangesController`, cada uno con sus tipos (la familia no ve quién
del kraal decidió ni el valor actual al lado). Contrato `contracts/openapi/groups.yaml` 0.8.0 (7 operaciones nuevas y
campos nuevos en fichas y ajustes); evento `groups.member-data-changed.v1` (nombres de campos y `outsideSectionAge`,
nunca valores); migración `V8__member_data_changes.sql` (columnas en `person` con sus comprobaciones, `ask_school` en
`scout_group` y la tabla de solicitudes con `tenant_id`, RLS forzado y sin `DELETE` para el rol de la aplicación).
Sin cambios en OpenFGA: decide `review_as_secretary`. La semilla trae domicilio para Lucía y Mario, colegio para Lucía y
una solicitud abierta en cada grupo (Mario y Noa).

| Criterio | Prueba (`MemberDataChangeTest` salvo otra indicación) |
|---|---|
| La solicitud lleva solo los campos que cambian, con el valor que la familia tenía delante | `an_invalid_change_answers_the_wrong_fields_and_never_their_values` (igual al de delante, campo desconocido o repetido); `MemberDataRulesTest`; Bruno `family/08-data-changes/send-*` |
| Si la secretaría cambió el domicilio después de que la familia abriera el formulario, se ven los tres valores | `if_the_address_changed_after_the_family_opened_the_form_the_review_shows_the_three_values` (`before`, `current`, `value` y `currentChanged`; tras decidir, se conserva el valor que había) |
| Aprobar el domicilio y rechazar el teléfono deja cada uno en su sitio, y la familia ve el motivo | `approving_the_address_and_rejecting_the_phone_…` (ficha de familia y del kraal, lista de la familia con el motivo, evento sin valores); Bruno `kraal/08-data-changes/resolve-pablo`, `member-pablo`, `family-sees-reason` |
| Un cambio rechazado no altera nada y conserva lo que envió la familia | `a_rejected_change_alters_nothing_and_keeps_what_the_family_sent` (ni la versión de la persona cambia; sin evento); Bruno `reject-marta`, `member-unchanged` |
| Una fecha de nacimiento que altere la sección se avisa y no mueve a nadie | `a_birth_date_that_leaves_the_section_is_told_to_the_coordination_and_moves_nobody` (solicitud, ficha del kraal y evento); Bruno `change-outside-age` |
| La familia y el titular pueden pedir un cambio cuando lo necesiten | `the_adult_holder_asks_about_themselves_and_others_are_not_holders`; Bruno `family/08-data-changes/sofia-*`, `ana-my-*` |
| Colegio solo si el grupo lo pide | `the_school_only_if_the_group_asks_for_it`; Bruno `kraal/08-data-changes/school-*`, `family/08-data-changes/ivan-noa-school` |
| Reintentos, una abierta por educando y decisiones a la vez | `a_new_request_replaces_the_open_one_and_a_retry_is_the_same` (5 reintentos a la vez: una fila); `of_two_decisions_at_once_only_the_first_counts` |
| Fuga entre grupos de cada endpoint | `another_group_never_sees_or_touches_a_data_change` (Tomás e Iván; consulta directa con `groups_app` en cada grupo); `IsolationAndSeedTest` con la tabla llena en los dos grupos; Bruno `leak-*` |
| Permisos de cada operación (puede, no puede, sin sesión) | `only_the_secretary_and_the_group_coordination_review_data_changes`, `a_guardian_needs_the_documents_right_…`, `without_a_session_nothing_is_served` (las 7 operaciones); Bruno, un rechazo y una petición sin sesión por operación |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (envío fallido, envío, apertura y rechazo con motivo: ni la calle, ni el teléfono, ni el motivo) |

Resultados (22 dic 2026): `make test`: 241 pruebas del backend, 0 fallos (14 en `MemberDataChangeTest`, 3 en
`MemberDataRulesTest`), contratos 7/7, herramientas 4/4. `make bruno`, dos ejecuciones completas seguidas en verde tras
el último cambio: familia 253 peticiones y 570 asserts, kraal 342 y 686, recorridos 229 y 419. `make bruno-coverage`:
103/103 operaciones, 824 peticiones.

Supuestos S84 a S90. Cambios fuera del 08 que conviene saber:

- Bruno `family/03-children/02-child-lucia` comprobaba que la ficha no contuviera la palabra «phone». Ahora la ficha
  lleva el teléfono propio del educando, así que la segunda ejecución falló. La comprobación se limita a lo que
  protege: los tutores nunca llevan teléfono ni correo, y la ficha entera sigue sin correos.
- `Families.Details` y `Roster.Details` llevan `MemberDataChanges.Current`; `EnrollmentSettings.change` recibe
  `askSchool` (nulo = sin cambio).

### 08 · parte 2: periodos de actualización (hecha)

Módulo `groups`: el grupo pide a todas las familias, o a las de unas secciones, que revisen sus datos antes de un día
(`UpdatePeriodsJdbc`, interfaz pública `UpdatePeriods`). Qué educandos toca se calcula al consultar (pertenencias vigentes
en esas secciones), así que una familia incorporada durante el periodo también recibe la petición. La familia responde
por educando con cuatro bloques (`data`, `guardians`, `documents`, `health`), cada uno `unchanged` o `changed`; los
cambios van por su propio camino (08, 07, 05). Una respuesta por educando y periodo: la primera cuenta y el otro tutor ve
quién y cuándo. «Health: unchanged» exige que esa cuenta haya abierto la ficha durante el periodo (entrada `read` de la
auditoría, `Audit.done`). El kraal abre, sigue, recuerda y cierra (`manage_update_periods`, relación nueva de OpenFGA:
secretaría y coordinación de grupo). Recordatorios por correo, uno al día por cuenta y periodo, con texto genérico del
catálogo `update-reminder` y direcciones de `Accounts.emailsOf` (nuevo, solo cuentas vinculadas al grupo activo). BFF:
`bff/family/UpdatePeriodsController` y `bff/kraal/UpdatePeriodsController`, cada uno con sus tipos (la familia no ve
quién del kraal abrió el periodo ni los contadores). Contrato `contracts/openapi/groups.yaml` 0.8.1 (7 operaciones
nuevas: 2 de familia y 5 del kraal, una de ellas `close`, añadida, S91); errores `update-period-closed`,
`update-already-confirmed` y `health-record-not-opened`; eventos `groups.update-period-opened.v1` (id, secciones y fecha
límite, nunca el mensaje) y `groups.data-confirmed.v1` (periodo y educando); migración `V9__update_periods.sql` (tablas
`update_period`, `update_confirmation` y `update_reminder`, con `tenant_id` y RLS forzado; sin `DELETE` para el rol de la
aplicación y sin `UPDATE` en respuestas y recordatorios). La semilla trae un periodo abierto en cada grupo: en Brezo, la
manada, con la respuesta de Javier por Mario y un recordatorio a Carmen; en Drago, todo el grupo, con la respuesta de
Iván por Noa y un recordatorio a Aday.

| Criterio | Prueba (`UpdatePeriodTest` salvo otra indicación) |
|---|---|
| Confirmar que nada ha cambiado para dos hijos, con la ficha de salud incluida (el tiempo es de la app; aquí, que basta una petición y que la ficha se abre aparte) | `everything_stays_the_same_for_two_children_with_the_health_record_opened_is_a_complete_answer` (sin abrir la ficha, 409 y nada guardado; abierta, una petición para los dos, reintento idéntico, seguimiento y eventos sin respuestas); Bruno `family/09-update-periods/ana-*`, `journeys/07-update-period/everything-unchanged` |
| «Todo sigue igual» es una respuesta válida y completa, y guarda quién y cuándo | La misma prueba (`confirmedBy`, `confirmedAt`, `capacity`); `with_changes_each_block_says_so_and_the_changes_go_their_own_way`; Bruno `kraal/09-update-periods/seeded-tracking-*` |
| Una familia incorporada durante el periodo también recibe la petición | `a_family_that_joins_during_the_period_is_asked_too_and_other_sections_are_not`; Bruno `journeys/07-update-period/family-sees-period` (familia admitida antes, periodo abierto después, y la inversa en la prueba) |
| Con dos tutores, responde uno y el otro ve quién lo hizo | `with_two_guardians_one_answers_and_the_other_sees_who_did_it` (y el periodo de la semilla); `of_two_guardians_answering_at_once_only_the_first_counts` (4 a la vez: una fila, ningún 500); Bruno `family/09-update-periods/javier-*` |
| No responder genera recordatorios, pero no bloquea nada; como máximo uno al día por familia | `reminders_reach_the_pending_families_at_most_once_a_day_and_without_names` (solo pendientes con `notices`, texto sin nombres ni mensaje, segundo intento el mismo día sin correo, al día siguiente otro, la familia sigue pidiendo cambios); Bruno `kraal/09-update-periods/remind-*`, `journeys/07-update-period/read-reminder` |
| Periodo con fecha límite y mensaje; vencido o cerrado no admite respuestas | `a_period_past_its_deadline_or_closed_takes_no_answers_and_keeps_those_given` (reloj movido; el reintento de una respuesta dada sigue valiendo); `opening_a_period_checks_its_fields_and_is_idempotent`; Bruno `kraal/09-update-periods/open-*`, `close`, `remind-closed`, `family/09-update-periods/ana-confirm-closed` |
| La ficha de salud se confirma aparte, abriéndola | `everything_stays_…`, `the_adult_holder_answers_about_themselves`; Bruno `journeys/07-update-period/health-not-opened` (abierta en el periodo anterior: no cuenta) |
| El titular mayor de edad responde sobre sí mismo | `the_adult_holder_answers_about_themselves`; Bruno `family/09-update-periods/sofia-*` |
| Fuga entre grupos de cada endpoint | `another_group_never_sees_or_touches_an_update_period` (las 7 operaciones, id de otro grupo al abrir, consulta directa con `groups_app` en las tres tablas, un recordatorio de Brezo no llega a Drago); `IsolationAndSeedTest` con las tablas llenas en los dos grupos; Bruno `leak-*` |
| Permisos de cada operación (puede, no puede, sin sesión) | `only_the_secretary_and_the_group_coordination_manage_update_periods`, `a_guardian_needs_the_documents_right_and_the_right_to_view_to_answer`, `without_a_session_nothing_is_served`; modelo de OpenFGA (`model.fga.yaml`, prueba nueva); Bruno, un rechazo y una petición sin sesión por operación |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` (apertura fallida y correcta con mensaje, respuesta y recordatorios: ni el mensaje ni las direcciones) |

Resultados (22 dic 2026), con el entorno recreado desde un Docker vacío (`make up`, `make seed`): `make test`: 255
pruebas del backend, 0 fallos (14 en `UpdatePeriodTest`), contratos 7/7, herramientas 4/4; modelo de OpenFGA con su CLI,
10 pruebas y 93 comprobaciones. `make bruno`, dos ejecuciones completas seguidas en verde tras el último cambio: familia
280 peticiones y 610 asserts, kraal 376 y 749, recorridos 262 y 468. `make bruno-coverage`: 110/110 operaciones, 918
peticiones.

Supuestos S91 a S97. Cambios fuera del 08 que conviene saber:

- `TestSetup` registra los correos en memoria (`RecordingEmail`, `@Primary`) en lugar de intentar SMTP: las pruebas
  comprueban los recordatorios y su texto. Mailpit sigue probándose en `EmailChannelTest` y en Bruno.
- La carpeta `journeys/09-rover-aged-19` pasa a `journeys/10-rover-aged-19` (posición 10).
- `contracts/events/README.md` lista ya los eventos del 08.

Pendiente, sin esconder nada en el código: el aviso a las familias al abrir el periodo y los recordatorios automáticos
llegarán con el 11 a partir de `groups.update-period-opened.v1` (y del seguimiento); la «vista previa» del kraal es el
propio mensaje, que la web enseña tal cual; los textos del recordatorio solo están en castellano.

## 07 · Ficha de salud

Módulo `groups`: la ficha de salud como solicitudes de cambio revisadas por la coordinación de sección
(`HealthRecordsJdbc`, interfaz pública `HealthRecords`) y sus reglas sin base de datos (`HealthContentRules`:
validación por rutas y lista de cambios). El contenido es un único JSON cifrado por fila con la clave de grupo y
ronda; se descifra solo después de registrar la apertura. La declaración que firma la familia viaja con los textos de
muestra del 06 (`ConsentTexts.healthDeclaration`, BORRADOR). Plataforma: `Audit.entries` (consultas por persona, con
RLS) y `TestDatabase.dump()` para las pruebas. BFF: `bff/family/HealthController` y `bff/kraal/HealthController`, cada
uno con sus tipos; todas las respuestas con datos de salud llevan `Cache-Control: no-store`. Contrato
`contracts/openapi/groups.yaml` 0.7.0 (14 operaciones nuevas: 6 de familias y 8 del kraal); error
`health-record-unreadable`; eventos `groups.health-change-submitted.v1` y `groups.health-record-updated.v1` (solo
ids); migración `V7__health_record.sql` (tres tablas con `tenant_id` y RLS forzado, sin `DELETE` para el rol de la
aplicación). OpenFGA: relación nueva `manage_health_form` (solo la coordinación de grupo), con sus casos en
`model.fga.yaml`; `view_health` ya existía. La semilla trae en cada grupo un campo propio y una ficha aprobada, y en
Brezo un cambio de Mario en la bandeja.

| Criterio | Prueba (`HealthRecordTest` salvo otra indicación) |
|---|---|
| Un volcado de la base de datos no contiene en claro un texto de prueba, ni los logs ni los eventos | `the_content_is_never_in_plain_text_in_the_database_the_events_or_a_dump` (`pg_dump` real dentro del contenedor: ni la alergia, ni la dosis corregida, ni el mensaje; eventos solo con ids; el rol de aplicación lee cifrado); `LogWithoutPersonalDataTest` (envío, error de validación, apertura, ajuste con mensaje, rechazo a la secretaría y consultas: nada en el log); Bruno `kraal/07-health/inbox-irene` (la bandeja sin contenido) |
| La secretaría y un scouter sin cargo reciben rechazo y el intento queda registrado | `the_secretary_the_treasurer_and_a_scouter_without_a_position_are_refused_and_the_attempt_is_recorded` (tres 403 = tres entradas `denied`, también al abrir el cambio y al aprobarlo; ninguna lectura por cargo); Bruno `kraal/07-health/member-pablo`, `member-elena`, `member-raul`, `change-pablo`, `approve-raul`; `journeys/06-health-record/pablo-refused` |
| Cada apertura da exactamente una entrada de auditoría con persona y cargo; si la auditoría falla, no se muestra | `each_opening_is_exactly_one_audit_entry_…` (+1 por apertura, cuenta de Irene con `position:section_coordinator` y de Marta con `position:group_coordinator`); `if_the_audit_cannot_be_written_the_record_is_not_shown` (se retira el `INSERT` sobre `platform.audit` al rol de la plataforma: 500 sin el contenido en el kraal y en la familia; al devolverlo, se ve) |
| Se distingue «sin responder» de «No» | `no_and_unanswered_are_stored_and_shown_differently` (familia y kraal); `HealthContentRulesTest`; Bruno `family/07-health/send-lucia`, `kraal/07-health/member-irene`, `journeys/06/family-sees-approved` |
| Con un cambio pendiente, la coordinación ve la versión aprobada y el aviso | `with_a_change_under_review_the_coordination_sees_the_approved_version_and_the_notice` (sin el contenido pendiente; al abrir el cambio, la versión aprobada y `changes`; un envío nuevo retira el abierto); Bruno `kraal/07-health/member-irene-pending`, `journeys/06/member-pending` |
| Destruida la clave de la ronda, la ficha no se recupera | `once_the_round_key_is_destroyed_the_record_cannot_be_recovered_…` (la ficha se mueve a una ronda cerrada propia de la prueba, se destruye su clave: `unreadable` sin contenido en familia y kraal, 410 al abrir la solicitud, el texto no está en el volcado, y la familia puede reenviarla y el kraal revisarla) |
| Quitar el derecho de ver a un tutor lo bloquea al momento | `removing_a_guardians_view_right_blocks_them_at_once` (la coordinación retira `view`: 403 `missing-right` en la ficha, las consultas y el envío) |
| Cada envío es una solicitud revisada por la coordinación de sección, firmando que es correcto | `a_guardian_sends_the_record_the_section_coordination_approves_it_…` (idempotente por id, bandeja sin contenido, apertura y aprobación); `the_declaration_signed_is_the_exact_text_shown` (huella, redacción, idioma y versión; idioma con reserva al castellano); `a_guardian_needs_the_view_right_to_see_it_and_also_documents_to_send_it`; Bruno `family/07-health/send-*` |
| Aprobada tras ajuste, la familia ve qué cambió; rechazo con mensaje | `an_adjustment_shows_the_family_what_changed_and_a_rejection_keeps_the_approved_version` (mensaje guardado cifrado); `of_two_decisions_at_once_only_the_first_counts`; Bruno `kraal/07-health/adjust-irene`, `reject-irene`, `journeys/06/family-sees-adjustment` |
| La familia ve quién del grupo la consultó | `each_opening_…` (Marta y luego Irene, con su cargo); Bruno `family/07-health/accesses-lucia`, `journeys/06/accesses` |
| El titular ve y envía su propia ficha | `the_holder_sees_and_sends_their_own_record_and_others_are_not_holders`; Bruno `family/07-health/sofia-*`, `ana-my-*` |
| Campos propios del grupo | `the_extra_fields_are_set_by_the_group_coordination_and_a_field_keeps_its_kind`; `HealthContentRulesTest`; Bruno `kraal/07-health/form-*` |
| Contenido no válido sin revelar valores | `an_invalid_content_answers_the_wrong_fields_and_never_their_values`; `HealthContentRulesTest`; Bruno `family/07-health/send-invalid` |
| Fuga entre grupos de cada endpoint | `another_group_never_sees_or_touches_a_record` (Tomás, Marta, Iván y Carmen; también la auditoría); `IsolationAndSeedTest` con las tres tablas nuevas llenas en los dos grupos; Bruno `leak-*` |
| Permisos de cada operación (puede, no puede, sin sesión) | `the_secretary_…`, `the_extra_fields_…`, `the_family_cannot_review_and_the_kraal_cannot_send`, `without_a_session_nothing_is_served` (las 14 operaciones); Bruno, un rechazo y una petición sin sesión por operación |

Resultados (21 dic 2026): `make test`: 224 pruebas del backend, 0 fallos (20 en `HealthRecordTest`, 4 en
`HealthContentRulesTest`, 6 en `ConsentTextsTest`), contratos 7/7, herramientas 4/4. Modelo de OpenFGA: 9 pruebas, 87
comprobaciones. `make bruno`, dos ejecuciones completas seguidas en verde: familia 223 peticiones y 504 asserts, kraal
299 y 600, recorridos 229 y 419. `make bruno-coverage`: 96/96 operaciones, 751 peticiones.

Supuestos S74 a S83. Cambios fuera del 07 que conviene saber:

- `legal/consents/samples.yaml` (y el sustituto revisado de `ProductionProfileTest`) debe traer `health_declaration`:
  sin ella el backend no arranca. Producción la recibe con los textos revisados (D6).
- La carpeta `journeys/09-rover-aged-19` pasa a la posición 9 para dejar la 8 al recorrido 06.
- `Audit` gana `entries(subjectId, data, action)`; `TestDatabase` gana `dump()`.

Pendiente y fuera:

- Acceso en actividad y de emergencia (lista sin conexión): fuera del paquete.
- Declaración legal de verdad y sus traducciones (D6): hoy, muestra en castellano con BORRADOR.
- Avisar a la coordinación de un cambio urgente en la ficha: con el 11 (el evento ya existe, solo con ids).
- La ficha como pendiente en el inicio: con el 09. Re-cifrar la ficha al abrir ronda nueva: con el 10.
- Pantallas de la app (sin caché en disco de los datos de salud) y de la web (ficha cerrada por defecto).

Qué revisar con más cuidado: el orden en `HealthRecordsJdbc` (permiso → auditoría → descifrado) y `recordAccess`;
cómo se describe el cargo en `requireKraalView` (S77); la reserva cuando la clave está destruida (S78); que ninguna
respuesta del kraal con datos de salud olvide `no-store`.

---

## 06 · Firma y consentimientos

Módulo `groups`: textos de leer y firmar con versiones por idioma y tres redacciones (`SignatureData`,
`ConsentTexts`), firma simple con su evidencia (`SignaturesJdbc`, interfaz pública `Signatures` para que el 12 la
reutilice) y copia en PDF con PDFBox 3.0.8 (`SignatureCopies`). Los documentos de leer y firmar se integran en la
lista y el estado de documentos del 05 (`DocumentData`), en la ficha del kraal y en el censo (`refusedConsents`).
BFF: `bff/family/SignaturesController` y `bff/kraal/TextVersionsController`, cada uno con sus tipos (la cuenta, la
persona que firma y si el titular confirmó los derechos solo salen al kraal). Contrato `contracts/openapi/groups.yaml`
0.6.0 (6 operaciones nuevas y campos nuevos en tipos, documentos y censo); 6 códigos de error nuevos; eventos
`groups.document-signed.v1` y `groups.consent-changed.v1` (sin la respuesta); migración
`V6__signatures_and_consents.sql` (tres tablas con `tenant_id` y RLS forzado, sin `UPDATE` ni `DELETE` para el rol
de la aplicación y con un disparador que lo impide también al dueño). El modelo de OpenFGA no cambia: firmar usa
`can_sign` del 03. La semilla trae en cada grupo los derechos de imagen y las normas con su texto de muestra
(BORRADOR) y dos firmas.

| Criterio | Prueba (`SignaturesTest` salvo otra indicación) |
|---|---|
| La huella guardada coincide con la del texto servido para esa versión e idioma | `the_stored_fingerprint_is_the_served_texts_…` (SHA-256 calculado en la prueba sobre el texto recibido y comparado con la fila y con la redacción); Bruno `family/06-signatures/text-image-lucia` (calcula la huella con crypto-js) |
| Si el grupo publica una versión nueva mientras la familia lee, firmar la antigua se rechaza y se muestra la nueva | `a_new_version_published_while_the_family_reads_…` (`text-version-outdated` con `currentVersionId`); Bruno `journeys/05-sign-consents/sign-v1`, `read-v2` |
| Ni el rol de aplicación puede modificar o borrar una firma | `not_even_the_application_role_can_change_or_delete_…` (`UPDATE`, `DELETE` y `TRUNCATE` como `groups_app`, y `UPDATE` y `DELETE` como `groups_owner`, sobre firmas, versiones y redacciones) |
| Responder «No» deja el documento al día | `the_stored_fingerprint_…`; Bruno `family/06-signatures/image-lucia-up-to-date` |
| Cambiar de «Sí» a «No» se refleja al momento en la web y el historial conserva ambas | `changing_yes_to_no_shows_at_once_…` (ficha del kraal, censo, historial y evento `consent-changed` sin respuesta); Bruno `journeys/05/irene-sees-no`, `roster-refused`, `history` |
| Un tutor sin el derecho no puede firmar llamando a la API | `a_guardian_without_the_sign_right_cannot_sign_…` (`missing-right` con `right: sign`, sin fila) |
| Si cumple 18 mientras su madre lee, se acepta y la evidencia recoge la calidad correcta por la hora del servidor | `turning_18_while_the_mother_reads_…` (reloj a las 00:05 de Madrid del cumpleaños: `on-behalf`, redacción `guardian`, `authorization_confirmed` falso) |
| Una madre no puede cambiar a «Sí» el «No» de su hijo de 18 años | `a_mother_cannot_change_to_yes_the_no_her_18_year_old_gave` (`answer-decided-by-holder`); Bruno `journeys/09-rover-aged-19/mother-changes` |
| Al abrir una ronda nueva, los consentimientos vuelven a estar pendientes y los anteriores siguen consultables | `with_a_new_round_consents_are_pending_again_…` (ronda 2031–32 solo para ese educando y reloj movido; se borra al acabar). El asistente de abrir ronda no existe todavía (fuera de estos paquetes) |
| Un texto «BORRADOR» impide arrancar en producción | `ConsentTextsTest` (las muestras no cargan sin permitir borradores; publicar uno da `draft-text-not-allowed`); `ProductionProfileTest` arranca con unos textos revisados sintéticos |
| Sin el texto en su idioma, se muestra el disponible y se registra ese | `the_stored_fingerprint_…` (pide `ca-ES`, recibe y guarda `es-ES`); `a_new_version_…` (en `eu-ES` se guarda `eu-ES`); Bruno `text-image-lucia` |
| Firmar por varios hijos a la vez, todo o nada | `ana_signs_the_group_rules_for_her_two_children_at_once`; Bruno `sign-rules-both`, `sign-rules-twice` |
| Reintentos a la vez | `concurrent_retries_of_one_signature_leave_one_row_…` (6 a la vez con el mismo id: una fila, ningún 500) |
| Copia en PDF y quién la descarga | `the_pdf_copy_is_for_the_family_and_whoever_opens_the_record_…`; Bruno `copy-lucia`, `kraal/06-signatures/copy-*` |
| Publicar textos: redacciones, clase y tipo archivado | `publishing_checks_the_wordings_and_the_kind_of_type`; `ConsentTextsTest`; Bruno `publish-*` |
| Fuga entre grupos de cada endpoint | `nothing_crosses_groups_for_the_family_or_the_kraal` (Iván y Tomás sobre las seis operaciones); `IsolationAndSeedTest` con las tres tablas nuevas llenas en los dos grupos; Bruno `leak-*` |
| Permisos de cada operación (puede, no puede, sin sesión) | `the_kraal_operations_need_their_position_and_nobody_in_the_kraal_signs`, `a_guardian_without_…`, `without_a_session_every_operation_is_refused`; Bruno, un rechazo y una petición sin sesión por operación |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` lee y firma las normas de Mario, falla una vez y descarga la copia: ni nombres, ni texto, ni huella en el log |

Resultados (21 dic 2026): `make test`: 199 pruebas del backend, 0 fallos (16 en `SignaturesTest`, 5 en
`ConsentTextsTest`), contratos 7/7, herramientas 4/4. `make bruno`, dos ejecuciones completas seguidas en verde tras
el último cambio: familia 186 peticiones y 425 asserts, kraal 245 y 487, recorridos 202 y 367. `make bruno-coverage`:
82/82 operaciones, 633 peticiones.

Supuestos S62 a S73. Cambios fuera del 06 que conviene saber:

- Bruno encontró un 500 al crear un tipo sin `answerKind`: `Set.of(...).contains(null)` lanza excepción. Pasaba
  también con otros campos enumerados que faltaban (categoría, revisor, vigencia, idioma, `forWhom` del 04,
  visibilidad del 04). Ahora responden `invalid-request`; lo cubre
  `a_missing_enumerated_field_is_an_invalid_request_and_never_a_server_error`.
- `DocumentsTest` cuenta ahora los dos consentimientos de la semilla (obligatorios y de todas las secciones): los
  totales suben en 2 y, donde la prueba espera «todo al día», la familia los firma antes por la API.
- En la primera ejecución de Bruno falló una vez el inicio de sesión de Tomás con segundo factor: el realm local
  tenía `otpPolicyLookAheadWindow: 0` y el código se calculó al filo de los 30 s (S73). Corregido en
  `infra/local/keycloak/mikraal-realm.json`; quien tenga el entorno levantado lo aplica recreando Keycloak o con
  `kcadm.sh update realms/mikraal -s otpPolicyLookAheadWindow=1`.
- La carpeta `journeys/09-rover-aged-19` pasa a la posición 8; sus pasos del 03 van ahora del 31 al 36.
- PDFBox avisa en el log de que usa una fuente de reserva para Helvetica en la imagen del backend (sin datos).

Pendiente y fuera:

- Textos legales de verdad y sus traducciones (D6): hoy, muestras en castellano con BORRADOR.
- Confirmar con asesoría legal D2 (firma de un familiar por una persona de 18 a 21) y D5 (basta un tutor).
- Firma avanzada eIDAS, firma de dos tutores y autorizaciones de actividad (12), fuera del paquete.
- Avisar a la familia de un texto nuevo que pide firma: con el 11.
- Pantallas de la app y de la web.

Qué revisar con más cuidado: `SignaturesJdbc.context` y `fits` (quién firma, con qué redacción y en qué calidad,
S64); `SignatureData.counting` (qué firma cuenta, S66); los permisos de la migración `V6` y su disparador (S62);
que la copia en PDF no se cachee en el móvil.

---

## 05 · Entrega y revisión de documentos

Módulo `groups` (tipos de documento, ficheros, solicitudes de cambio con su máquina de estados, versiones vigentes,
peticiones de documento y estados calculados) y `platform` (`FileTypes`: tipo real por contenido y limpieza de
metadatos; `FileLinks`: enlaces de lectura firmados; cifrado de bytes en `FieldEncryption`). BFF:
`bff/family/DocumentsController`, `bff/kraal/DocumentReviewController` y `common/FileContentController`, cada uno con
sus propios tipos (quién entregó, quién resolvió y las cuentas solo existen en los del kraal). Contrato
`contracts/openapi/groups.yaml` 0.5.0 (20 operaciones nuevas y el filtro `documents=pending` del censo); 10 códigos de
error nuevos; eventos `groups.change-request-submitted|resolved.v1` y `groups.document-requested.v1` (solo ids);
migración `V5__documents_and_change_requests.sql` (cinco tablas con `tenant_id` y RLS forzado); relaciones
`manage_document_types` y `review_as_*` en el modelo de OpenFGA (8 pruebas y 82 comprobaciones del modelo en verde).
La semilla trae en cada grupo los dos tipos iniciales, un documento aprobado, otro en revisión (con su PDF
inventado cifrado en el almacenamiento) y una petición de documento. Las pruebas de integración levantan también
RustFS como S3.

| Criterio | Prueba (`DocumentsTest` salvo otra indicación) |
|---|---|
| Entregar la tarjeta sanitaria con una foto lleva menos de un minuto | `delivering_a_health_card_with_a_photo_takes_little_…`: pedir la subida, subir la foto y entregarla tarda menos de 60 s medido desde la prueba. La parte de la persona (cámara y formulario) es de la app: comprobación manual pendiente con la app. Bruno `family/05-documents/start-upload-photo` a `deliver-health` |
| Con una entrega en revisión, el grupo sigue viendo la versión aprobada | `while_a_new_delivery_is_reviewed_the_approved_version_stays_current`; Bruno `journeys/04-deliver-and-review/current-stays`, `irene-compares` |
| Dos personas resuelven la misma solicitud a la vez: solo cuenta la primera | `two_people_resolving_the_same_request_at_once_only_the_first_counts` (Irene aprueba y Marta rechaza a la vez: un 200 y un 409, una versión y un evento; `SELECT … FOR UPDATE`); Bruno `kraal/05-documents/approve-health-again` |
| La secretaría no abre ni aprueba una tarjeta sanitaria, ni con el enlace directo | `the_secretary_can_neither_see_open_nor_approve_a_health_card_…` (detalle, aprobar, ajustar, rechazar y enlace responden 404; también para Raúl, scouter); Bruno `inbox-pablo`, `detail-pablo-health`, `link-pablo-photo`, `approve-pablo-health` |
| Un ejecutable renombrado a `.pdf` se rechaza | `an_executable_renamed_to_pdf_is_rejected_and_its_upload_is_deleted`; `FileTypesTest`; Bruno `deliver-executable`, `deliver-executable-again` |
| Una URL firmada caducada no abre el archivo | `an_expired_or_altered_link_does_not_open_the_file` (token alterado y reloj movido 6 minutos); `FileLinksTest`; Bruno `content-bad-token` |
| La foto guardada no contiene ubicación | `delivering_a_health_card_…` (lee el objeto, lo descifra y busca el EXIF y el texto GPS inventado); `FileTypesTest`; Bruno `open-photo` |
| Si se corta la conexión, se puede reintentar y no quedan dos solicitudes | `retrying_after_a_dropped_connection_leaves_a_single_request_and_a_new_one_replaces_the_open_one` (dos envíos a la vez y un tercero con el mismo id: una solicitud y un evento; uno nuevo deja la anterior `withdrawn`); Bruno `deliver-health-again` |
| El día de la caducidad, en la zona del grupo, pasa a «Caducado» sin que nadie lo toque | `on_the_expiry_day_in_the_group_time_zone_…` (Brezo, en Madrid: 30 días antes, 23:30 del día anterior y 00:30 del día de la caducidad, que aún es el día anterior en UTC); `DocumentStatesTest` |
| Ajustar guarda lo enviado y lo que quedó; el motivo del rechazo se ve tal cual | `adjusting_keeps_what_the_family_sent_and_rejecting_shows_the_reason_as_written`; Bruno `adjust-health`, `journeys/04/sees-rejection` |
| Entregar exige el derecho de documentación; abrir lo médico, `view_health` | `the_family_needs_the_documents_right_to_deliver_and_view_health_to_open_a_medical_file` |
| Tipos: los gestiona la secretaría o la coordinación; cambiar uno no altera lo entregado; en uso se archiva | `document_types_are_managed_by_the_secretary_and_changing_one_does_not_alter_what_was_delivered`; Bruno `create-type` a `update-type-tomas`, `archive-type` |
| Pedir un documento y filtro «Documentación pendiente» del censo | `requesting_a_document_makes_it_count_for_the_family_and_the_roster_filters_pending_documentation`; Bruno `request-document*`, `roster-pending` |
| Las subidas que no se envían se borran a las 24 horas | `uploads_never_sent_are_deleted_after_24_hours` |
| Fuga entre grupos de cada endpoint | `nothing_crosses_groups_for_the_kraal_or_the_family` (Tomás sobre las operaciones del kraal e Iván sobre las de la familia, con una entrega de Brezo); `IsolationAndSeedTest` con las cinco tablas nuevas llenas en los dos grupos; Bruno `leak-ivan-*`, `*-tomas` |
| Permisos de cada operación (puede, no puede, sin sesión) | `the_kraal_operations_need_their_position`, `the_family_needs_…`, `without_a_session_every_operation_is_refused` (todas las operaciones nuevas); Bruno, un rechazo y una petición sin sesión por operación |
| Máquina de estados | `ChangeRequestStateMachineTest` (todas las parejas de estados y la limpieza del nombre del fichero) |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` recorre una entrega de Sofía con un nombre de fichero inventado, la abre y la rechaza |

Resultados (21 dic 2026): `make test`: 178 pruebas del backend, 0 fallos (16 en `DocumentsTest`), contratos 7/7,
herramientas 4/4. `make bruno`, tres ejecuciones completas seguidas en verde (las dos primeras sin la petición
`kraal/05-documents/content-bad-token`, añadida para la cobertura; la tercera con todo): familia 155 peticiones y
356 asserts, kraal 211 y 426, recorridos 163 y 303. `make bruno-coverage`: 76/76 operaciones, 529 peticiones.

Supuestos S54 a S61; S9 cambia (HEIC lo convierte la app) y S40 sigue pendiente. Cambios fuera del 05 que conviene
saber:

- `ErrorHandler` traduce `DuplicateKeyException` a `409 conflict` (antes salía un 500 si dos peticiones creaban a la
  vez la misma fila).
- `make up` exige `mikraal.files.link-key` (en `application-local.yaml`); sin ella el backend no arranca.
- La carpeta `journeys/09-rover-aged-19` pasa a la posición 7 para dejar sitio a `journeys/04-deliver-and-review`.

Pendiente y fuera:

- Adjuntar el documento de custodia al cambiar derechos (S40): necesita una subida desde el kraal.
- Los avisos a la familia («Te avisaremos») salen de los eventos con el 11.
- Las clases *formulario* y *leer y firmar* existen en el catálogo, pero su entrega llega con el 06 y el 07.
- Pantallas de la app y de la web.

Qué revisar con más cuidado: `DocumentAccess` (quién ve, entrega y revisa; S55, S59); `FileLinks` y
`FileContentController` (el token es una credencial al portador durante 5 minutos, S58); la limpieza de JPEG y PNG
en `FileTypes` (S54); que la versión vigente no se toque mientras hay una entrega en revisión.

---

## 04 · Inscripción nueva

Módulo `groups` (ficha pública, enlace, solicitudes con su máquina de estados, bandeja del kraal, configuración y
peticiones de vínculo) y el BFF: `bff/family/GroupSearchController` y `EnrollmentsController`,
`bff/kraal/EnrollmentInboxController` y `GroupSettingsController`, cada uno con sus propios tipos (la nota interna solo
existe en los del kraal). Contrato `contracts/openapi/groups.yaml` 0.4.0 (20 operaciones nuevas); eventos
`groups.enrollment-submitted|waitlisted|admitted|rejected.v1` (solo ids); migraciones `V3__public_profile_links_and_enrollments.sql`
y `V4__withdraw_enrollment_draft.sql`; relación `manage_enrollments` en el modelo de OpenFGA. La semilla tiene en
cada grupo una solicitud enviada, una petición de vínculo y una cuenta bloqueada (cuentas inventadas que no entran).

| Criterio | Prueba (`EnrollmentTest` salvo otra indicación) |
|---|---|
| Nacida en 2014 va a Tropa; nacido en 2023 queda en espera sin error | `born_in_2014_goes_to_troop_and_born_in_2023_waits_without_an_error`; Bruno `family/04-enrollment/submit`, `submit-baby` |
| Pulsar dos veces «Enviar» crea una sola solicitud | `submitting_twice_or_at_once_creates_a_single_application_and_a_single_event` (4 a la vez, un evento); Bruno `submit-again` |
| Dos admisiones a la vez: una gana, la otra recibe `enrollment-already-decided` | `two_concurrent_admissions_one_wins_…` (Marta e Irene a la vez; una persona y un evento); Bruno `kraal/04-enrollments/admit-again` |
| Sección llena: hace falta confirmación expresa | `a_full_section_needs_explicit_confirmation`; Bruno `admit-full`, `admit-confirmed`, `journeys/02-section-full` |
| Admitida, la familia ve a su hija sin volver a entrar | `once_admitted_the_family_sees_its_daughter_without_logging_in_again` (mismo token); Bruno `journeys/01-new-family/family-sees-daughter` |
| La coordinación de Manada no ve ni admite solicitudes de Tropa | `the_troop_coordinator_neither_sees_nor_decides_other_sections_…`: la semilla no tiene coordinación de Manada, así que se prueba al revés (Tropa frente a Manada), con el mismo permiso `manage_enrollments`; Bruno `inbox-irene`, `detail-other-section`, `admit-other-section` |
| La nota interna nunca sale por la API de familias | `waitlist_and_reject_with_an_internal_note_the_family_never_sees` (detalle, lista y eventos); Bruno `family-sees-rejection` y `journeys/02` |
| Un grupo `link_only` o sin verificar no se distingue de uno que no existe | `the_search_finds_only_verified_searchable_groups_…`, `an_unverified_group_is_indistinguishable_…`; Bruno `public-profile-link-only`, `search-link-only` |
| Una prueba fija los campos exactos de la ficha pública | `the_search_finds_only_…` (`id, name, town, enrollmentOpen, roundName, sections`); Bruno `search-groups`, `public-profile`, `open-link` |
| Quien solo ha buscado o pedido plaza no entra en ningún otro recurso del grupo | `once_admitted_…` antes de la admisión (`not-linked-to-group`, `no-active-group`, sin contextos); Bruno `journeys/01/set-other-group` |
| «Ya estoy en este grupo» responde igual y en tiempo parecido exista o no | `a_link_request_answers_the_same_…` (mismo cuerpo; medianas de 6 y 6 peticiones); Bruno `link-request`, `link-request-made-up-member` |
| Con 19 años se inscribe solo y, admitido, ve su ficha; con 17, «para mí» no | `a_19_year_old_enrolls_alone_and_at_17_cannot`; Bruno `save-self-17`, `submit-self-17` |
| Una madre inscribe a su hijo de 19 y sigue gestionándolo | `a_mother_enrolls_her_19_year_old_keeps_managing_…` (y él recibe la invitación de titular) |
| Si la persona y su madre piden plaza, la web avisa del duplicado | Misma prueba (`possible-duplicate` en las dos y `possibleDuplicates` en el detalle) |
| Un enlace renovado deja de servir; lo enviado sigue | `a_link_only_group_is_reached_through_its_link_and_a_renewed_link_stops_the_old_one`; Bruno `renew-link` |
| Límites: 5 solicitudes abiertas, 3 peticiones de vínculo al día y bloqueo de cuenta | `at_most_five_open_applications_…`, `link_requests_are_idempotent_limited_to_three_…`, `a_blocked_account_cannot_apply_again_…`, `the_search_and_the_links_have_a_limit_per_account`; Bruno `block`, `family-blocked` |
| Fuga entre grupos de cada endpoint | `no_kraal_operation_reaches_the_other_groups_…` (Tomás sobre Brezo, Marta sobre Drago, Carmen en los dos), `another_account_reaches_none_of_my_applications`; `IsolationAndSeedTest` con las tres tablas nuevas llenas en los dos grupos; Bruno `*-drago` |
| Permisos de cada operación (puede, no puede, sin sesión) | `the_troop_coordinator_…` (scouter, secretaría, tesorería y familia), `only_the_group_coordination_sees_and_changes_the_settings`, `without_a_session_every_operation_is_refused` (las 20 operaciones); Bruno, un rechazo y una petición sin sesión por operación |
| Máquina de estados | `EnrollmentStateMachineTest` (todas las parejas de estados) |
| Ningún dato personal en el log | `LogWithoutPersonalDataTest` recorre una solicitud con nombres inventados (borrador, envío, error, bandeja y rechazo con nota) y busca también los nombres de las solicitudes de la semilla |

Resultados (20 dic 2026): `make test`: 149 pruebas del backend, 0 fallos (24 en `EnrollmentTest`, 3 en
`EnrollmentStateMachineTest`), contratos 7/7, herramientas 4/4. `make bruno`, dos veces seguidas con el mismo
resultado: familia 103 peticiones y 241 asserts, kraal 138 y 285, recorridos 131 y 243. `make bruno-coverage`:
55/55 operaciones, 372 peticiones.

Supuestos S41 a S53. Cambios fuera del 04 que conviene saber:

- `IsolationAndSeedTest.the_seeded_permissions_follow_the_model` comparaba la lista exacta de educandos cuya salud ve
  Marta con toda la base de datos, y solo pasaba si se ejecutaba antes de que otra prueba admitiera a alguien en
  Brezo. Ahora compara exactamente entre las personas de la semilla y comprueba además que no aparece nadie de Drago.
- El detalle `status` de `transition-not-allowed` y `enrollment-already-decided` pisaba el `status` HTTP del
  `problem+json`: ahora es `enrollmentStatus` y `BusinessError` rechaza nombres reservados (S49).
- Bruno pasa `backend_secret` también a las colecciones `family` y `kraal`, que crean a su solicitante en cada ejecución.

Pendiente y fuera:

- Desbloquear una cuenta desde la web (S47).
- Textos del correo a quien solicita en catálogo (S52, con el 11).
- Pantallas de la app y de la web.

Qué revisar con más cuidado: `ApplicantAccess` y los dos índices sin RLS (S41, S43); que la respuesta de una
petición de vínculo no dependa de que el educando exista (S43); la transición nueva `draft → withdrawn` (S48).

---

## 03 · Familia, hijos y derechos

Módulo `grupo` (fuente de tutores, derechos, titulares e invitaciones) y `acceso` (consumidor `VinculosYDerechos`,
que vincula la cuenta y escribe las tuplas de OpenFGA). Contrato `contracts/openapi/grupo.yaml` 0.3.0; migración
`V2__tutores_derechos_titulares_e_invitaciones.sql`; modelo de OpenFGA con `gestionar_familias`, `ver_censo`,
`ver_en_kraal` y `gestionar_derechos` (5 pruebas y 52 comprobaciones del CLI de OpenFGA en verde).

| Criterio | Prueba (`FamiliaHijosYDerechosTest` salvo otra indicación) |
|---|---|
| Acepta la invitación y ve a sus hijos, y a nadie más | `una_familia_nueva_acepta_su_invitacion_y_…` (familia nueva) y `ana_ve_a_lucia_y_a_mario_…` (semilla); Bruno `recorridos/03-ya-estoy-en-este-grupo` y `familia/03-hijos/hijos-ana` |
| Sin «ver», ve el nombre y la sección y el servidor rechaza la ficha | `una_familia_nueva_…` (403 `sin-derecho` con `derecho: ver`); Bruno `recorridos/03…/padre-sin-ver`, `padre-ve-nombre-y-seccion` |
| Al retirar «firmar», el siguiente intento se rechaza aunque tuviera la pantalla abierta | Al volver la operación de la coordinación, OpenFGA ya responde no a `puede_firmar` (misma prueba). La firma en sí llega con el 06, que comprobará el permiso en el módulo |
| Invitación usada, caducada, anulada o abierta con otro correo: no vincula y lo explica | `una_familia_nueva_…` (`invitacion-de-otro-correo` sin revelar el correo, `invitacion-usada`), `una_invitacion_anulada_caducada_o_rechazada_no_vincula` (reloj +15 días); Bruno `padre-abre-la-de-la-madre`, `madre-acepta-otra-vez` |
| El hijo de otra familia responde igual que uno que no existe | `pedir_el_hijo_de_otra_familia_o_de_otro_grupo_…` (compara los cuerpos); Bruno `fuga-hijo-de-otra-familia`, `id-inventado` |
| Familia en Brezo y scouter en Drago, sin mezclar | `quien_es_familia_en_brezo_y_scouter_en_drago_…` (Carmen) |
| El día en que cumple 18 sus tutores siguen igual y ya puede aceptar; antes, no | `el_dia_que_cumple_18_…` (reloj a las 00:05 del cumpleaños en la zona del grupo; el evento de mayoría sale una vez) |
| Diciembre de 2008, en septiembre de 2026: aún no titular | `con_edad_de_ronda_18_pero_17_anos_reales_…` |
| El titular retira «firmar» a su madre; la coordinación no puede devolvérselo | `el_dia_que_cumple_18_…`; Bruno `recorridos/09-rover-de-19` |
| 19 años sin cuenta: lo gestiona su familia | `una_persona_de_19_anos_sin_cuenta_…` |
| Cambiar derechos deja quién, cuándo, antes, después y motivo | `una_familia_nueva_…` (historial) y fila en `derechos_tutor`; Bruno `kraal/03-censo/retirar-derechos` |
| Una coordinación de sección no abre la ficha de otra sección | `cada_persona_del_kraal_ve_solo_sus_secciones_…` (tropa frente a manada: la semilla no tiene coordinación de castores; es el mismo permiso `ver_en_kraal`); Bruno `ficha-irene` |
| Fuga entre grupos de cada endpoint | Pruebas anteriores con Iván, Tomás y Carmen; el vínculo creado por el consumidor de acceso no abre Drago; `AislamientoYSemillaTest` con las tablas nuevas llenas en los dos grupos; Bruno `fuga-*`, `censo-drago`, `ficha-drago`, `anular-drago`, `derechos-drago` |
| Permisos de cada operación (puede, no puede, sin sesión) | Las mismas pruebas y `el_alta_manual_es_…`; Bruno, una petición de rechazo y una sin sesión por operación |
| Eventos sin datos personales | `una_familia_nueva_…` lee el outbox (sin nombres, correos ni motivo); los esquemas de `contracts/events/` solo tienen ids |
| Reintentos simultáneos | `reintentos_simultaneos_del_alta_y_de_invitaciones_…` (sin 500; una sola invitación pendiente) |

Resultados (19 dic 2026): `make test`: 122 pruebas del backend en 26 clases, 0 fallos (`cleanTest`, desde cero);
contratos 7/7; herramientas 4/4. Entorno recreado desde cero (`down -v`, `make up`, `make seed`).
`make bruno`, dos veces seguidas con el mismo resultado: familia 50 peticiones y 122 asserts, kraal 60 y 139,
recorridos 96 y 181. `make bruno-coverage`: 35/35 operaciones, 206 peticiones.

Supuestos S32 a S40. Pendiente y fuera:

- Adjuntar el documento de custodia al cambiar derechos (S40): con los archivos del 05.
- La «petición de vínculo» del recorrido 03 es del 04.
- Nadie consume aún `grupo.mayoria-de-edad-alcanzada.v1` (S37).
- Pantallas de la app y de la web.

Qué revisar con más cuidado: la tabla `buzon_invitaciones` sin RLS (S33); que retirar un derecho espere a
OpenFGA y responda 503 si no se confirma (S32); el estado `rechazada` y el alta manual, que no estaban en el
paquete (S35, S38).

---

## 02 · Registro y acceso

Módulo `acceso`. Las operaciones son comunes (`x-publico: comun`): están en `familia.yaml` y en `kraal.yaml`.
Registro, verificación del correo, recuperación y límite de intentos son del proveedor de identidad (S31); el
backend crea la cuenta de mikraal cuando el correo ya está verificado.

| Criterio | Prueba |
|---|---|
| Una cuenta por persona; crearla no da acceso a nada | `CuentasYSesionesTest.el_alta_crea_la_cuenta_una_vez_publica_el_evento_sin_datos_personales_y_no_da_acceso_a_nada`; Bruno `recorridos/01-familia-nueva` (`sin-grupos`, `fijar-grupo-ajeno`) |
| Solo mayores de edad; se guarda la versión de condiciones aceptada y cuándo | `el_alta_exige_mayoria_de_edad_y_las_condiciones_vigentes`; Bruno `alta-menor`, `alta-condiciones-antiguas`, `alta` |
| Sin verificar el correo no hay cuenta (y por tanto ni invitación ni inscripción) | `sin_correo_verificado_no_hay_alta`; Bruno `entrar-sin-verificar` y la verificación leyendo Mailpit |
| Si la app se cierra durante la verificación, continúa en el mismo paso | Backend: `GET /v1/cuentas/yo` da 404 `alta-pendiente` hasta el alta (Bruno `alta-pendiente`) y el alta es idempotente (`alta-repetida`). Conservar la invitación es de la app |
| Quien tiene un cargo no entra en la web sin segundo paso, ni llamando a la API | `la_web_del_kraal_exige_el_segundo_paso_tambien_llamando_a_la_api`; Bruno `kraal/02-cuenta/sin-segundo-paso` con un token real sin OTP; `SemillaYKeycloakTest` comprueba que el realm emite `amr` (`pwd`, `otp`) |
| Al cerrar todas las sesiones, el otro dispositivo pierde el acceso | `al_cerrar_todas_las_sesiones_las_demas_dejan_de_valer_al_instante_y_se_avisa_al_proveedor`, `si_el_proveedor_falla_las_sesiones_del_backend_quedan_cerradas_igualmente`; Bruno `cerrar-sesiones`, `token-viejo` (401 `sesion-cerrada`) y `refresco-viejo` (Keycloak real revoca el refresco) |
| Un grupo distinto en la petición no cambia el grupo activo | `el_grupo_activo_solo_se_fija_donde_hay_vinculo_y_un_grupo_en_la_peticion_no_lo_cambia`, `SesionYContextoTest` |
| Cada cuenta ve y cambia solo sus datos (fuga y permisos) | `cada_cuenta_ve_y_cambia_solo_sus_datos`, `los_datos_de_cuenta_solo_los_ve_su_cuenta_en_la_base_de_datos` (RLS), `cada_cuenta_ve_sus_contextos_y_ninguno_de_otros_grupos`; Bruno `familia/02-cuenta/fuga-fijar-otro-grupo` |
| Sin sesión, nada | `sin_sesion_no_hay_nada_y_un_id_de_otra_cuenta_da_conflicto`; Bruno `yo-sin-sesion`, `cerrar-sesiones-sin-sesion` |
| Evento `acceso.cuenta-creada.v1` sin datos personales | Prueba del alta y `EventosDeCuentaTest` (3) |
| Condiciones de muestra marcadas BORRADOR que no pueden llegar a producción (D6) | `CondicionesConfiguradasTest` (2), `PerfilProduccionTest`; Bruno `condiciones` |
| Límite de intentos al entrar | `SemillaYKeycloakTest` (realm con `bruteForceProtected`). **Comprobación manual** para recuperar y reenviar: el Keycloak local no los limita (S31) |
| Registrarse o recuperar con un correo existente no lo revela | **Comprobación manual en el proveedor.** La recuperación de Keycloak responde igual; su registro dice «el correo ya existe». Queda como requisito del proveedor de producción (D4, S31) |
| Un registro completo en menos de 3 minutos | Es de la app: se medirá con las pantallas |

Además:

- Eventos de cuenta (S24): `outbox_cuentas` y `eventos_cuenta_procesados` en cada esquema, `Outbox.publicarDeCuenta`
  y `ConsumidorDeEventosDeCuenta`.
- Keycloak local: flujos propios de navegador y de concesión directa cuyos autenticadores declaran `pwd` y `otp`
  (sin ellos el mapper `amr` emitía una lista vacía), cliente `mikraal-backend` con `manage-users` y el ámbito
  `kc-admin-api` (sin él la API de administración respondía 401), verificación de correo y SMTP a Mailpit.
- Idioma preferido (pendiente del 01): se guarda en el alta (o sale de `Accept-Language`) y se cambia con «Tus datos».

Resultados (19 dic 2026): `make test`: 110 pruebas del backend en 25 clases, 0 fallos (`cleanTest`, desde cero); contratos 7/7; herramientas 4/4. `make bruno`, dos veces seguidas con el mismo resultado: familia 25
peticiones y 65 asserts, kraal 25 y 63, recorridos 38 y 87. `make bruno-coverage`: 19/19 operaciones, 88 peticiones.

Supuestos S24 a S31. Pendiente: las pantallas del proveedor con la marca de mikraal (parte 2; la cookie de
sesión se hizo el 28 de diciembre, ver «Sesión del navegador»); desbloqueo con huella o cara (app).

---

## 01 · App base, solo la parte del backend

El prompt limita el 01 a lo que afecta al servidor: versión mínima de la app, códigos de error estables e
idioma de la persona. Pantallas, tokens, galería y caché del móvil son de la app y la web.

| Qué | Prueba |
|---|---|
| Una versión anterior a la mínima recibe 426 `version-no-admitida` con `versionMinima`, también sin sesión (desde el 21 de diciembre la cabecera lleva solo la versión: sin `plataforma`) | `VersionDeLaAppTest` (5); Bruno `familia/01-version` |
| Sin cabecera o mal formada: 400 `version-app-requerida`; una versión admitida sigue a la sesión; la web y `/salud` no la necesitan | `VersionDeLaAppTest`; Bruno `familia/01-version`, `kraal/01-version` |
| Cada operación de familia declara la cabecera y el 426 en el contrato | `generar.test.mjs` (regla del generador) |
| Todos los códigos del backend están en `contracts/errors.yaml` con su estado, y el catálogo no tiene sobrantes | `CodigosDeErrorTest` (3, con control positivo; comprobado con una mutación) y `generar.test.mjs` |
| Cada API recibe sus códigos en `x-codigos-error` | `generar.test.mjs` |
| Idioma de la petición desde Accept-Language, con preferencias `q` y caída a castellano | `IdiomaDeLaPeticionTest` (3), `IdiomaTest` |
| Con valenciano y un texto sin traducir, sale el catalán y, si no existe, el castellano | `IdiomaTest.en_valenciano_un_texto_sin_traducir_cae_al_catalan_y_si_no_existe_al_castellano` (catálogo `CatalogoDeTextos` del servidor) |

Además, `app/build.gradle.kts` declara como entradas de las pruebas los ficheros del repositorio que leen
(`errores.yaml`, realm de Keycloak y fuentes), porque Gradle las daba por al día aunque cambiaran.

Resultados: `make test` 91 pruebas del backend en 22 clases, 0 fallos; contratos 7/7; herramientas 4/4.
`make bruno`: familia 13 peticiones y 34 asserts, kraal 12 y 31, recorridos 15 y 42. Cobertura 5/5.

Supuestos S21 a S23. Pendiente: el idioma preferido guardado (02); el cliente móvil que envía la cabecera
y traduce los códigos es de la app.

---

## 00 · Monorepo y backend

### Criterios de aceptación y su prueba

| Criterio | Prueba |
|---|---|
| `make up && make seed` deja todo en marcha en una máquina limpia con Docker | Comprobado a mano: en un clon limpio de la rama, sin `.env` ni volúmenes, `make up && make seed && make test && make bruno && make bruno-coverage` termina con salida 0. Lo repite el trabajo `bruno` de CI desde cero. `AislamientoYSemillaTest.la_semilla_es_idempotente` |
| Una conexión del rol de aplicación sin grupo devuelve cero filas en todas las tablas con datos de grupo | `AislamientoEntreGruposTest.sin_grupo_fijado_no_se_ve_ninguna_fila` (plataforma) y `AislamientoYSemillaTest` (todas las tablas de todos los módulos, con la semilla cargada) |
| Con el pool reducido a una conexión, dos peticiones seguidas de grupos distintos no se mezclan | `TransaccionesConGrupoTest.con_una_sola_conexion_dos_peticiones_seguidas_de_grupos_distintos_no_se_mezclan` |
| Al quitar a propósito una política RLS, el test de fuga falla | `AislamientoEntreGruposTest.al_quitar_a_proposito_una_politica_rls_el_test_de_fuga_falla`, `…al_desactivar_rls_en_una_tabla…` y `…al_quitar_la_politica_sin_sustituirla…` |
| Un revisor de migraciones rechaza una tabla sin `tenant_id` no nulo, RLS forzado y políticas, salvo que esté en la lista | `AislamientoEntreGruposTest.el_revisor_rechaza_una_tabla_sin_tenant_sin_rls_o_sin_politicas_y_vistas_o_funciones_inseguras` (también vistas sin `security_invoker` y `SECURITY DEFINER`); `todas_las_migraciones_pasan_el_revisor`. Lista: `backend/tables-without-group.yaml` |
| Un módulo que importa una clase interna de otro no compila en CI | `ImportarLoInternoNoCompilaTest` (compila de verdad una clase que importa lo interno y espera el error) y `ArquitecturaTest` |
| Si la transacción se deshace, no sale el evento. Si el consumidor recibe dos veces el mismo evento, actúa una vez | `OutboxTest.si_la_transaccion_se_deshace_no_sale_el_evento`, `…si_el_consumidor_recibe_dos_veces_el_mismo_evento_actua_una_vez` |
| Tras destruir la clave de una ronda, sus campos cifrados no se pueden leer y el resto sí | `CifradoDeCamposTest.tras_destruir_la_clave_de_una_ronda_sus_campos_no_se_leen_y_los_de_otra_si` |
| `make contracts` genera `familia.yaml` y `kraal.yaml`; en el primero no hay ninguna ruta ni tipo del kraal | `contracts/herramientas/generar.test.mjs`, `ContratosTest.familia_yaml_no_tiene_ninguna_ruta_ni_tipo_del_kraal`; `make test` comprueba que los generados están al día |
| `GET /salud` responde, y un fallo devuelve `application/problem+json` sin trazas internas | `SaludYErroresTest` (6) y Bruno `familia|kraal/00-base` |

### Alcance y dónde está

| # | Qué | Dónde |
|---|---|---|
| 1 | Estructura y `Makefile` | Raíz: `make up`, `abajo`, `limpiar`, `semilla`, `test`, `contratos`, `bruno`, `bruno-cobertura`, `registro` |
| 2 | Cuatro módulos, `plataforma` y `app`; pruebas de arquitectura | `backend/`; `ArquitecturaTest` (7): plataforma no conoce módulos, solo interfaz pública entre módulos, los BFF no tocan la base de datos, la API de familias no usa tipos del kraal ni al revés, solo `acceso` habla con OpenFGA |
| 3 | PostgreSQL 17, esquema y dos roles por módulo, Flyway por módulo | `infra/local/postgres/01-roles-y-esquemas.sql`, `FabricaModuloBd`, `backend/**/db/<modulo>/` |
| 4 | Tenant por transacción y RLS forzado | `GestorTransacciones` (rechaza antes de pedir conexión), `TransaccionesConGrupoTest` (5) |
| 5 | Tablas sin grupo y vínculo cuenta-persona por `app.cuenta_id` | `tables-without-group.yaml`, `SesionYContextoTest.los_vinculos_cuenta_persona_solo_los_ve_su_cuenta_o_su_grupo`, `…las_sesiones_solo_las_ve_su_cuenta` |
| 6 | Outbox con CloudEvents, reintentos, eventos procesados, errores y entrega grupo a grupo | `plataforma/outbox`, `OutboxTest` (7), esquemas en `contracts/events/` |
| 7 | Cifrado por sobre, clave por grupo y ronda | `plataforma/cifrado`, `CifradoDeCamposTest` (6): AAD con grupo, ronda, tabla, columna y fila |
| 8 | Auditoría de solo inserción | `plataforma.auditoria`, `AuditoriaTest` (3): ni el rol dueño puede modificarla |
| 9 | OpenFGA tras `Permisos`, modelo y sus pruebas | `modules/access/impl/src/main/resources/permisos/`, `ModeloDePermisosTest` (ejecuta la CLI de OpenFGA: 33 comprobaciones y que `modelo.json` es la traducción de `modelo.fga`), `AislamientoYSemillaTest.los_permisos_sembrados_siguen_el_modelo` |
| 10 | Ficheros S3 con prefijo por grupo y URL firmadas | `AlmacenS3`, `AlmacenDeArchivosTest` (4, contra RustFS real): prefijo `grupos/<grupo>/`, sin escapar con `..`, URL de máximo 15 minutos que caducan |
| 11 | Correo y buzón local | `CanalCorreoSmtp`, `CanalCorreoTest` (contra Mailpit real) |
| 12 | CI con filtro por carpeta | `.github/workflows/ci.yml`: `make test` y el entorno completo con `make bruno` y `make bruno-coverage` |
| 13 | Bruno | `bruno/`: tres colecciones, entrada con TOTP, `make bruno`, `make bruno-coverage`; ver abajo |

Además: sesión con grupo activo en servidor por `sid` (S2) en `Sesiones` y `FiltroDeContexto`
(`SesionYContextoTest`, 7); perfil de producción sin reloj móvil, sin semilla y sin clave local
(`PerfilProduccionTest`, `ConfiguracionPlataformaTest`); registro sin datos personales
(`RegistroSinDatosPersonalesTest`); semilla y realm de Keycloak coherentes y sintéticos (`SemillaYKeycloakTest`).

### Resultados de la última ejecución (18 dic 2026)

- `make test`: contratos 3/3, herramientas de Bruno 4/4, backend **74 pruebas en 18 clases, 0 fallos, 0 omitidas** (contra
  PostgreSQL 17, OpenFGA, RustFS y Mailpit en contenedores).
- `make bruno`, dos veces seguidas: familia 9 peticiones, 9 tests y 23 asserts; kraal 11, 11 y 29; recorridos
  15, 13 y 42. Todo en verde. Los informes JUnit no contienen tokens ni contraseñas.
- `make bruno-coverage`: 5/5 operaciones (`salud` en familia y kraal, y las tres del reloj de `dev.yaml`).
- Comprobaciones de que las pruebas detectan fallos: con el `JsonMapper` que rompía `ProblemDetail`,
  `SaludYErroresTest` da 4 fallos de 6; con una expectativa de permisos cambiada o `modelo.json` alterado,
  `ModeloDePermisosTest` falla; sin una petición, `make bruno-coverage` falla; con contraseña errónea, Bruno
  falla.

### Bruno

- `bruno/{familia,kraal,recorridos}`, cada una con `bruno.json`, `collection.bru` y `environments/local.bru`.
  Contraseña y secreto TOTP en `vars:secret`, pasados por `--env-var` desde el `.env` de la raíz.
- `00-entrar` en cada colección. Variables: `token_ana`, `token_javier`, `token_sofia`, `token_carmen`,
  `token_drago` (Iván, familia de Drago), `token_coordinacion_grupo` (Marta), `token_secretaria` (Pablo),
  `token_tesoreria` (Elena), `token_coordinacion_tropa` (Irene), `token_scouter_tropa` (Raúl),
  `token_coordinacion_drago` (Tomás). El código TOTP lo calcula el script de la carpeta.
- `familia|kraal/00-base`: salud, sin sesión (401), token falso (401) y ruta inexistente (404), todas con
  `codigo` y sin detalles internos. `recorridos/00-entorno`: salud y el reloj local (fijar, ver, restablecer).
- `bruno/tools/coverage.mjs` también rechaza peticiones sin `assert` ni `tests`.

### Supuestos nuevos

S10 a S20 en [decisiones-abiertas.md](decisiones-abiertas.md): `api`/`impl` por módulo, un pool y un Flyway por
módulo, auditoría en `plataforma`, contratos generados en el repositorio, contrato comprobado contra las rutas,
RustFS, detalles del Keycloak local, tablas mínimas de personas, `legado/`, alerta por registro y clave maestra.

La semilla añade una cuenta de familia en Drago (Iván, tutor de Noa) para probar fugas desde la app de familias.

### Pendiente y fuera (nada escondido en el código)

- **CI no se ha ejecutado en GitHub.** El flujo salta con `pull_request` y con `push` a `main`, y esta rama no
  tiene PR. Los mismos comandos pasan en local. Las versiones de las acciones (`checkout@v5`,
  `setup-java@v5`, `setup-node@v5`, `setup-gradle@v4`, `upload-artifact@v4`) no se han contrastado con la
  última publicada.
- **KMS:** no hay `AlmacenDeClaves` de producción (infraestructura en AWS, fuera del 00). Fuera de `local` y
  `test` el backend no arranca a propósito (S20).
- **Alerta real** de eventos con error: solo registro `ALERTA` y tabla (S19).
- El reloj de `/v1/dev/reloj` mueve la hora del dominio, no la validación de caducidad de los tokens.
- `bruno/muestras/` (PDF y foto inventados) llega con el paquete 05, que es el primero que sube archivos (hecho: `bruno/samples/`).
- No hay todavía consumidores de eventos ni endpoints con grupo: los tests de fuga y permisos por endpoint
  empiezan con el 02.
- App y web: no aplican al 00.

### Qué revisar con más cuidado

1. El modelo de permisos (`modelo.fga` y `modelo.fga.yaml`): sobre él se apoyan todos los paquetes.
2. Las políticas RLS y `tables-without-group.yaml`, sobre todo `acceso.cuenta_persona` y `acceso.sesion`, que se
   protegen por cuenta y no por grupo.
3. `GestorTransacciones` y `FiltroDeContexto`: de dónde sale el grupo y cuándo se fija.
4. Los supuestos S10 a S20, en especial S12 (auditoría en `plataforma`) y S17 (tablas de personas ya en el 00).
