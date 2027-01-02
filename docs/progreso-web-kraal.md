# Progreso de la web del kraal

La base del [paquete 01](paquetes/01-app-base-y-diseno.md) y las primeras pantallas con datos reales: entrar, inscripciones
y documentos; la parte 2: salud, cambios de datos, censo y revisión de datos; y la parte 3: documentos y textos para firmar,
pedirlos, familias e invitaciones, peticiones de vínculo y ajustes del grupo. **El aspecto de la parte 2 está
aprobado por el usuario (29 de diciembre de 2026).** El de las primeras pantallas (entrar, inscripciones y documentos) no se le
ha preguntado por separado. **El de la parte 3, también
(29 de diciembre de 2026).** No había imagen de ninguna y se han hecho con la guía y los componentes ya aprobados.

**Rediseño (29 y 30 de diciembre de 2026, S389 a S394, y S416).** Aprobado en Censo, Inscripciones y la ficha, y extendido a todas las
pantallas, con el logotipo nuevo y el mosaico en las de entrada y las vacías. **Inicio** es la portada nueva para quien responde
solicitudes. Falta que el usuario dé el visto bueno a la portada ya montada y a las bandejas vacías. Las pantallas de entrada se
rehicieron el 30 de diciembre con la propuesta que eligió: titular grande y una franja de mosaico al pie (S416).

## Pantallas hechas (29 de diciembre de 2026)

