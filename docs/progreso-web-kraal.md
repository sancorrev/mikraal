# Progreso de la web del kraal

La base del [paquete 01](paquetes/01-app-base-y-diseno.md): marco, componentes y galería. Sin pantallas con funcionalidad
ni acceso, que van en otras sesiones.

## Cómo se arranca

Desde `web/` (Node 22 y pnpm 10):

```
pnpm install
pnpm dev:kraal      # http://localhost:3001
pnpm build:kraal && pnpm start:kraal
pnpm test           # unitarias de common y kraal, con la regla que separa las dos aplicaciones
pnpm typecheck
pnpm e2e:kraal      # Playwright en Chromium, contra la versión compilada
pnpm --filter @mikraal/kraal check:production   # compila como en producción y comprueba que no lleva datos inventados
```

`pnpm dev`, `build`, `start` y `e2e` siguen siendo los de la app de familias. Las dos se pueden tener abiertas a la vez.

- `/galeria`: todos los componentes. `/galeria/marco/censo` y las demás del menú: el marco con pantallas de ejemplo.
- `/simulador`: quién trabaja (cinco cargos) y cómo responde el servidor (normal, lento, con error, sin conexión, sesión
  terminada, sin segundo paso, sin grupo).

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
| Marco, revisión, estados y piezas de shadcn/ui | `web/kraal/components/{frame,review,states,ui}` |

## Cómo se añade una pantalla

1. Una página en `app/(kraal)/…` que dibuje `<KraalPage title trail action>`. `action` es una sola: no caben dos.
2. Su dirección en `lib/navigation/routes.ts`. Aparece en el menú de quien el servidor diga.
3. Los datos, con `useResource` y `<ResourceView>`, que ya traen cargando, vacío, error, sin conexión y sesión terminada.
4. Tabla con `DataTable`; bandeja con `ReviewTray`, `nextAfter`, `ChangeComparison`, `ReviewActions` y `ReasonDialog`.

## Dónde encaja el acceso

- `components/access/AccessAction.tsx`: hoy no dibuja nada. Ahí va el botón de entrar o de pasar el segundo paso. Cualquier
  pantalla con `unauthenticated`, `session-closed` o `second-factor-required` acaba en él, y borra de la vista lo cargado.
- `lib/api/index.ts`: por donde salen todas las llamadas, al mismo dominio y con la cookie. Si hace falta una cabecera contra
  peticiones de otras webs, va ahí.
- Falta quién lleva `/v1/**` del dominio de la web al backend. Es parte del acceso. Tiene que mandar `X-Forwarded-Host`, como
  hace la app: en local las dos webs comparten las cookies de `localhost` y el backend elige con eso.
- El backend ya la admite: cliente propio en Keycloak, origen `http://localhost:3001`, vuelta a `/entrando` (S191). La sesión
  dura 2 horas sin uso y 10 desde que se entra, y entrar pide siempre contraseña y segundo paso (S192). Cada petición con la
  cookie cuenta como uso: si se añade un refresco automático, no debe contar.
- Cerrar sesión y cambiar de grupo irán en la persona y el grupo del menú, que hoy no son botones.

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
- **Sin usar todavía:** la zona horaria del grupo. Las fechas siguen en la del dispositivo.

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

## Sin comprobar

- **WebKit y Safari:** la red bloquea su descarga (`cdn.playwright.dev`). Falta añadirlo a `playwright.config.ts` con sus capturas.
- TalkBack, VoiceOver y NVDA de verdad: solo están probados los nombres, papeles y estados que reciben.
- Móviles reales. La letra al 200 % se prueba cambiando el tamaño base, no con el ajuste del sistema.
- El backend real desde el navegador: todo va contra el servidor de mentira, cuyas respuestas llevan los tipos del contrato.
- `web.yml` no se ha ejecutado todavía en GitHub.
