# Progreso de la app de familias (PWA)

Lo lleva quien ejecuta [docs/prompts/app-entrada.md](prompts/app-entrada.md). Si la sesión se corta, se sigue desde aquí.

| # | Punto | Estado |
|---|---|---|
| 1 | Base: proyecto, tokens, fuentes y componentes, con `/galeria` | Hecho |
| 2 | Bienvenida con su animación, e instalable | Hecho, **esperando el visto bueno** |
| 3 | Cuenta: 02 a 05 | Sin empezar |
| 4 | Grupo: 06 y 07 | Sin empezar |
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

`pnpm generate` (lo lanzan los demás) crea desde `docs/diseno` los tokens, los datos y los `@keyframes` del mosaico, y copia
logotipo, pluma e iconos. Lo generado no se sube: se cambia el JSON o el SVG y se regenera.

## Dónde está cada cosa

- `web/common`: generador, tokens, catálogo `es-ES` con la caída valenciano → catalán → castellano, y la función pura
  `tileState(tesela, segundo)`, que solo usan las pruebas.
- `web/family`: la app. `components/Mosaic.tsx` pinta el mosaico en el servidor con el marcado de `bienvenida.html`;
  `components/MosaicButton.tsx` solo para, reanuda y recuerda dónde iba.
- `web/family/e2e`: pruebas y capturas de referencia (`__screenshots__/chromium` y `/webkit`).

## Decisiones tomadas por mi cuenta (revisables)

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
- Pantallas provisionales para «Crear cuenta» y «Ya tengo cuenta» hasta el punto 3.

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

## Pendiente o sin comprobar

- Todo lo probado en WebKit es en Linux, no en un iPhone.
- Sin conexión la bienvenida abre, pero aún no dice que no hay conexión: el aviso llega con las pantallas que lo necesitan.
- Aviso de versión nueva del *service worker* (paquete 01): sin hacer.
- Ofrecer la instalación (tras enviar una solicitud): llega con la pantalla 14.
- La pantalla de arranque del iPhone (`apple-touch-startup-image`) no está: iOS muestra el fondo blanco.
