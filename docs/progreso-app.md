# Progreso de la app de familias (PWA)

Lo lleva quien ejecuta [docs/prompts/app-entrada.md](prompts/app-entrada.md). Si la sesión se corta, se sigue desde aquí.

| # | Punto | Estado |
|---|---|---|
| 1 | Base: proyecto, tokens, fuentes y componentes, con `/galeria` | Hecho |
| 2 | Bienvenida con su animación, e instalable | Hecho, con visto bueno |
| 3 | Cuenta: 02 a 05 | Hecho |
| 4 | Grupo: 06 y 07 | Hecho |
| 5 | Solicitud: 08 a 14 | Hecho, con visto bueno |
| 6 | Dentro, parte 1: 15 a 19 y 24 a 26 | Hecho y aprobado el 29 dic 2026 |
| 7 | Dentro, parte 2: 20 a 23 y la ficha propia | Hecho y aprobado el 29 dic 2026 |
| 8 | Dentro, parte 3: 27 a 31 (salud, cambios de datos y revisar los datos) | Hecho y aprobado el 29 dic 2026 (S314) |
| 9 | Renovación (32), avisos, tablón y notificaciones (33 y 34) | Hecho, con visto bueno. Falta probar una notificación de verdad |
| 10 | Calendario y actividades (35 a 38) | Hecho el 30 dic 2026, con el diseño ya aprobado. La web del kraal, también |
| 11 | Pagos (39 a 42) | Hecho el 30 dic 2026, con el diseño ya aprobado |
| 12 | Tus datos y privacidad (43 a 48) | Hecho el 31 dic 2026, con el diseño ya aprobado |
| 13 | Pagar entero o a plazos (39 y 40) y pedidos (49 a 51) | Hecho el 31 dic 2026, con el diseño ya aprobado |

## Cómo se arranca

Desde `web/` (Node 22 y pnpm 10):

```
pnpm install
pnpm dev            # http://localhost:3000, con /galeria
pnpm build && pnpm start   # versión de producción en el puerto 3000, también visible desde la red local
pnpm test           # pruebas de funciones sueltas: mosaico, documentos y firma (Vitest)
pnpm e2e            # Playwright en Chromium y WebKit, contra la versión de producción, con datos de mentira
pnpm e2e:real       # Playwright en Chromium contra el backend de verdad (antes, make up && make seed)
```

`pnpm dev` y `pnpm build` desde `web/` fijan `MIKRAAL_DEPLOYMENT=local`, que enciende los **datos de mentira**. Sin esa
variable la compilación se considera de producción: usa la API real y, si se le pide la de mentira, no compila
(`lib/data-source.ts`). En `/simulador` se elige cómo responden (normal, lento, con error o sin conexión). En vez
del proveedor sale `/simulador/proveedor`, que solo pide un correo. Cuenta de ejemplo: `carla.molina@example.com`.

`pnpm generate` (lo lanzan los demás) crea desde `docs/diseno` los tokens, los datos y los `@keyframes` del mosaico, y copia
logotipo e iconos. Lo generado no se sube: se cambia el JSON o el SVG y se regenera.

## Dónde está cada cosa

- `web/common`: generador, tokens, catálogo `es-ES` con la caída valenciano → catalán → castellano, y la función pura
  `tileState(tesela, segundo)`, que solo usan las pruebas.
- `web/family`: la app. `components/Mosaic.tsx` pinta el mosaico en el servidor con el marcado de `bienvenida.html`;
  `components/MosaicButton.tsx` solo para, reanuda y recuerda dónde iba.
- `web/family/e2e`: pruebas y capturas de referencia (`__screenshots__/chromium` y `/webkit`). **Las de `/webkit` llevan todavía
  el logotipo y el mosaico anteriores** (S391 y S392): hay que renovarlas donde haya WebKit.

## Decisiones tomadas por mi cuenta (revisables)

### Cuenta (02 a 05)

- **Datos de mentira en un servidor de mentira** (`app/fake/**`, solo en compilaciones locales): la sesión va en una
  cookie `HttpOnly` como irá la real, así que recargar o cerrar la app a mitad retoma el paso, y nada personal queda en
  el navegador. Las contraseñas **no salen del navegador**: el adaptador de mentira no las envía, por eso deja entrar con
  cualquier contraseña a un correo que conoce. Hay una prueba que lo comprueba.
- Con la API real se entra en las páginas del proveedor (D8; ver «Acceso real»).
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
- **Cabecera `Mikraal-App`**: lleva solo la versión de la app (`0.1.0`, la de `web/family/package.json`), sin sistema
  operativo ni tecnología (S21, cambiado el 21 de diciembre en el contrato, el backend y Bruno). El servidor de mentira
  la exige en `/v1/family` como el real, así que las pruebas de la app la vigilan.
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