| Pantalla | Dirección | Capturas, en `web/kraal/e2e/__screenshots__/chromium` |
|---|---|---|
| Entrar, entrada fallida, sesión caducada, cuenta que no es del kraal, falta el segundo paso y elegir grupo | cualquiera sin sesión, o sin grupo elegido | `entrar-*`, `entrada-fallida-*`, `sesion-caducada-*`, `no-es-del-kraal-*`, `falta-segundo-paso-*`, `elegir-grupo-*` |
| Inicio: cifras del grupo, solicitudes, plazas y revisión de datos; por cargo, y vacío sin destinos | `/` | `inicio-*`, `inicio-seccion-*`, `inicio-vacio-*` |
| Inscripciones, por sección y con sus plazas | `/solicitudes/inscripciones` | `inscripciones-*` |
| Detalle, admitir y rechazar | `/solicitudes/inscripciones/{id}` | `inscripcion-*`, `admitir-*`, `rechazar-*` |
| Lista de espera | `/solicitudes/lista-de-espera` | `lista-de-espera-*` |
| Documentos | `/solicitudes/documentos` | `documentos-*` |
| Detalle, visor, ajustar y aprobar | `/solicitudes/documentos/{id}` | `documento-revisar-*`, `documento-visor-*`, `documento-ajustar-*` |
| Cambios de datos: comparar, aprobar, una parte o nada | `/solicitudes/datos/{id}` | `datos-*`, `datos-revisar-*`, `datos-ajustar-*` |
| Cambios de salud: cerrado, abierto y ajustar | `/solicitudes/salud/{id}` | `salud-*`, `salud-cerrada-*`, `salud-revisar-*`, `salud-ajustar-*` |
| Censo; en el móvil, también eligiendo y ya pedido | `/censo` | `educandos-*`, `educandos-elegir-360-*`, `educandos-pedido-360-*` |
| Ficha de la persona, con la salud cerrada y abierta | `/censo/{id}` | `ficha-*`, `ficha-salud-*` |
| Revisiones de datos | `/censo/revisiones` | `revisiones-*` |
| Pedir que revisen sus datos | `/censo/revisiones/nueva` | `pedir-revision-*` |
| Seguimiento y recordar | `/censo/revisiones/{id}` | `revision-*`, `revision-recordar-*` |
| Pedir un documento a varias personas | `/censo` | `pedir-documento-*` |
| Quién firmó y quién no autoriza, en la ficha | `/censo/{id}` | `ficha-no-autoriza-*` |
| Documentos que pide el grupo | `/documentos` | `tipos-*` |
| Un documento, con y sin texto | `/documentos/{id}` | `tipo-*`, `tipo-sin-texto-*` |
| Crear y editar | `/documentos/nuevo`, `/documentos/{id}/editar` | `tipo-nuevo-*`, `tipo-editar-*` |
| Escribir y publicar el texto | `/documentos/{id}/texto` | `texto-*` |
| Una versión publicada | `/documentos/{id}/versiones/{n}` | `version-*` |
| Familias | `/familias` | `tutores-*`, `invitar-*` |
| Peticiones de vínculo | `/solicitudes/vinculos/{id}` | `vinculos-*`, `peticion-vinculo-*` |
| Actividades: próximas y anteriores | `/actividades` | `actividades-*` |
| Una actividad: quién va, firmas, lista de espera y fichas de salud | `/actividades/{id}` | `actividad-*`, `actividad-espera-*`, `actividad-reunion-*`, `actividad-monitor-*` |
| Cambiar plazas y cancelar; recordar, ofrecer, inscribir y publicar no tienen captura | en un diálogo | `actividad-plazas-*`, `actividad-cancelar-*` |
| Crear, editar y publicar | `/actividades/nueva`, `/actividades/{id}/editar` | `actividad-nueva-*`, `actividad-editar-*` |
| Pagos, y sin cuenta del grupo; pedir uno, en un diálogo | `/pagos` | `pagos-*`, `pagos-sin-cuenta-*` |
| Justificantes por revisar | `/pagos/justificantes/{id}` | `justificantes-*` |
| Un pago, su recibo y su devolución | `/pagos/{id}` | `pago-*`, `devolucion-*` |
| Cuotas, una cuota y crear | `/pagos/cuotas`, `/pagos/cuotas/{id}`, `/pagos/cuotas/nueva` | `cuotas-*`, `cuota-*`, `cuota-nueva-*` |
| Planes de quien entra | `/pagos/planes/{id}` | `planes-*` |
| Cuenta del grupo y descuento por hermanos | `/pagos/cuenta` | `cuenta-*` |
| Bajas y borrado de datos: por responder, fuera de plazo, solo borrar y respondida | `/solicitudes/bajas/{id}` | `bajas-*`, `baja-pedida-*`, `baja-tarde-*`, `baja-solo-borrar-*`, `baja-respondida-*` |
| Dar de baja, con y sin petición de la familia | `/censo/{id}/baja` | `dar-de-baja-*`, `dar-de-baja-sin-pedir-*` |
| Tablón: los anuncios, uno con quién lo ha confirmado, un borrador, escribir y corregir | `/comunicacion`, `/comunicacion/anuncios/{id}`, `/comunicacion/anuncios/nuevo`, `/comunicacion/anuncios/{id}/editar` | `tablon-*`, `anuncio-*`, `anuncio-borrador-*`, `anuncio-nuevo-*`, `anuncio-editar-*` |
| Avisos de sección: los enviados, uno con sus lecturas, y enviar | `/comunicacion/avisos`, `/comunicacion/avisos/{id}`, `/comunicacion/avisos/nuevo` | `avisos-*`, `aviso-*`, `aviso-nuevo-*` |
| Preparar la próxima ronda, y revisarla antes de abrirla | `/censo/renovacion/nueva`, `/censo/renovacion/{id}`, `/censo/renovacion/{id}/fechas` | `ronda-nueva-*`, `ronda-*` |
| Seguir la renovación; secretaría, solo quién no continúa | `/censo/renovacion/{id}` | `renovacion-*`, `renovacion-secretaria-*` |
| Correo del grupo, y la vuelta del proveedor | `/ajustes`, `/ajustes/correo` | `ajustes-*` |
| Ajustes del grupo | `/ajustes` | `ajustes-*`, `ajustes-sin-verificar` |

Falta la parte web de lo demás: alta, derechos y documento de custodia (03), bloquear una cuenta que abusa (04), el
formulario de salud del grupo (07) y activar el segundo paso (02). Lo decidido sin preguntar, en S260 a
S275, S320 a S334, S370 a S388, S443, S444, S460, S461 y S489 a S494 de [decisiones-abiertas.md](decisiones-abiertas.md). Para probarlo: [probar-la-app.md](probar-la-app.md).

## Cómo se arranca

Desde `web/` (Node 22 y pnpm 10):

```
pnpm install
pnpm dev:kraal      # http://localhost:3001
pnpm build:kraal && pnpm start:kraal
pnpm test           # unitarias de common y kraal, con la regla que separa las dos aplicaciones
pnpm typecheck
pnpm e2e:kraal      # Playwright en Chromium, contra la versión compilada, con datos inventados
pnpm e2e:kraal:real # recorridos contra el backend real, en el puerto 3001. Necesita make up y make seed
pnpm --filter @mikraal/kraal check:production   # compila como en producción y comprueba que no lleva datos inventados
```

