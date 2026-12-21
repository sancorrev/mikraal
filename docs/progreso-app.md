# Progreso de la app de familias (PWA)

Lo lleva quien ejecuta [docs/prompts/app-entrada.md](prompts/app-entrada.md). Si la sesión se corta, se sigue desde aquí.

| # | Punto | Estado |
|---|---|---|
| 1 | Base: proyecto, tokens, fuentes y componentes, con `/galeria` | Hecho |
| 2 | Bienvenida con su animación, e instalable | Hecho, con visto bueno |
| 3 | Cuenta: 02 a 05 | Hecho |
| 4 | Grupo: 06 y 07 | Hecho |
| 5 | Solicitud: 08 a 14 | Sin empezar |

## Cómo se arranca

Desde `web/` (Node 22 y pnpm 10):

```
pnpm install
pnpm dev            # http://localhost:3000, con /galeria
pnpm build && pnpm start   # versión de producción en el puerto 3000, también visible desde la red local
pnpm test           # pruebas de la función del mosaico (Vitest)
pnpm e2e            # Playwright en Chromium y WebKit, contra la versión de producción
```

`pnpm dev` y `pnpm build` desde `web/` fijan `MIKRAAL_DEPLOYMENT=local`, que enciende los **datos de mentira**. Sin esa
variable la compilación se considera de producción: usa la API real y, si se le pide la de mentira, no compila
(`lib/data-source.ts`). En `/simulador` se elige cómo responden (normal, lento, con error o sin conexión) y se ve el
código del correo (482913). Cuenta de ejemplo: `carla.molina@example.com`, con cualquier contraseña.

`pnpm generate` (lo lanzan los demás) crea desde `docs/diseno` los tokens, los datos y los `@keyframes` del mosaico, y copia
logotipo, pluma e iconos. Lo generado no se sube: se cambia el JSON o el SVG y se regenera.

## Dónde está cada cosa

- `web/common`: generador, tokens, catálogo `es-ES` con la caída valenciano → catalán → castellano, y la función pura
  `tileState(tesela, segundo)`, que solo usan las pruebas.
- `web/family`: la app. `components/Mosaic.tsx` pinta el mosaico en el servidor con el marcado de `bienvenida.html`;
  `components/MosaicButton.tsx` solo para, reanuda y recuerda dónde iba.
- `web/family/e2e`: pruebas y capturas de referencia (`__screenshots__/chromium` y `/webkit`).

## Decisiones tomadas por mi cuenta (revisables)

### Cuenta (02 a 05)

- **Datos de mentira en un servidor de mentira** (`app/fake/**`, solo en compilaciones locales): la sesión va en una
  cookie `HttpOnly` como irá la real, así que recargar o cerrar la app a mitad retoma el paso, y nada personal queda en
  el navegador. Las contraseñas **no salen del navegador**: el adaptador de mentira no las envía, por eso deja entrar con
  cualquier contraseña a un correo que conoce. Hay una prueba que lo comprueba.
- Con la API real, `Acceso` responde «todavía no se puede» hasta decidir D8.
- **Al abrir la app** en la bienvenida, si se estaba a mitad de registro o con la sesión abierta, va a ese paso (paquete
  02). Se ve un instante la bienvenida.
- **Volver en 05** lleva a la bienvenida, no a 04: con el correo ya verificado, el código no tiene sentido. Si se vuelve
  con el botón del navegador, 04 manda de nuevo a 05.
- **El móvil es opcional** en 05, como en el contrato (`dataComplete` solo pide nombre y apellidos); si se escribe, se
  comprueba que tenga al menos 9 cifras.
- **Idioma**: se guarda en una cookie sin datos personales y se aplica al momento. Como solo existe el catálogo
  castellano, los textos siguen en castellano y `<html lang>` dice `es-ES` (lo que de verdad hay escrito), para que el
  lector de pantalla no lea castellano con voz catalana. `data-locale` guarda la elección.