### Solicitud (08 a 14)

- **Datos**: `saveEnrollmentDraft`, `submitEnrollment`, `viewEnrollment` y `listMyEnrollments` ya están en el contrato, así
  que `lib/enrollment` tiene el cliente de la API y, en local, el mismo contra el servidor de mentira, que guarda,
  valida, limita a cinco abiertas, calcula sección y lista de espera, y sabe fallar, tardar y quedarse sin conexión.
- **Borrador en el dispositivo** (`IndexedDB` «mikraal», almacén «drafts»): uno por dispositivo; empezar la solicitud de
  otro grupo lo sustituye. Se borra al enviar y al cerrar sesión. En la solicitud no hay datos de salud. Se guarda en el
  servidor en cada «Seguir»; sin conexión se sigue igual (el borrador está en el móvil) y otros errores se dicen.
- **El id lo crea la app** (UUIDv7), así que pulsar «Enviar» dos veces, o volver a enviar tras perder la respuesta, deja
  una sola solicitud.
- **Nada en la dirección**: los pasos son `/solicitud/para-quien`, `/nombre`, `/fecha`, `/tutores`, `/persona?n=…`,
  `/revisar` y `/enviada`. Sin borrador, un paso lleva a Inicio. 14 toma los datos de la memoria o, al recargar, de la
  lista de solicitudes del servidor.
- **Entre pasos se desliza** a los lados (View Transitions, 280 ms), hacia atrás al volver; con «reducir movimiento», sin
  movimiento. Un navegador sin View Transitions cambia de paso sin más.
- **12 pide nombre y apellidos por separado**, no «Nombre y apellidos» como la imagen: el contrato (`EnrollmentGuardian`)
  los exige separados. El correo también es obligatorio, porque a esa persona se le invitará.
- **Lo que soy de la niña o el niño**: la imagen de 11 dice «Madre · Eres tú», pero ninguna pantalla lo pregunta. Mi
  tarjeta en 11 lleva lápiz, como las demás, y abre 12 solo con «¿Qué eres de Nora?». «Seguir» no avanza hasta decirlo y
  lo explica.
- **Hermanos en el grupo**: el interruptor abre un campo «Quién y en qué sección», obligatorio si está encendido, porque
  el contrato lo guarda como texto (`siblingsInGroup`).
- **«Quién cuida de Nora»** en 13 en vez de «Quién la cuida», para no suponer el género.
- **Lista de espera**: si ninguna sección encaja con el año de nacimiento, 10 dice «La solicitud irá a la lista de espera»
  y 14 «En lista de espera». Textos míos, marcados en el catálogo.
- **La rueda** empieza el 1 de enero de diez años antes del inicio de la ronda y va de 21 años a este año. Los valores
  lejanos en `tinta-suave`, como pide la guía. Para el lector de pantalla y el teclado, cada columna es un deslizador
  nativo encima de la columna (gestos de ajuste y flechas).
- **Letra grande**: la rueda y los titulares crecen a la mitad de ritmo que el resto del texto (44 px al 100 %, 66 al
  200 %), como los titulares grandes y las ruedas de Android e iOS; con el zoom del navegador crecen como todo. En 14,
  el nombre baja bajo el mosaico.
- **Meses largos**: en la columna del mes de la imagen no cabe «septiembre» (163 px en 132), ni siquiera al 100 %. Como
  en las ruedas de iOS, el mes que no cabe encoge lo justo; si tuviera que quedar más pequeño que sus vecinos, se
  abrevia («sept»). El lector de pantalla siempre dice el nombre entero.
- **Lápices de 13**: el de la niña o el niño va a 09 → 10 → 13; el de quién la cuida, a 11 → 13.
- **Ofrecer la instalación** va en 14 («Ten mikraal a mano»): botón en Chromium y Android, instrucciones en el iPhone,
  nada si ya está instalada. Textos míos.
- **Si un paso no puede cargar** (no se confirma la sesión), lo dice y la acción pasa a ser «Intentarlo otra vez».
- **«Para mí»** lleva a una pantalla provisional: no está diseñada.
- El Inicio ofrece «Seguir con la solicitud» si hay un borrador, y el simulador tiene «Cerrar sesión».
- **No pido** el correo ni el código de vínculo de la persona inscrita (`memberEmail`, `linkCode`): no están dibujados.
- Márgenes a 24 donde la fuente dice 20, como en el resto.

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
- Pantallas provisionales: condiciones, privacidad, inicio y buscar grupo (hasta el punto 4).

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

### Solicitud (08 a 14), en Chromium y WebKit