`pnpm dev`, `build`, `start` y `e2e` siguen siendo los de la app de familias. Las dos se pueden tener abiertas a la vez.

- `/galeria`: todos los componentes. `/galeria/marco/censo` y las demás del menú: el marco con pantallas de ejemplo.
- `/simulador`: quién trabaja (cinco cargos) y cómo responde el servidor (normal, lento, con error, sin conexión, sesión
  terminada, sin segundo paso, cuenta de familia, varios grupos, que otra persona se adelante y grupo sin verificar).

`e2e:kraal:real` y `e2e:real` (el de la app) no se pueden pasar a la vez: los dos mueven el reloj del backend.

Como en la app, `MIKRAAL_DEPLOYMENT=local` enciende los datos inventados; sin esa variable la compilación es de producción y,
si se le piden, no compila. Además, la galería, el simulador y el servidor de mentira son ficheros `*.dev.ts(x)`, que en
producción ni siquiera son rutas.

## Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Tokens y tema de Tailwind. Aspecto: `docs/diseno/tokens-kraal.json`, que apunta a los colores de la app. Espacios y anchos: `docs/diseno/tokens.json` | `web/common/scripts/generate-kraal.mjs` |
| Formatos de importe, fecha y ronda; catálogo con caída de idioma | `web/common/src/formats.ts` y `catalogue.ts` |
| Regla que separa las aplicaciones | `web/common/test/boundaries.test.ts` |
| Textos en castellano, con uno por cada `code` del contrato | `web/kraal/lib/i18n/es-ES.ts` |
| Cliente de la API: tipos generados de `kraal.yaml`, tiempos, reintentos y errores | `web/kraal/lib/api` |
| Destinos del menú, y cuáles tienen pantalla | `web/kraal/lib/navigation` |
| Quién trabaja y dónde | `web/kraal/lib/workspace` |
| Reenvío de `/v1/**` al backend, en el mismo dominio y con `X-Forwarded-Host` | `web/kraal/proxy.ts` |
| Entrar, salir y sesión terminada | `web/kraal/lib/access` y `components/access` |
| Áreas de «Solicitudes», cola y «otra persona se ha adelantado» | `web/kraal/lib/requests` y `components/requests` |
| Inscripciones | `web/kraal/lib/enrollments` y `components/enrollments` |
| Documentos y visor | `web/kraal/lib/documents` y `components/documents` |
| Cambios de datos, campo a campo | `web/kraal/lib/data-changes` y `components/data-changes` |
| Salud: abrir una sola vez (`lib/use-opening.ts`), leer, ajustar, y a quién se ofrece (`lib/health/viewer.ts`) | `web/kraal/lib/health` y `components/health` |
| Censo y ficha | `web/kraal/lib/roster` y `components/roster` |
| Revisiones de datos | `web/kraal/lib/periods` y `components/periods` |
| Tipos de documento, textos por idioma y redacción, y versiones | `web/kraal/lib/document-types` y `components/document-types` |
| Pedir un documento (`lib/roster/asking.ts`) y firmas de la ficha | `web/kraal/components/roster` |
| Tutores y personas adultas, sacados del Censo, e invitaciones | `web/kraal/lib/families` y `components/families` |
| Peticiones de vínculo | `web/kraal/lib/link-requests` y `components/link-requests` |
| Actividades: cliente, cómo se dice cada una y borrador del formulario | `web/kraal/lib/activities` y `components/activities` |
| Día fijo para las pruebas de las actividades, solo con datos inventados | `web/kraal/lib/fake/clock.ts` |
| Ajustes, enlace y QR (`lib/settings/qr.ts`, dibujado en el navegador) | `web/kraal/lib/settings` y `components/settings` |
| Lo que solo se ofrece a algunos, según los destinos que da el servidor | `web/kraal/lib/workspace/offers.ts` y `components/frame/OnlyFor.tsx` |
| Textos a medio escribir, solo en memoria | `web/kraal/components/frame/Drafts.tsx` |
| Servidor de mentira, que recuerda lo decidido en cada navegador | `web/kraal/lib/fake` |
| Bloque morado, mosaico quieto y animado, y logotipo | `web/kraal/components/BrandPanel.tsx`, `components/mosaic` y `components/Logo.tsx` |
| Marco, revisión, estados y piezas de shadcn/ui | `web/kraal/components/{frame,review,states,ui}` |