- **Textos de estados no dibujados** (errores, cargando, sin conexión) escritos en castellano en el catálogo y marcados
  como tales. Cargando: el botón dice «Un momento…»; nada gira.
- **El anillo de foco** no rodea las casillas del código: la casilla lila con el cursor ya marca dónde se escribe.
- «Pegar el código» lee el portapapeles; si el navegador no deja, explica cómo pegar y pone el foco en las casillas.
- Los enlaces de condiciones y privacidad llevan a pantallas provisionales con las direcciones del contrato
  (`/v1/terms/current`).

### Grupo (06 y 07)

- **Cliente real y de mentira**: `searchGroups` y `viewGroupPublicProfile` ya están en el contrato, así que `lib/groups`
  tiene el cliente de la API y, en local, el mismo con el prefijo `/fake`. Una prueba compara las respuestas de mentira
  con los esquemas de `contracts/generated/family.yaml`.
- **Contradicción para decidir:** el contrato exige la cabecera `Mikraal-App` con `android/x.y.z` o `ios/x.y.z` en toda
  `/v1/family/**` (S21). La PWA no es ninguna de las dos: envía `web/0.1.0`, que el backend actual rechazaría con 400.
  Hace falta admitir `web/` en el contrato y en el backend (fuera de este trabajo: no toco `backend/`).
- **Nombre corto en 06**: el dato es el nombre completo («Grupo Scout Brezo 214», como sale en 07); la tarjeta quita el
  principio genérico (Grupo Scout, Agrupament Escolta…) y el cuadrado lleva el número del final, o dos iniciales si no hay.
  Cuadrado morado con plazo abierto y gris con plazo cerrado, como en la imagen.
- **Márgenes a 24** (la guía) donde la fuente dice 20. En 07 las tarjetas de sección llevan 14 de relleno lateral en vez
  de 16, para que «12–14 años» quepa en una línea a 390. A 360 sí salta de línea.
- El botón de volver de 06 lleva curvas de 8, como todos; la fuente le pone 12.
- **Estados no dibujados**: antes de escribir, buscando, sin resultados (texto del paquete 04), sin conexión y error en
  06; plazo cerrado (botón desactivado «Plazo cerrado» y la explicación), grupo no disponible y error con «Intentarlo otra
  vez» en 07.
- Lo buscado no va en la dirección de la página. La dirección de la ficha lleva el id del grupo, que es público.
- «Escanear QR» y «Ya estoy dentro» llevan a pantallas provisionales (sin diseñar). «Pedir plaza» lleva a la solicitud.

### Bienvenida

- **Nombres en inglés**: `web/family` y `web/common`, no `web/familia` ni `web/comun` como dice el kit. Es lo que pide
  `CLAUDE.md` («todo el código en inglés») y lo que ya hace el backend. Las direcciones que ve la persona van en
  castellano (`/crear-cuenta`, `/entrar`, `/galeria`).
- **Tamaño óptico de Bricolage fijado a 14**, el de la fuente por defecto: es con el que se dibujaron las pantallas
  aprobadas (el titular de 01 mide 321 px; con 14 sale 321,5). Con `auto`, cada motor elige uno y en WebKit el titular
  salía un 11 % más estrecho que en la imagen.
- **Barra de estado del iPhone instalada**: `default` (blanca, con la hora en negro). Con `black-translucent` el mosaico
  subiría por debajo, pero la hora iría en blanco sobre el blanco del logotipo. Se puede cambiar si se prefiere.
- **Fotogramas 0 y 0,2 s**: en `fotogramas.png` la hoja de arriba a la derecha (3, 0) ya está casi en reposo. Tanto
  `bienvenida.html` como la tabla «Comprobación» la ponen en −90° y −40°, y eso es lo que hace la app.
- **«Casi una pieza cada vez»**: con los retardos de `teselas.json` se mueven una o dos piezas el 75 % del tiempo y hasta
  cinco hacia el segundo 11 (se ve en el fotograma de 10,4 s). Las pruebas fijan eso, no un número inventado.