- Recorrido entero desde «Pedir plaza» hasta 14, con cada petición validada contra `EnrollmentDraft` y cada respuesta
  contra `Enrollment` y `MyEnrollments`; al enviar, el borrador desaparece del dispositivo y nada personal queda en
  `localStorage`, `sessionStorage`, cookies legibles ni direcciones.
- Volver con el navegador y con el botón de la app; recargar a mitad (10 y 11); retomar desde Inicio y desde «Pedir
  plaza»; sin borrador, a Inicio; cerrar sesión borra el borrador; grupo con plazo cerrado.
- «Enviar» dos veces: una solicitud y un solo envío. Respuesta perdida por el camino y reintento: una sola solicitud.
- Lo que falta en 09, 11 y 12; editar y quitar personas, y como mucho cuatro; los lápices de 13 de ida y vuelta.
- La rueda: arrastrar con el ratón, tocar un valor, flechas, el día que se ajusta al mes, desplazarla como un dedo y
  el color de los valores lejanos. Lista de espera en 10, 13 y 14.
- Lento, error, sin conexión del adaptador (sigue con el borrador) y del navegador (lo dice); un paso que no carga y su
  «Intentarlo otra vez».
- Solo teclado de 08 a 14, axe en cada pantalla, el deslizamiento entre pasos y sin él con «reducir movimiento».
- Capturas: 390, 360, 430, letra al 200 % (arriba y al final, sin texto cortado), escritorio, y los estados: no carga,
  guardando, faltan datos, lista de espera, error al guardar y al enviar, solo yo, sin conexión, «Qué eres de…» y
  cargando 14.

## Acceso real

**Parte 1, hecha el 28 de diciembre de 2026.** Con datos reales, «Crear cuenta» y «Ya tengo cuenta» llevan al proveedor y se
vuelve con la sesión abierta. La sesión y los tokens son del backend (S189): la app solo tiene una cookie que no puede leer.

- `proxy.ts` reenvía `/v1/**` al backend (`MIKRAAL_API_URL`, que se lee al arrancar y no al compilar). Sin esa variable, 503.
- `lib/access` tiene dos piezas, iguales con datos reales y de mentira: `Access` (paso, «Tus datos» y cerrar sesión) y
  `Provider` (ir al proveedor).
- `/entrando` es la vuelta del proveedor: el servidor dice el paso y adónde iba. `/entrar` dice por qué se
  está ahí (sesión cerrada, no se pudo abrir) y tiene los dos botones. No sale sola hacia el proveedor, para que el botón
  de volver del navegador no la atrape.
- **05 crea la cuenta** cuando se viene del proveedor, con las dos casillas de la 03 (S193).
- **Sesión caducada o cerrada desde otro dispositivo:** cualquier llamada que lo diga lleva a `/entrar` con el mensaje, y al
  entrar se vuelve a la misma pantalla con el borrador. El borrador es de una cuenta: otra persona no lo ve (S196).
- Cerrar sesión, aquí o en todos los dispositivos, está en Familia.

**Sin diseño, hecho con los componentes que hay:** `/entrar`, `/entrando`, las casillas en 05, y los botones
de cerrar sesión (sustituidos por la pantalla 21).

**Contra el contrato:** las pantallas 06 a 14 funcionan con el backend real sin cambiar `/v1/family`.

Para arrancarla contra el backend real, paso a paso: [infra/local/keycloak/README.md](../infra/local/keycloak/README.md).

```
make up && make seed          # desde la raíz
cd web && pnpm e2e:real       # 10 pruebas en Chromium, unos 40 segundos; necesita el puerto 3000 libre
```

`pnpm e2e` sigue sin necesitar Docker. Cada ejecución de `e2e:real` deja unas cuantas cuentas inventadas en el entorno local.

**Resultados (28 dic 2026, Chromium):** 273 pruebas con datos de mentira y 10 contra el backend real, estas dos veces
seguidas, todas en verde. Las reales prueban: cuenta nueva con el correo de Mailpit hasta enviar la solicitud y salir;
llegar por el enlace de un grupo o una invitación; entrar y salir; sesión caducada y cerrada desde otro dispositivo; y que
no queda nada personal en el almacenamiento, la caché ni las cookies legibles. `pnpm dev` contra el backend real, probado.

### Parte 2: el diseño de las páginas del proveedor (28 dic 2026)

Crear cuenta, entrar, recuperar la contraseña y el segundo paso tienen ya el aspecto de mikraal, y los correos también. Están en
Keycloak, no en la app: [infra/local/keycloak/README.md](../infra/local/keycloak/README.md). Lo decidido, de S240 a S251.

- **Los estilos son los de la app:** cada compilación los genera desde los tokens y el CSS de `web/family`.
- **El correo se verifica con un enlace**, que vale 60 minutos. En otro navegador, la página explica qué pasa y deja seguir ahí. Un
  enlace ya usado o caducado dice cómo continuar.
