# Prompt: pantallas de entrada y solicitud de plaza

Copia lo que hay bajo la línea en Claude Code. Si la sesión se corta, abre otra con **el mismo prompt**: sigue por `docs/progreso-app.md`.

---

Construye en la app de familias las 14 pantallas de `docs/diseno/app/`: desde la bienvenida hasta la solicitud enviada. Tienen que quedar como las imágenes, y **el mosaico de la bienvenida tiene que moverse como está especificado**.

**Antes de escribir código**

1. Lee `CLAUDE.md`, `docs/diseno/app/guia-app.md`, `docs/diseno/app/animacion/animacion-bienvenida.md`, `docs/decisiones-abiertas.md` y los paquetes 01, 02 y 04.
2. Abre **las 14 imágenes** de `docs/diseno/app/pantallas/` y `animacion/fotogramas.png`. Para medidas, textos y colores exactos, lee el HTML de `fuente/`.
3. Si existe `docs/progreso-app.md`, léelo y continúa. Si no, créalo.
4. Mira qué hay ya en el repositorio y respétalo. Si no existe `movil/`, créalo como dice `CLAUDE.md`. No toques `backend/` ni `web/`.
5. Comprueba que puedes compilar Android. Si falta el SDK, instálalo. Si la red bloquea algo, dime el dominio exacto y para; no busques un rodeo.

**Alcance**

- `movil/compartido` (Kotlin Multiplatform): estado y reglas de cada pantalla, validaciones, borrador, textos, cálculo de sección y el cálculo puro de la animación.
- `movil/android` (Jetpack Compose): las 14 pantallas, la navegación y la animación.
- `movil/ios` (SwiftUI): solo si hay un Mac con Xcode a tu alcance. Si no lo hay, no escribas código de iOS que no puedas compilar: déjalo pendiente y dilo.
- **Datos:** detrás de interfaces. Si los contratos de `contratos/openapi/` ya tienen la operación, usa el cliente real; si no, un adaptador de mentira con datos inventados que también sepa fallar, tardar y quedarse sin conexión. En las versiones de desarrollo se elige cuál.
- **Cuenta:** crear cuenta, entrar y verificar el correo van tras la interfaz `Acceso`, solo con el adaptador de mentira. No mandes contraseñas a nuestro backend ni las guardes o registres. Cómo se conecta es la decisión D8, aún abierta.
- Fuera: todo lo marcado como «Provisional» o «sin diseñar» en la guía.

**En este orden, con un commit y un push de la rama al acabar cada punto**

1. **Base:** tokens generados desde `tokens-app.json`, fuentes empaquetadas (Bricolage Grotesque e Inter) y componentes: botón, campo, opción, casilla, interruptor, barra de pasos, botón cuadrado, panel, fila de persona y pluma. Con una galería para verlos.
2. **Bienvenida con su animación.** Para aquí.
3. Cuenta: 02 a 05.
4. Grupo: 06 y 07.
5. Solicitud: 08 a 14.

**La animación**

- Lee los valores de `animacion/teselas.json`. No la aproximes «a ojo», ni la sustituyas por una imagen, un GIF, un vídeo, Lottie o una vista web.
- Escribe primero los tests de la tabla «Comprobación» contra la función pura. Luego dibuja.
- Respeta los retardos: casi siempre se mueve una sola pieza. Si se mueven todas a la vez, está mal.
- Tocar para parar, «reducir movimiento» y segundo plano forman parte del trabajo, no son un extra.

**Cómo comprobar que se parece**

- En la nube no tendrás un móvil. Haz pruebas de captura que corran en la JVM (Roborazzi con Robolectric o Paparazzi), a 390 de ancho y densidad 2.
- De cada pantalla: genera la captura, **ábrela junto a la imagen de referencia**, escribe las diferencias que ves y corrígelas. Repite hasta que solo queden las que pide la guía.
- De la animación: congela el reloj en los doce instantes y compáralos con `fotogramas.png`.
- Captura también 360 de ancho, letra al 200 %, y los estados de error, carga, vacío y sin conexión.
- Prueba el recorrido completo, volver atrás, girar el móvil y retomar un borrador.

**Reglas**

- Textos en el catálogo `es-ES`, copiados de las pantallas. No inventes traducciones.
- Si algo no está claro, elige lo más parecido a la imagen, apúntalo en `docs/progreso-app.md` y sigue. Pregúntame solo si cambia el recorrido o los datos que se piden.
- No relajes ni borres un test para que pase. No des por hecho nada que no hayas ejecutado.
- No fusiones nada en `main`.

**Para y espera mi visto bueno** al acabar la bienvenida (punto 2) y al final. En cada parada enséñame las capturas junto a su referencia, genera un APK de desarrollo si puedes y explícame cómo instalarlo, y dime qué no has podido comprobar. El movimiento lo valido yo en un móvil.