- Pantallas provisionales: recuperar contraseña, condiciones, privacidad, inicio y buscar grupo (hasta el punto 4).

## Comprobado

- Función pura: la tabla «Comprobación» completa (14 pruebas).
- En Chromium y WebKit: el giro y la escala que pinta el navegador coinciden con `teselas.json` en 87 instantes de
  0 a 30 s; las formas giran sobre (50, 50); el mosaico sale en el HTML del servidor sin JavaScript; parar y reanudar sin
  saltos; con la pestaña oculta todo se detiene y sigue; al salir y volver sigue donde estaba; reducir movimiento deja el
  reposo del segundo 1,4 sin botón; React no toca el DOM mientras se mueve; teclado; axe sin fallos; zoom sin bloquear;
  ningún recurso de terceros; manifiesto con los cuatro iconos.
- Capturas de los doce instantes, 360, 430, pantalla baja, escritorio, letra al 200 % y reducir movimiento.
- *Service worker* (solo Chromium: el WebKit de Playwright en Linux no los tiene): guarda solo el armazón y la app abre
  sin conexión.

### Cuenta (02 a 05), en Chromium y WebKit

- Recorrido 01 → 03 → 04 → 05 → 06 sin que la contraseña viaje en ninguna petición ni el correo en ninguna dirección.
- 03: las casillas empiezan vacías y sin ellas el botón no hace nada; contraseña corta y correo mal escrito, con su
  error en el campo; un correo que ya tiene cuenta recibe la misma respuesta.
- 04: código erróneo, solo cifras y seis como mucho, teclado numérico y `one-time-code`, «Otro código» tras 45 s (y el
  servidor lo impide antes), «Cambiar correo» vuelve a 03 con el correo escrito, recargar y reabrir la app vuelven al
  paso, pegar desde el portapapeles (solo Chromium: el WebKit de Playwright no da permiso).
- 05: nombre y apellidos obligatorios, móvil con 9 cifras o más, idioma al momento y con flechas.
- 02: un solo mensaje para cualquier par incorrecto; tras cinco intentos pide esperar.
- Lento (el botón lo dice y pulsar dos veces envía una), error del servidor, sin conexión del adaptador y del navegador.
- Pantalla baja: la acción queda abajo y no tapa el final; con el teclado del iPhone (simulado con `--teclado`) sube.
- Botón de volver del navegador, solo teclado de la bienvenida a 05, axe sin fallos, nada personal en
  `localStorage`, `sessionStorage`, `IndexedDB` ni cookies legibles.
- Capturas: 390, 360, 430, letra al 200 % (arriba y al final), escritorio, error, cargando, vacío y sin conexión.

### Grupo (06 y 07), en Chromium y WebKit

- Busca desde tres letras, sin tildes ni mayúsculas, por nombre o municipio; un grupo solo por enlace no sale ni se abre.
- Resultado → ficha → volver; plazo abierto con secciones y edades; plazo cerrado sin «Pedir plaza» y explicado.
- Sin conexión (al buscar y al abrir), lento, error y reintento; sin correo verificado el servidor rechaza y la app lleva
  al paso pendiente.
- axe, solo teclado, y capturas a 390, 360, 430, letra al 200 %, escritorio y los estados.

## Pendiente o sin comprobar

- Todo lo probado en WebKit es en Linux, no en un iPhone. El teclado real del iPhone tapando el campo o la acción no se
  puede simular: está probado el cálculo, no el teclado.
- «Pegar el código» y el autocompletado del código desde el correo en un iPhone real.
- Sin conexión la bienvenida abre, pero aún no dice que no hay conexión: el aviso llega con las pantallas que lo necesitan.
- Aviso de versión nueva del *service worker* (paquete 01): sin hacer.
- Ofrecer la instalación (tras enviar una solicitud): llega con la pantalla 14.
- La pantalla de arranque del iPhone (`apple-touch-startup-image`) no está: iOS muestra el fondo blanco.