- **Nadie sabe si un correo tiene cuenta** (S31): la misma página, y a su dueño le llega un aviso. Medido en local, 60 y 50
  veces cada caso, en milisegundos (mediana): crear cuenta, 164 y 164; recuperar, 12 y 12; contraseña mala, 40 y 38.
- **Cinco correos por hora** y dirección para cada tipo, con 45 segundos entre uno y otro.
- Sin JavaScript se puede hacer todo; no se ve la contraseña, ni la cuenta atrás.
- Política de seguridad de contenido sin `unsafe-inline` y sin nada de otros dominios.
- Al llegar desde el kraal, ningún texto habla de hijos ni de familias.

**En qué se aparta de las imágenes** (S247): 03 pide solo el correo, y 04 no tiene casillas ni botón morado.

**Sin dibujo, hechas con los componentes de la guía:** recuperar y su confirmación, elegir contraseña, código del segundo paso, añadir
un segundo paso, enlace abierto en otro navegador, cuenta lista, correo ya confirmado, página caducada, «No podemos seguir», cerrar
sesión, volver a escribir la contraseña y los tres correos.

**Capturas:** `web/family/e2e-real/__screenshots__`, a 390, 360, escritorio y con la letra al 200 %.

**Resultados (29 dic 2026, Chromium, con la parte 2 de «Dentro de la app» ya junta):** `pnpm e2e`, 508 pruebas, y `pnpm e2e:real`, 42,
todas en verde. 19 de las reales recorren estas páginas en el Keycloak de verdad. Otras 18 las recorren desde el backend (`ProviderPagesTest`).

**Sin comprobar:** Safari, lectores de pantalla, móviles reales y cómo se ven los correos en Gmail, Outlook o el correo del iPhone.

**Las pantallas 02 a 04 ya no están en la app.** Con datos inventados, `/simulador/proveedor` hace de proveedor: pide un correo, no
lleva el diseño a propósito y no existe en la compilación de producción: su archivo es `page.dev.tsx`, como en el kraal, y `e2e:real` comprueba que nada suyo llega al navegador. `/crear-cuenta`,
`/crear-cuenta/codigo` y `/recuperar` llevan a `/entrar`. Las imágenes de diseño se conservan: mandan en las páginas de Keycloak.
Al volver de esas páginas con el botón del navegador, el mosaico de la bienvenida sigue donde estaba, y parado si se había parado.

La barra «Paso 3 de 3» de 05 cuadra otra vez: 1, el correo; 2, el enlace; 3, tus datos.

## Dentro de la app, parte 1 (28 dic 2026)

Pantallas 15 A, 16, 17, 18, 19, 24, 25 y 26, con el diseño de [diseno/app/propuestas](diseno/app/propuestas/README.md) y datos
del backend. Lo decidido por el camino está en [decisiones-abiertas.md](decisiones-abiertas.md), de S220 a S232.

**Dónde está cada cosa**

- `app/(inside)`: las pantallas. Su `layout` comprueba la sesión y el grupo activo; con varios grupos, pregunta cuál.
- `components/inside`: barra inferior, zona de color, filas, segmentos y los estados de carga y error.
- `lib/{home,children,documents,signatures,contexts,invitations}`: un cliente por módulo, con los tipos del contrato.
- `lib/fake/family` y `app/fake/v1/family`: el servidor de mentira. En `/simulador` se elige entre trece familias inventadas.

**Cómo se comporta**

- Qué falta, quién puede y en qué estado está lo dice el servidor. Quien no puede ve quién lo gestiona, sin el motivo.
- Un archivo solo se pide al pulsar, en otra pestaña, sin miniaturas y sin reintentos: abrirlo queda registrado.
- Las fotos solo están en memoria. Se sueltan al enviar, al cambiar de pantalla y al cerrar.
- Se firma la huella del texto que se ha mostrado. Si el texto ha cambiado, se vuelve a leer y no se firma nada.
- Sin conexión se abre la app y se dice, pero no se puede enviar ni firmar.

**En qué se aparta del diseño**

- Los titulares salen un 4 % más anchos que en las propuestas, porque la app fija el tamaño óptico de la letra, como en 01 a 14.
  «El nuevo, en revisión» ocupa por eso dos líneas a 390.
- Con la letra al 200 %, los titulares tienen un tope según el ancho de la pantalla, para que no se parta una palabra.
- 17 y 24 dicen «Vale para esta ronda», sin el nombre de la ronda: el contrato no lo da ahí (S226).
- Los estados que no estaban dibujados (S230) y el doble toque en «Enviar documento» (S228).

**Falta en el contrato**

