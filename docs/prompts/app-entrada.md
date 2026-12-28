# Prompt: pantallas de entrada y solicitud de plaza (PWA)

Copia lo que hay bajo la línea en Claude Code. Si la sesión se corta, abre otra con **el mismo prompt**: sigue por `docs/progreso-app.md`. En Claude Code web, fusiona antes el *pull request* de la sesión anterior o elige su rama al empezar.

---

Construye la app de familias de mikraal como **PWA** y, en ella, las 14 pantallas de `docs/diseno/app/`: desde la bienvenida hasta la solicitud enviada. Tienen que quedar como las imágenes, y **el mosaico de la bienvenida tiene que moverse como está especificado**.

**Antes de escribir código**

1. Lee `CLAUDE.md`, `docs/diseno/app/guia-app.md`, `docs/diseno/app/animacion/animacion-bienvenida.md`, `docs/decisiones-abiertas.md` y los paquetes 01, 02 y 04.
2. Abre **las 14 imágenes** de `docs/diseno/app/pantallas/` y `animacion/fotogramas.png`. Para medidas, textos y colores exactos, lee el HTML de `fuente/`.
3. Si existe `docs/progreso-app.md`, léelo y continúa. Si no, créalo.
4. Mira qué hay ya en el repositorio y respétalo. No toques `backend/`. Si encuentras código de apps nativas o una web en otra carpeta, no lo borres ni lo muevas: dímelo.
5. Comprueba que puedes abrir un navegador con Playwright, en Chromium y en WebKit. Si la red bloquea la descarga, dime el dominio exacto y para; no busques un rodeo.

**Alcance**

- `web/family`: Next.js, TypeScript en modo estricto y pnpm. Lo compartido de verdad, en `web/common`. No construyas `web/kraal`.
- **Estilos** propios con los tokens de `tokens-app.json`. Sin librería de componentes visuales: el diseño es nuestro. Para el comportamiento accesible puedes usar primitivas sin estilo.
- **Instalable:** manifiesto, iconos de `docs/diseno/app/iconos/` (los dos normales, el de máscara y el de Apple), `theme-color` y *service worker* que solo guarda el armazón. Nunca respuestas con datos personales.
- **Móvil de verdad:** márgenes seguros, `dvh`, teclado que no tapa el campo ni la acción, botón de volver del navegador, gesto de volver del iPhone y zoom sin bloquear.
- **Datos:** detrás de interfaces. Si los contratos de `contracts/openapi/` ya tienen la operación, usa el cliente real; si no, un adaptador de mentira con datos inventados que también sepa fallar, tardar y quedarse sin conexión. Se elige por configuración, y en producción el de mentira no puede activarse.
- **Cuenta:** crear cuenta, entrar y verificar el correo van tras la interfaz `Acceso`, solo con el adaptador de mentira. No mandes contraseñas a nuestro backend ni las guardes o registres. Cómo se conecta lo cerró D8 el 28 de diciembre de 2026: esas páginas serán del proveedor de identidad, con este diseño.
- **Borrador** en `IndexedDB`; se borra al enviar y al cerrar sesión. Nada personal en `localStorage` ni en la dirección.
- Fuera: todo lo marcado como «Provisional» o «sin diseñar» en la guía, las notificaciones y la analítica. Ningún recurso de terceros en tiempo de ejecución: ni fuentes, ni scripts.

**En este orden, con un commit y un push de la rama al acabar cada punto**

1. **Base:** proyecto, tokens, fuentes servidas por la app (Bricolage Grotesque e Inter) y componentes: botón, campo, opción, casilla, interruptor, barra de pasos, botón cuadrado, panel, fila de persona y pluma. Con una página `/galeria` solo en desarrollo.
2. **Bienvenida con su animación, e instalable.** Para aquí.
3. Cuenta: 02 a 05.
4. Grupo: 06 y 07.
5. Solicitud: 08 a 14.

**La animación**

- `animacion/bienvenida.html` es la referencia que funciona: ábrela y parte de ella. Los valores salen de `animacion/teselas.json`. No la aproximes «a ojo», ni la sustituyas por una imagen, un GIF, un vídeo o Lottie.
- Escribe primero las pruebas de la tabla «Comprobación». En el navegador, congela el reloj con `document.getAnimations()` y `currentTime`, y lee el giro y la escala de cada baldosa.
- Respeta los retardos: casi siempre se mueve una sola pieza. Si se mueven todas a la vez, está mal.
- Tocar para parar, «reducir movimiento» y pestaña oculta forman parte del trabajo, no son un extra.

**Cómo comprobar que se parece**

- Capturas con Playwright a 390 × 844 y densidad 2, en Chromium y en WebKit.
- De cada pantalla: haz la captura, **ábrela junto a la imagen de referencia**, escribe las diferencias que ves y corrígelas. Repite hasta que solo queden las que pide la guía. Después, guárdala como referencia de regresión.
- De la animación: los doce instantes, junto a `fotogramas.png`.
- Captura también 360 y 430 de ancho, escritorio, letra al 200 %, y los estados de error, carga, vacío y sin conexión.
- Accesibilidad con axe en cada pantalla, y el recorrido completo solo con teclado.
- Prueba el recorrido entero, volver atrás, recargar a mitad, retomar un borrador y pulsar «Enviar» dos veces.
- WebKit en Linux se parece a Safari, pero no es un iPhone. Escríbeme una lista corta de lo que tengo que mirar yo en uno real.

**Reglas**

- Textos en el catálogo `es-ES`, copiados de las pantallas. No inventes traducciones.
- Si algo no está claro, elige lo más parecido a la imagen, apúntalo en `docs/progreso-app.md` y sigue. Pregúntame solo si cambia el recorrido o los datos que se piden.
- No relajes ni borres una prueba para que pase. No des por hecho nada que no hayas ejecutado.
- No publiques nada en internet ni fusiones en `main`.

**Para y espera mi visto bueno** al acabar la bienvenida (punto 2) y al final. En cada parada enséñame las capturas junto a su referencia, dime cómo abrirla en mi móvil paso a paso y qué no has podido comprobar. El movimiento lo valido yo en un móvil.
