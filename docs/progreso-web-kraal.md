# Progreso de la web del kraal

La base del [paquete 01](paquetes/01-app-base-y-diseno.md) y las primeras pantallas con datos reales: entrar, inscripciones
y documentos; y la parte 2: salud, cambios de datos, censo y revisión de datos. **El aspecto de la parte 2 está
aprobado por el usuario (29 de diciembre de 2026).** El de las primeras pantallas (entrar, inscripciones y documentos) no se le
ha preguntado por separado. No había imagen de ellas y se han hecho con la guía y los componentes ya aprobados.

## Pantallas hechas (29 de diciembre de 2026)

| Pantalla | Dirección | Capturas, en `web/kraal/e2e/__screenshots__/chromium` |
|---|---|---|
| Entrar, sesión caducada, cuenta que no es del kraal, falta el segundo paso | cualquiera sin sesión | `entrar-*`, `sesion-caducada-*`, `no-es-del-kraal-*`, `falta-segundo-paso-*` |
| Inscripciones, por sección y con sus plazas | `/solicitudes/inscripciones` | `inscripciones-*` |
| Detalle, admitir y rechazar | `/solicitudes/inscripciones/{id}` | `inscripcion-*`, `admitir-*`, `rechazar-*` |
| Lista de espera | `/solicitudes/lista-de-espera` | `lista-de-espera-*` |
| Documentos | `/solicitudes/documentos` | `documentos-*` |
| Detalle, visor, ajustar y aprobar | `/solicitudes/documentos/{id}` | `documento-revisar-*`, `documento-visor-*`, `documento-ajustar-*` |
| Cambios de datos: comparar, aprobar, una parte o nada | `/solicitudes/datos/{id}` | `datos-*`, `datos-revisar-*`, `datos-ajustar-*` |
| Cambios de salud: cerrado, abierto y ajustar | `/solicitudes/salud/{id}` | `salud-*`, `salud-cerrada-*`, `salud-revisar-*`, `salud-ajustar-*` |
| Censo | `/censo` | `educandos-*` |
| Ficha de la persona, con la salud cerrada y abierta | `/censo/{id}` | `ficha-*`, `ficha-salud-*` |
| Revisiones de datos | `/censo/revisiones` | `revisiones-*` |
| Pedir que revisen sus datos | `/censo/revisiones/nueva` | `pedir-revision-*` |
| Seguimiento y recordar | `/censo/revisiones/{id}` | `revision-*`, `revision-recordar-*` |

Falta la parte web de lo demás: peticiones de vínculo, invitaciones, alta, baja y derechos (03), tipos de documento (05), textos
para firmar (06), el formulario de salud del grupo (07), rondas (10), avisos (11) y ajustes. Lo decidido sin preguntar, en S260 a
S275 y S320 a S334 de [decisiones-abiertas.md](decisiones-abiertas.md). Para probarlo: [probar-la-app.md](probar-la-app.md).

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
  terminada, sin segundo paso, cuenta de familia, varios grupos, y que otra persona se adelante).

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
| Servidor de mentira, que recuerda lo decidido en cada navegador | `web/kraal/lib/fake` |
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
7. Si es otra clase de solicitud, una entrada en `lib/requests/areas.ts`: con eso sale su pestaña y la campana lleva a ella.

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

## Aspecto: el de la app de familias

Pedido por el usuario el 28 de diciembre de 2026 (S205). Mismos colores, letras, esquina recta, titulares grandes y logotipo
morado, sin bordes ni sombras. Lo que la app no tiene y aquí hace falta se resolvió con sus mismas reglas:

- **Menú** sobre gris, con el destino elegido en lila. **Tabla:** cada fila es una tarjeta gris, y en lila si está elegida.
- **Estados:** solo lleva fondo morado lo que pide algo; lo hecho lleva marca y lo que está en otras manos, reloj.
- **Detalle de la bandeja:** cabecera morada con la pluma, como la tarjeta de la persona en 13.
- **Panel de la campana:** en lila, para que se distinga de lo que tapa sin usar sombra.
- **Oscuro (S206):** la app no lo tiene. Aquí sale de sus mismos colores, sin ninguno nuevo. Aprobado el 28 de diciembre de 2026.

## Decisiones tomadas por mi cuenta (revisables)

- **shadcn/ui escrito a mano.** La red bloquea `ui.shadcn.com`, así que su herramienta no puede bajar nada. Los componentes siguen
  su estructura (Radix, `cva`, `data-slot`, `cn`) y está `components.json` para usarla cuando se pueda.
- **Tailwind sin su paleta ni su escala:** solo existen los tokens. Un color o un espacio a mano no
  tiene clase que lo pinte.
- **Textos del kraal en `web/kraal`**, no en `web/common`: solo los usa él y así no viajan a la app de familias. Lo común es la
  caída de idioma.
- **Tabla en el móvil:** cada fila pasa a tarjeta con sus etiquetas, y sigue siendo una tabla para el lector de pantalla. En
  escritorio, el detalle del chip se corta y el lector lo lee entero.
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
- **Privacidad de la salud:** con valores reconocibles que se buscan en almacenamiento, cachés, direcciones, título, historial y
  consola, y contando las aperturas (`e2e/health.spec.ts`, `e2e/roster.spec.ts`).
- **Tiempo máximo de una petición:** se cuenta a mano y ya no con `AbortSignal.any`, que en Node podía perderse y dejar la
  petición sin rendirse. En Chromium no se ha podido reproducir. El código corregido es `lib/api/transport.ts`.

## Sin comprobar

- **WebKit y Safari:** la red bloquea su descarga (`cdn.playwright.dev`). Falta añadirlo a `playwright.config.ts` con sus capturas.
- TalkBack, VoiceOver y NVDA de verdad: solo están probados los nombres, papeles y estados que reciben.
- Móviles reales. La letra al 200 % se prueba cambiando el tamaño base, no con el ajuste del sistema.
- Cambiar de grupo contra el backend real: nadie de la semilla tiene cargo en dos.
- Admitir a una persona adulta contra el backend real: solo con el servidor de mentira.
- Una adulta con su propia ficha contra el backend real, y una revisión que se cierra sola al pasar el último día.
- `web.yml` no se ha ejecutado todavía en GitHub.