- La zona horaria del grupo (S221) y el nombre de la ronda en la lista de documentos (S226).

**Lo que no estaba hecho aquí** (renovación, avisos, tablón y notificaciones) llegó en la parte 4. `/pronto/…` ya no existe.

**Resultados (28 dic 2026, Chromium):** 418 pruebas con datos de mentira y 15 contra el backend real, con subida al almacén
incluida, todas en verde. Las capturas de 01 a 14 no han cambiado.

**Sin comprobar:** Safari, lectores de pantalla y móviles reales (cámara, HEIC de un iPhone y archivos muy grandes).

## Dentro de la app, parte 2 (29 dic 2026)

Pantallas 20 a 23 y las variantes de titular de 16 y 20, con datos del backend. Lo decidido está en
[decisiones-abiertas.md](decisiones-abiertas.md), de S280 a S291.

**Dónde está cada cosa**

- `app/(inside)/familia`: Familia, `mis-datos`, `seguridad`, `cerrar-sesion`, `grupo` y `yo` (la ficha propia).
- `app/invitaciones`: el enlace del correo, «No son mis hijos» y «Tengo una invitación». Fuera de `(inside)`: hace falta sesión, no grupo.
- `lib/{account,me,invitations}` y `lib/whose.ts`, que dice de quién son unos documentos: de un hijo o propios.
- En `/simulador` hay cinco familias nuevas: titular, titular con hijos, dos con invitación y una con los documentos sin cargar.

**Cómo se comporta**

- Mirar una invitación pendiente no la responde. Quien llega sin sesión entra y vuelve a ella.
- Al cambiar de grupo no queda a la vista nada del anterior.
- Al cerrar sesión se recarga la página: no queda nada en memoria ni al volver atrás.

**En qué se aparta del diseño**

- 21 no tiene el apartado de contraseña (S286).
- Los titulares salen un 4 % más anchos, como en la parte 1: «¿No son tus hijos?» ocupa por eso dos líneas a 390.

**Falta en el contrato o en el backend**

- Consultar el estado de una invitación por su enlace (S282) y borrar el móvil (S288).
- Cambiar la contraseña desde la app (S251).
- ~~El correo de invitación no abre la app~~: resuelto el 29 dic 2026 (S185).

**Sin comprobar:** Safari, lectores de pantalla y móviles reales.

**Resultados (29 dic 2026, Chromium):** 531 pruebas con datos de mentira y 42 contra el backend real, 8 de ellas nuevas, todas en verde.
En la web del kraal falla una prueba suelta, «gives up when the answer takes too long»; ya fallaba antes de estos cambios.

## Dentro de la app, parte 3 (29 dic 2026)

Pantallas 27 a 31, con datos del backend. Lo decidido está en [decisiones-abiertas.md](decisiones-abiertas.md), de S300 a S314.

**Dónde está cada cosa**

- `app/(inside)/familia/[memberId]/salud`: la ficha, rellenarla o cambiarla, el cambio enviado y quién la ha abierto.
- `app/(inside)/familia/[memberId]/datos`: pedir un cambio y ver la respuesta.
- `app/(inside)/revisar/[periodId]`: la revisión, de quién o qué documento cambia, la salud de cada uno y el resumen.
- `lib/{health,data-changes,update-periods}`: un cliente y la lógica de cada módulo. El kraal responde en las pruebas con `web/e2e-support/group.ts`.
- `components/inside`: lo que comparten (enviado, salir sin enviar, sin permiso, antes y ahora, par de respuestas).
- En `/simulador`, «Familia» tiene quince situaciones nuevas: seis de salud, cuatro de datos y cinco de revisión.

**Datos de salud**

- Se piden al abrir la pantalla y se quitan al salir, al cambiar de grupo y al cerrar sesión. Lo escrito vive solo en memoria, y la pantalla avisa antes de perderlo.
- No salen en el inicio, que dice «Un cambio de Nora», ni en las direcciones, que solo llevan identificadores.
- Una prueba recorre el flujo con valores reconocibles y los busca en el almacenamiento, las cachés, la dirección, el título, el historial y la consola. Otra lo repite contra el backend real.

**En qué se aparta del diseño**

- La barra inferior sigue con dos destinos, hasta que haya avisos.
- «¿Sigue todo igual?» ocupa dos líneas a 390: los titulares salen un 4 % más anchos, como en las partes 1 y 2.
- En 30 y 31 el botón principal queda fijo abajo, como en el resto de la app. En la salud va al final de la ficha, como se aprobó.

**Falta en el contrato o en el backend**

- Salud: quién envió el cambio, quién puede cambiarla, el teléfono de los tutores y de qué sección es quien abrió la ficha.
- Una versión en salud y en cambios de datos, para que el servidor rechace lo que pisaría a otra persona (S301).
- Cambiar quién cuida de alguien, y un contacto de la coordinación.
- Los documentos de cada hijo dentro del periodo: hoy se piden aparte.
- La zona horaria del grupo (S221).