## Cómo se añade una pantalla

1. Una página en `app/(kraal)/…` que dibuje `<KraalPage title trail action>`. `action` es una sola: no caben dos.
2. Su dirección en `lib/navigation/routes.ts`. Aparece en el menú de quien el servidor diga.
3. Los datos, con `useResource` y `<ResourceView>`, que ya traen cargando, vacío, error, sin conexión y sesión terminada.
4. Tabla con `DataTable`; bandeja con `ReviewTray`, `useQueue`, `ChangeComparison`, `ReviewActions` y `ReasonDialog`.
5. Una decisión se envía con `useAction` (doble pulsación, sin efecto) y `decide`, que sabe decir que otra persona se ha
   adelantado. Otro diálogo se hace con `ReviewDialog` y `DecisionForm`.
6. **Datos de salud:** nunca con `useResource`, que vuelve a pedir solo. Con `useOpening` y `ClosedHealth`: una pulsación, una
   petición. Tampoco en una `DataTable`, un contador, un título ni una dirección.
7. **Otra persona a la vez:** el contrato no lleva versión al cambiar un tipo, publicar un texto o guardar los ajustes. Se pregunta
   justo antes de guardar y, si algo cambió, se dice y lo escrito se pone encima (`rebased`).
8. **Correos y direcciones de las familias:** solo en la ficha y en el diálogo de invitar, y solo para quien gestiona familias.
9. Si es otra clase de solicitud, una entrada en `lib/requests/areas.ts`: con eso sale en el desplegable «Tipo de solicitud» y la campana lleva a ella.

## El acceso

- `SessionGate` ocupa el sitio de todo lo demás cuando no hay sesión: el marco entero se desmonta y con él lo cargado.
- `lib/workspace` dice en qué punto está quien entra: trabajando, sin segundo paso, sin grupo elegido o no es del kraal.
- `lib/access/session-watch.ts` avisa a todas las pestañas de que la sesión ha terminado. `idle-clock.ts` cuenta las dos horas
  sin uso sin preguntar al servidor.
- Cada petición con la cookie cuenta como uso: no hay ninguna automática. La única que se repite sola es la carga que se quedó
  sin conexión, una vez, cuando vuelve.

## Quién trabaja y qué puede abrir (S200, hecho el 28 de diciembre de 2026)

`GET /v1/kraal/workspace` da el grupo con su zona horaria, la ronda abierta si la hay, los cargos y los destinos. El servidor
decide los destinos; la web solo los enseña, y solo los que tienen pantalla.

- La forma es la propuesta, con un añadido: la sección lleva su tipo (`troop`), porque ya existía `SectionSummary` y así no hay
  dos formas de decir lo mismo.
- `lib/workspace/api-source.ts` lee la operación. El nombre de la persona sigue saliendo de `/v1/accounts/me`.
- Los cargos llegan como códigos y el texto lo escribe el menú con el catálogo («Coordinación de Tropa»). Si hay varios, salen
  todos. Por eso cambian también `lib/workspace/types.ts`, `Navigation.tsx` y el catálogo.
- El servidor de mentira responde lo mismo que el real para cada cargo: **Actividades y Pagos ya no salen** (no existen aún), y
  Tesorería no ve ninguno. Sin segundo paso ya no se dibuja el marco: se dice qué falta. Las capturas se han actualizado.
- Las fechas salen en la zona horaria del grupo.

El fallo del contrato (S203) está corregido y el generador de tipos ya no lo compensa.

## Aspecto: herramienta de gestión (S389, 29 de diciembre de 2026)

Sustituye al aspecto de la app (S205). Las reglas están en [guia-web-kraal.md](diseno/guia-web-kraal.md) y los valores en
[tokens-kraal.json](diseno/tokens-kraal.json). Aprobado en tres pantallas y extendido a las demás, con las capturas de referencia
renovadas.

## Filtros (S420, 30 de diciembre de 2026)

A petición del usuario: demasiados botones para filtrar. Ahora hay **un control por criterio**, con la regla en la
[guía](diseno/guia-web-kraal.md). Botones a la vista, antes y después:

| Pantalla | Antes | Ahora |
|---|---|---|
| Solicitudes: Inscripciones | 10 | 2 |
| Lista de espera, Cambios de salud y Cambios de datos | 9 | 2 |
| Documentos por revisar | 12 | 3 |
| Peticiones de vínculo | 6 | 1 |
| Censo | 7 | 2 |
| Familias | 5 | 1 |
| Tipos de documento | 2 | 1 |
| Una revisión de datos | uno por sección | 1 |
| Escribir un texto para firmar | uno por idioma y lector | 2 |

- `FilterSelect` y `FilterToggle`, en `components`; el tipo de solicitud, en `components/requests/AreaPicker.tsx`. Los tres comparten
  `components/ui/picker.tsx`. `AnswerChips` queda solo para contestar en formularios.
- Con el teclado: se abre con Intro, se recorre con flechas, Inicio y Fin, y al cerrar se vuelve al control.
- Quien llega con la dirección de una bandeja que no es suya ve «Tipo de solicitud Elegir» y puede ir a las suyas.
- En las pruebas, `chooseFilter` y `goToArea` (`e2e/pickers.ts`).
- **Comprobado:** `e2e/filters.spec.ts` (cuántos controles hay en cada pantalla, teclado, axe con la lista abierta, claro y oscuro,
  1440 y 360) y, contra el servidor real, las pruebas de acceso, solicitudes y salud. **Sin comprobar:** lector de pantalla, Safari y
  móviles reales.

## Listas en el móvil (S421) y pedir un documento (S422), 30 de diciembre de 2026

Por debajo de 768 px, Censo, Familias y Documentos son una lista y no una tabla apilada. El usuario eligió la
[propuesta A](diseno/kraal/propuestas/censo-movil/README.md).

- `components/DataTable.tsx` decide: la tabla (`WideTable`) o la lista (`RowList.tsx`). Cada pantalla dice con `inBrief` qué
  enseña una fila en el móvil. En el Censo es `components/roster/in-brief.ts`.
- `components/SelectionDock.tsx` es la barra de abajo, con la acción y después la confirmación. Mide su alto (`--dock`) para que
  la página deje ese hueco. Al cerrarse el diálogo, el foco va a ella.
- Quien ya tiene un documento no lo recibe otra vez. El diálogo lo pregunta al servidor al abrirse, dice a cuántos falta cada
  documento y nombra a quien se queda fuera.

## Inicio (S394, 30 de diciembre de 2026)

- En `components/home`. Cada panel pide lo suyo y falla por separado; las plazas se piden una vez para la cifra y para su panel.
- Solo usa operaciones que ya existían: `summary`, `settings` (coordinación de grupo) y `update-periods` (quien gestiona
  familias). A quien no puede verlas no se le piden.
- `offeredDestinations` (`lib/workspace/offers.ts`) decide quién tiene «Inicio». El resto va a su primer destino, como antes.
- «Próximas actividades» (12) es lo primero de la columna izquierda, para quien tiene «Actividades».
- «Cuotas y pagos» (13), en la columna derecha, para quien tiene «Pagos».

## Actividades (paquete 12): hechas el 30 de diciembre de 2026

Con el diseño aprobado por el usuario, en [diseno/kraal/propuestas](diseno/kraal/propuestas/README.md). Lo que cambia respecto a él, en S425.

- Qué puede hacer cada persona lo dice el servidor en cada actividad. La web no lo deduce del cargo.
- El borrador del formulario vive en memoria. Si otra persona guardó antes, se dice y lo escrito se pone encima.
- Las fichas de salud son un bloque aparte: solo dicen de quién hay que leerla, y cada una se abre desde la ficha de la persona.
- **Falta en el contrato:** la copia de la autorización firmada y qué cambió cuando hay que firmar otra vez.

## Pagos (paquete 13): hechos el 30 de diciembre de 2026