**Sin comprobar:** Safari, lectores de pantalla y móviles reales. Tampoco se ha cronometrado a nadie respondiendo a una revisión.

**Resultados (29 dic 2026, Chromium):** 735 pruebas con datos de mentira y 48 contra el backend real, 6 de ellas
nuevas, todas en verde. Además, 243 pruebas de funciones sueltas entre las dos webs.

## Enlaces y «Sin rellenar» (29 dic 2026)

- El correo de invitación y el enlace del grupo abren la app (S185, S315). El del grupo es una pantalla nueva, `/enlaces/{código}`,
  con la misma ficha del grupo (07).
- En la revisión de los datos, una ficha de salud que se deja vacía dice «Sin rellenar», con una marca gris en lugar del visto, tanto
  antes de enviar como después (S311). Pantallas nuevas: `31-sin-rellenar` y `31-resumen-sin-rellenar`.
- Los estados sin dibujar de la parte 3 quedan aprobados (S314).
- También los de las partes 1 y 2 (S230, S291), con tres arreglos: el aviso de sin conexión arriba, los márgenes iguales y la carga con
  la forma de lo que va a salir. Capturas nuevas: `cargando-*`, `sin-cargar-*`, `sin-conexion-*` y `16-titular-sin-nadie-*`.

**Resultados (29 dic 2026):** `make test` en verde; `make bruno` dos veces seguidas en verde y 164 de 164 operaciones con petición;
app, 746 pruebas en Chromium con datos de mentira y 49 contra el backend real; web del kraal, 166 y 12. Sin probar en Safari ni en
móviles: en local los enlaces llevan `localhost`, que solo abre en el mismo ordenador.

## Dentro de la app, parte 4 (29 dic 2026)

Pantallas 32 a 34, con datos del backend. Lo decidido está en [decisiones-abiertas.md](decisiones-abiertas.md), de S340 a S364.

**Dónde está cada cosa**

- `app/(inside)/renovar`: la renovación, una carpeta por paso.
- `app/(inside)/avisos`: la lista, el aviso, el anuncio (`tablon`), `activar` y `como-te-avisamos`.
- `app/(inside)/abrir`: a dónde lleva una notificación.
- `lib/{renewal,notices,notifications}`: un cliente y la lógica de cada módulo. `lib/notifications/phone.ts` es lo que sabe este móvil.
- `public/sw.js`: recibe la notificación y la abre. Su versión pasa a `shell-v2`.
- En `/simulador`, «Familia» tiene situaciones nuevas: las que empiezan por «Renovación», «Avisos» y «Móvil».

**Cómo se comporta**

- **Renovar a dos hijos sin cambios son 19 toques**, contados contra el backend real, con sus dos fichas de salud y sus dos textos.
- Al volver a una renovación se sigue donde diga el servidor. De la salud solo se dice «Revisada».
- El texto de un aviso se pinta como texto, no se guarda y no va en la dirección ni en el título.
- Activar las notificaciones se ofrece tras el primer envío. El navegador solo pregunta al tocar «Activar en este móvil».
- La barra inferior tiene tres destinos, y Avisos lleva el número de los que no se han leído.
- Enviar un cambio para varios hijos dice ahora cuál llegó y cuál no, también si se rechaza (S306).

**En qué se aparta del diseño**

- En 34 con permiso, la cabecera dice «Avisos» si se llega desde Avisos, y «Ya está enviado» solo tras un envío.
- En 32, los titulares salen un 4 % más anchos, como en las partes 1 a 3.
- Los estados sin dibujar y la barra con la letra al 200 % quedan aprobados (S347, S361 a S363), igual que la pregunta en un iPhone
  recién instalado (S356).

**Falta en el contrato o en el backend**

- Renovación: el pendiente del inicio no dice el nombre de la ronda, si está empezada ni si solo falta la firma de otra persona. Tampoco
  quién puede revisar la salud o los datos de cada uno. Los documentos se piden aparte.
- Avisos: la zona horaria del grupo en los de sección, y quién publica un anuncio.
- Notificaciones: la de un documento o una firma no dice de quién es. No hay forma de ver tus otros móviles ni de quitarlos.

**Sin comprobar**

- **Ninguna notificación ha pasado por Google ni por Apple.** Se ha probado el *service worker* con una simulada por el propio Chromium.
- Safari, un iPhone con la app instalada, lectores de pantalla y móviles reales. Tampoco abrir el archivo de calendario en un móvil.
- Contra el backend real no se ha probado el fin del plazo de una renovación, solo con datos inventados (S346).

**Resultados (29 dic 2026, Chromium):** 973 pruebas con datos de mentira y 57 contra el backend real, 8 de ellas nuevas, todas en verde.
La web del kraal, 279 y 21. Además, 362 pruebas de funciones sueltas entre las dos webs y lo común. Han cambiado 110 capturas de referencia
que ya existían: 109 por la barra de tres y la fila «Cómo te avisamos», y una, `24-retirar-letra-200`, por S348.

## Dentro de la app, parte 5 (30 dic 2026)

Pantallas 35 a 38, con datos del backend. Lo decidido está en [decisiones-abiertas.md](decisiones-abiertas.md): S418, S419, S423 y S424.

**Dónde está cada cosa**

- `app/(inside)/calendario`: la lista, el mes (`mes`), el enlace (`enlace`) y la actividad (`[id]`), con `inscribir`, `firmar` y `cancelar`.
- `app/(inside)/inicio/Next.tsx`: «Lo próximo» del inicio.
- `lib/activities`: el cliente, las fechas, qué se dice de cada actividad y qué hacer con cada error.
- `components/inside/activities`: el día con sus actividades, los datos con icono y lo que sale al terminar.
- En `/simulador`, «Familia» tiene doce situaciones nuevas: las que empiezan por «Actividades».

**Cómo se comporta**

- **Nadie sale marcado al inscribir.** Dos hijos con el mismo texto son una firma y una petición, y entran los dos o ninguno.
- Si se pierde la respuesta, volver a pulsar envía lo mismo y nadie queda inscrito dos veces.
- Si algo cambia mientras se lee, no se firma: se enseña otra vez desde arriba y hay que volver a marcar.
- Si queda sitio para menos, la familia elige quién va y quién espera. Si no queda ninguno, ofrece la lista de espera.
- Una notificación abre la actividad; un pendiente del inicio, la pantalla donde se responde.
- El enlace del calendario se enseña una vez, solo en memoria. El navegador no guarda nada de las actividades.
- Los números de los titulares pierden el ancho fijo, como en el diseño aprobado. Afecta a toda la app.

**Falta en el contrato o en el backend:** lo que ya decía el diseño. Qué ha cambiado cuando se pide firmar otra vez, la copia de la
autorización firmada, cuándo se canceló una actividad y el puesto en la lista de espera.

**Sin comprobar:** Safari, lectores de pantalla y móviles reales; abrir el enlace en Google, Apple y Outlook; y que una persona inscriba
a dos hijos en menos de un minuto. El pago llega con el paquete 13.

**Resultados (30 dic 2026, Chromium):** 1115 pruebas con datos de mentira, 142 de ellas nuevas (114 son capturas), y 61 contra el
backend real, 4 nuevas. Además, 187 pruebas de funciones sueltas en la app y 48 en lo común. La pasada contra el backend destapó que
las actividades canceladas llenaban «Lo próximo»: corregido, y repetidas después las del inicio y las actividades, no la batería
entera. Ha cambiado una captura anterior, `23-elegir-grupo-letra-200`: el nombre del grupo cabe ahora en una línea.

## Dentro de la app, parte 6 (30 dic 2026)

Pantallas 39 a 42, con datos del backend. Lo decidido está en [decisiones-abiertas.md](decisiones-abiertas.md): S428 a S442.

**Dónde está cada cosa**

- `app/(inside)/pagos`: la lista, un pago (`[id]`), añadir el justificante y enviado. `app/(inside)/inicio/PaymentsIn.tsx`: «Pagos» en el inicio.
- `lib/payments`: el cliente, qué se dice de cada pago y qué hacer con cada error. `components/inside/payments`: sus piezas.
- En `/simulador`, «Familia» tiene las situaciones nuevas que empiezan por «Pagos».

**Cómo se comporta**

- Los datos de la cuenta solo se piden al abrir un pago por pagar. Si ha cambiado, se avisa antes de enseñarlos (S431).
- El justificante no se guarda en el móvil: si se sale antes de enviarlo, hay que elegirlo otra vez.
- Si se pierde la respuesta, volver a pulsar envía lo mismo y no crea otro justificante.
- Desde una actividad con precio se va directamente a su pago.

**Falta en el contrato:** que un pago se ha devuelto (S440).

**Sin comprobar:** Safari, lectores de pantalla y móviles reales; y elegir una foto o un PDF desde un móvil de verdad.

**Resultados (30 dic 2026, Chromium):** 1210 pruebas con datos de mentira, 95 de ellas nuevas (75 son capturas), pasadas en dos tandas; 203 de funciones
sueltas en la app y 49 en lo común; y 2 nuevas contra el backend real: un pago desde el inicio hasta su recibo, con un justificante
devuelto por el camino, y una actividad con precio. De la batería real entera (63) falló una de
actividades, porque el inicio enseña ahora también su pago: corregida la prueba y repetidas las de actividades.