Con el diseño aprobado por el usuario, en [diseno/kraal/propuestas](diseno/kraal/propuestas/README.md#pagos-en-la-web-del-kraal). Lo que cambia
respecto a él, en S443 y S444.

- En `components/payments` y `lib/payments`. Los datos de mentira, en `lib/fake/payments.ts`, con tres situaciones nuevas en
  `/simulador`: sin cuenta, hay que entrar otra vez y sin destinos.
- **Quien acaba de entrar y tiene su plan por confirmar** recibe una cuota nueva dentro de ese plan (S436): cuenta entre las personas
  a las que se pide, pero su familia no la ve hasta que se confirma.
- Lo que cuesta una cuota lo calcula el servidor (S441); la web lo pide cuando quien escribe para un momento.
- **Falta en el contrato:** filtrar los pagos por sección o por cuota.

**Resultados (30 dic 2026, Chromium):** 319 pruebas de funciones sueltas; las de Playwright con datos de mentira, enteras, y después las que
hubo que tocar, con capturas nuevas de los pagos y renovadas las del inicio; y 44 contra el backend real, 4 de ellas nuevas. La batería real
destapó cuatro pruebas de documentos y revisiones que buscaban un botón retirado con S427: corregidas y repetidas.

## Bajas y borrado de datos (paquete 14): hechas el 31 de diciembre de 2026

Con el diseño aprobado por el usuario, en [diseno/kraal/propuestas](diseno/kraal/propuestas/README.md#bajas-y-borrado-de-datos-en-la-web-del-kraal).

- En `components/rights-requests` y `lib/rights-requests`. Los datos de mentira, en `lib/fake/rights.ts`.
- **«Dar de baja» en la ficha** sale si el servidor dice que la persona responde estas peticiones, sin mirar su cargo.
- **Dar de baja desde la ficha nunca borra datos**, salvo que la familia lo haya pedido: entonces es la misma pantalla y responde a su petición.
- Lo que se cierra y lo que se guarda lo dice el servidor para el día elegido.
- El número de los filtros ya no se queda solo en otra línea en el móvil.

**Resultados (31 dic 2026, Chromium):** 327 pruebas de funciones sueltas, 8 nuevas. Las 678 de Playwright con datos de mentira, enteras: fallaron 27, todas por
lo nuevo (tres solicitudes más que contar, una fila más en el inicio, «Dar de baja» en la ficha y el número de los filtros); corregidas o con la
captura renovada tras mirarla, y repetidas. 3 nuevas contra el backend real; la batería real entera, 47 de 47. Bruno: los recorridos, enteros.

## Pedidos, plazos y control de pagos (paquetes 15 y 17): hechos el 31 de diciembre de 2026

Con el diseño aprobado. «Ingresos y gastos» no se había dibujado antes: el usuario aprobó su aspecto ya programado, el 1 de enero de 2027.

- **Pedidos**, en `components/orders`, `lib/orders` y `/pagos/pedidos`: abrir, cambiar y cerrar uno, qué hay que encargar por tallas, quién ha pedido, marcar
  la entrega y cancelar. Los de mentira, en `lib/fake/orders.ts`.
- **Plazos en una actividad:** `components/activities/PartsField.tsx`. Los plazos tienen que sumar el precio.
- **Un justificante de varios plazos** se busca por el importe entero y se responde una vez (S484).
- **Quién ha pagado**, marcar a mano y deshacerlo, y el archivo para Excel: `/pagos/quien-ha-pagado`.
- **Ingresos y gastos:** `/pagos/ingresos-y-gastos`. Lo que pagan las familias cuenta solo; lo demás se apunta a mano. No sabe lo que hay en el banco, y lo dice.

**Resultados (31 dic 2026, Chromium):** 356 pruebas de funciones sueltas. Las de Playwright con datos de mentira, enteras: 680 bien; fallaron tres por textos
que habían cambiado, cuatro por un título repetido para lectores de pantalla en «Ingresos y gastos» (era un fallo de la pantalla) y las demás por capturas nuevas o cambiadas.
Corregidas, renovadas y repetidas las afectadas. Las 50 contra el backend real, bien: 3 nuevas, un pedido hasta entregarlo, una transferencia que paga dos plazos, y un gasto apuntado y anulado.

## Comunicación y renovación (paquetes 11 y 10): hechas el 2 de enero de 2027

Con el diseño aprobado por el usuario el 2 de enero, en [diseno/kraal/propuestas](diseno/kraal/propuestas/README.md). No ha hecho falta cambiar el contrato.

- **Tablón y avisos**, en `components/communication` y `lib/communication`. Los de mentira, en `lib/fake/communication.ts`. Un anuncio se puede corregir y
  retirar; un aviso, no, y se dice antes de enviarlo.
- **Correo del grupo**, en `components/settings/GroupEmail.tsx` y `lib/group-email`. Lo que el proveedor pone en la dirección se usa una vez, se borra de
  la barra y no sale en los registros del servidor web.
- **Renovación**, en `components/rounds` y `lib/rounds`. Los de mentira, en `lib/fake/rounds.ts`. Se entra por una franja en Censo.
- **La campana** lleva de «No continúan la próxima ronda» a la renovación. Ya no queda ninguna cosa pendiente sin pantalla.

**Resultados (2 ene 2027, Chromium):** 389 pruebas de funciones sueltas. Las de Playwright con datos de mentira, enteras: 863 bien de 865. Falló una porque el menú
tiene un destino más, y la del tamaño de lo que se pulsa, que recorría todas las pantallas en una sola prueba y ahora hace una por pantalla; repetidas las dos, bien. Las
58 contra el backend real, bien (57 en la pasada entera; la otra pedía un texto equivocado, corregida y repetida). 8 nuevas: un anuncio con un adjunto desde que se publica hasta que se retira, visto por la familia; un aviso de un
scouter; conectar y desconectar el correo con el proveedor de pruebas; preparar, cambiar y cancelar una ronda; y una familia que dice que no continúa,
otra a la que se recuerda y el plazo ampliado.

**Dos personas con la misma ronda (S491, 2 ene 2027):** cambiar fechas o plazas va sobre la versión que se leyó (`rebased` en `lib/rounds/draft.ts`). Si otra persona
la cambió entre tanto, se dice y «Seguir» junta las dos cosas: lo que has tocado tú y lo demás como lo dejó ella. Una prueba con datos de mentira y otra contra el backend real, bien.

**Sin comprobar:** conectar una cuenta de Google o de Microsoft, porque hace falta registrar la aplicación en cada uno. Contra el backend real,
abrir una renovación desde la web: se hace con datos de mentira, y en los recorridos de Bruno desde la API.

## Decisiones tomadas por mi cuenta (revisables)

- **shadcn/ui escrito a mano.** La red bloquea `ui.shadcn.com`, así que su herramienta no puede bajar nada. Los componentes siguen
  su estructura (Radix, `cva`, `data-slot`, `cn`) y está `components.json` para usarla cuando se pueda.
- **Tailwind sin su paleta ni su escala:** solo existen los tokens. Un color o un espacio a mano no
  tiene clase que lo pinte.
- **Textos del kraal en `web/kraal`**, no en `web/common`: solo los usa él y así no viajan a la app de familias. Lo común es la
  caída de idioma.
- **Tabla en el móvil:** es una lista, también para el lector de pantalla (S421). En escritorio, el detalle del chip se corta y el
  lector lo lee entero.
- **Solo cuenta como seleccionado lo que está a la vista:** al filtrar, nadie actúa sobre filas que no ve.
- **Bandeja por debajo de 1200 px:** lista o detalle, no los dos. Al resolver, el foco pasa al siguiente.
- **`no-store` en** todas las páginas, no solo las sensibles.
- **Fuentes duplicadas** (`web/kraal/app/fonts`), igual que las de la app. Conviene llevarlas a `web/common`, y también
  `dataSource`, cuando termine la sesión que toca `web/family`.
- **CI:** flujo nuevo `web.yml` (unitarias, tipos y compilaciones de las dos). No ejecuta Playwright: las capturas de referencia
  no se han probado en esas máquinas.

Más, en [decisiones-abiertas.md](decisiones-abiertas.md), S200 a S206.

## Comprobado

- **Unitarias:** cliente (tiempos, reintentos, cancelación, códigos), un texto por cada `code`, destinos, campana, selección, cola,
  cambios, datos inventados, formatos, colores iguales a los de la app y contraste de los pares en los dos temas.
- **Playwright, Chromium:** diez pantallas en claro y oscuro a 360 y 1440 px, y las tres con más dibujo también a 1200; axe en
  todas; letra al 200 %; menú, campana, comparador y diálogo; solo teclado; cinco cargos; todos los estados; todo lo pulsable de 48 px o más; chips
  dentro de su columna; `no-store`; nada personal en el navegador ni en las direcciones.
- **A mano:** la compilación de producción no lleva galería, simulador, servidor de mentira ni datos inventados.

- **Contra el backend real** (`e2e:kraal:real`): entrar con segundo paso y volver a la misma página; 2 horas sin uso y 10 desde
  que se entra; cerrar aquí y en todos los dispositivos; cuenta de familia; documento rechazado, vuelto a enviar y aprobado;
  ajustar; dos personas a la vez; admitir; rechazar con nota interna que la familia no recibe; quien solo coordina una sección;
  nada personal en el navegador.
  Y de la parte 2: domicilio aprobado y teléfono rechazado, con su motivo; un cambio de salud aprobado, otro ajustado y otro
  rechazado; abrir una ficha deja una sola entrada, que la familia ve; secretaría no ve la salud ni con la dirección, ni deja un
  intento; quien coordina una sección no ve las de otra; y una revisión entera, con una respuesta sin rellenar la salud y un
  recordatorio que llega al correo.
  Y de la parte 3: un tipo de leer y firmar con tres versiones, firmado por la familia, con y sin pedir otra firma, y visto en la
  ficha; un «No» a la imagen que pasa a «Sí»; un documento pedido a dos familias y no a una tercera, y archivado; invitar, reenviar
  a otra dirección y anular, comprobando con la familia qué enlaces abren; peticiones de vínculo; cerrar el plazo, esconder el
  grupo y renovar su enlace, y lo que nota la familia; dos personas en los ajustes; y quien no tiene permiso, tampoco con la
  dirección. Cada prueba deja el grupo como estaba, menos el enlace de Drago 77, que cambia en cada pasada.
  Y el 30 de diciembre: con dos elegidas, a quien ya firmó no se le pide otra vez, visto desde las dos familias.
  Y del paquete 12 (`e2e-real/activities.spec.ts`): una salida desde el borrador hasta cancelarla, con una familia que se inscribe, otra
  que espera y recibe la plaza, y un cambio de lugar que pide firmar otra vez; un scouter que inscribe en el momento; el recordatorio,
  que llega al correo sin decir qué actividad es; y secretaría, que no ve las fichas de salud.
  Y del paquete 13 (`e2e-real/payments.spec.ts`): un pago desde que se pide hasta su recibo, con un justificante devuelto por el camino, y
  otro que se deja de pedir; una cuota con tres plazos, el plan de quien entra después, ajustado y confirmado, y cerrarla; cambiar la
  cuenta entrando otra vez; y secretaría, que no ve los pagos.
- **Pagos** (`e2e/payments.spec.ts`): permisos, dos personas a la vez, borradores, errores de cada formulario y que nada quede en el navegador.
- **Actividades** (`e2e/activities.spec.ts`): permisos de cada cargo, diálogos, avisos, borrador, dos personas a la vez y fallos.
- **Listas en el móvil** (`e2e/row-list.spec.ts`): al elegir no se mueve nada; la barra siempre a la vista y sin tapar a quien usa
  el teclado; salir sin dejar a nadie elegido; el foco después de pedir; letra al 200 % y los dos temas.
- **El QR:** una prueba lo dibuja y lo lee con un lector (`test/settings.test.ts`). Falta leerlo con móviles, impreso.
- **Privacidad de la salud:** con valores reconocibles que se buscan en almacenamiento, cachés, direcciones, título, historial y
  consola, y contando las aperturas (`e2e/health.spec.ts`, `e2e/roster.spec.ts`).
- **Tiempo máximo de una petición:** se cuenta a mano y ya no con `AbortSignal.any`, que en Node podía perderse y dejar la
  petición sin rendirse. En Chromium no se ha podido reproducir. El código corregido es `lib/api/transport.ts`.

## Por corregir

Vistos el 30 de diciembre de 2026 al recorrer la web entera en un prototipo:

- En los ajustes, «El navegador no ha dejado copiarlo» sale en verde y con la marca de hecho, aunque es un fallo.
- En la lista de espera, el inicio cuenta desde que se puso en espera y la lista enseña cuándo se envió: parecen contradecirse.
- En los datos de mentira, una revisión y una invitación llevan fechas de 2099.

## Sin comprobar

- **WebKit y Safari:** la red bloquea su descarga (`cdn.playwright.dev`). Falta añadirlo a `playwright.config.ts` con sus capturas.
- TalkBack, VoiceOver y NVDA de verdad: solo están probados los nombres, papeles y estados que reciben.
- Móviles reales. La letra al 200 % se prueba cambiando el tamaño base, no con el ajuste del sistema.
- Un grupo sin verificar contra el backend real: los dos de la semilla están verificados.
- Cambiar de grupo contra el backend real: nadie de la semilla tiene cargo en dos.
- Admitir a una persona adulta contra el backend real: solo con el servidor de mentira.
- Una adulta con su propia ficha contra el backend real, y una revisión que se cierra sola al pasar el último día.
- `web.yml` no se ha ejecutado todavía en GitHub.