## Dentro de la app, parte 7 (31 dic 2026)

43 a 48, del paquete 14, con el diseño de la [tanda 6](diseno/app/propuestas/README.md#tanda-6-43-a-48-tus-datos-y-privacidad).

- En `app/(inside)/familia/privacidad`, `components/inside/privacy` y `lib/privacy`. Los datos de mentira, en 13 familias `privacidad*` de `/simulador`.
- **La política de privacidad se lee también sin cuenta**, en `/privacidad`.
- **Eliminar la cuenta pide entrar otra vez siempre**, aunque se acabe de entrar (S459). Al terminar se borran los borradores del móvil.
- **La copia se descarga y no se guarda** en la app ni en el navegador.
- Los plazos y los textos legales son muestras marcadas «BORRADOR» (D6).

**Sin comprobar:** Safari, lectores de pantalla y móviles reales, y abrir la copia descargada desde un móvil de verdad.

**Resultados (31 dic 2026, Chromium):** 215 pruebas de funciones sueltas, 12 nuevas. Las 1313 con datos de mentira, enteras: fallaron 62, casi todas por
capturas nuevas o cambiadas por la fila de «Familia», y una porque no esperaba a que llegara la fecha de pago; corregidas y repetidas. Las 67 contra el
backend real: falló la de eliminar la cuenta, porque la prueba escribía el correo cuando el proveedor solo pide la contraseña; corregida y repetida.

## Dentro de la app, parte 8 (31 dic 2026)

Del paquete 15, partes 1 y 2, con el diseño de la [tanda 7](diseno/app/propuestas/README.md). Lo decidido por mi cuenta, en S485 a S488.

- **Plazos:** en `lib/payments/describe.ts`, qué sale en la lista y qué se puede pagar. Se elige este plazo o todo lo que queda, y viene elegido
  el plazo. Lo que va en una transferencia es una sola cosa después, con su importe entero y un solo recibo.
- **Actividades:** dicen su precio y sus plazos (hasta tres; con más, solo cuántos).
- **Pedidos:** en `app/(inside)/pagos/pedidos`, `components/inside/orders` y `lib/orders`. Se cargan aparte de los pagos: si fallan, los pagos se ven.
- **Pedir dos veces lo mismo hace un solo pedido.** Si el grupo cambia un precio o una talla mientras se elige, no se envía: se repasa y se vuelve a pulsar.
- En `/simulador`: `plazos`, `pedidos`, `pedido-hecho`, `pedido-terminado` y `pedidos-titular`.

**Sin comprobar:** Safari, lectores de pantalla y móviles reales.

**Resultados (31 dic 2026, Chromium):** 228 pruebas de funciones sueltas, 13 nuevas. Con datos de mentira, las 1379: 430 en una tanda y el resto en otra,
donde fallaron 3 capturas de «Cambiar el pedido» porque el servidor de mentira compartía un pedido de ejemplo entre sesiones; corregido, y repetidas
las de pagos y pedidos (171), todas bien. Las 69 contra el backend real, bien: 2 nuevas, los dos plazos de una actividad en una transferencia y un pedido desde que se hace hasta que se cancela.

## Pendiente o sin comprobar

- **WebKit no se ha vuelto a probar desde la fusión del 28 de diciembre**, tampoco con el acceso real: la red bloquea su
  descarga (`cdn.playwright.dev`). En Chromium, sí. Además, Safari no guarda cookies `Secure` en `http://localhost` (S207).
- El acceso real en móviles, y con la app instalada en un iPhone: al ir al proveedor y volver cambia de ventana.

- Todo lo probado en WebKit es en Linux, no en un iPhone. El teclado real del iPhone tapando el campo o la acción no se
  puede simular: está probado el cálculo, no el teclado.
- «Pegar el código» y el autocompletado del código desde el correo en un iPhone real.
- Sin conexión la bienvenida abre, pero aún no dice que no hay conexión: el aviso llega con las pantallas que lo necesitan.
- Aviso de versión nueva del *service worker* (paquete 01): sin hacer.
- La rueda con el dedo, con VoiceOver y con TalkBack en un móvil real: probada con ratón, teclado y desplazamiento
  simulado, no con gestos de verdad.
- El botón «Instalar la app» de 14 solo aparece cuando Chrome ofrece instalar; en las pruebas no lo ofrece.
- El deslizamiento entre pasos en Safari de un iPhone: probado que se pone en marcha, no cómo se ve en el móvil.
- La pantalla de arranque del iPhone (`apple-touch-startup-image`) no está: iOS muestra el fondo blanco.
