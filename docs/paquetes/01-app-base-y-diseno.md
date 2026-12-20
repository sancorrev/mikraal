# 01 · App base, web base y sistema de diseño

**Objetivo:** las dos apps y la web arrancan con el aspecto de mikraal, y los paquetes siguientes solo componen pantallas.

**Depende de:** 00 · **Sesiones:** 4 (compartido · Android · iOS · web)

## Alcance

**`movil/compartido` (Kotlin Multiplatform)**

- Cliente de la API a partir de `familia.yaml`, con reintentos, tiempos de espera y conversión de `codigo` de error a texto.
- Cabecera con la versión de la app. Ante «versión no admitida», pantalla de actualización obligatoria.
- Base de datos local (SQLite) para caché de lectura y borradores, que se vacía al cerrar sesión y al cambiar de cuenta.
- Formatos de importe, fecha y ronda de la guía, probados.
- Catálogo de textos y regla de caída: valenciano → catalán → castellano.
- Modelo común de pantalla: cargando, contenido, vacío, error, sin conexión.

**Android (Compose) e iOS (SwiftUI)**

- Tokens generados desde `docs/diseno/app/tokens-app.json`, solo en claro. Se regeneran, no se editan a mano.
- Fuentes empaquetadas y tipografía que sigue el tamaño del sistema.
- Componentes con el aspecto de `docs/diseno/app/guia-app.md`: botones, tarjeta, pendiente, importe, fila para copiar, chip de estado, selector de hijo, campo con error, archivo, hoja inferior, progreso por pasos, aviso, vacío y error.
- Navegación: pantallas raíz con barra inferior y flujos sin ella. Se enseñan solo los destinos construidos.
- Enlaces profundos, que usarán las invitaciones y las notificaciones.
- Una galería de componentes en las versiones de desarrollo.

**Web del kraal**

- Next.js, TypeScript y shadcn/ui con los tokens de mikraal. Cliente de la API a partir de `kraal.yaml`.
- Marco de `docs/diseno/guia-web-kraal.md`: navegación según permisos, ruta, acción principal y versión estrecha.
- Componentes: tabla, chip, bandeja con detalle, comparador de cambios y diálogo con motivo.

## Detalles que importan

- Los colores de estado salen de `estado-*`, nunca de `violeta` directamente. El naranja no se usa.
- El oscuro sigue al sistema en la web. La app va solo en claro: su oscuro no está diseñado.
- Nada de datos de salud en la caché ni en las capturas del selector de apps: las pantallas sensibles se ocultan al pasar a segundo plano.

## Criterios de aceptación

- La galería se ve correcta (la web, en claro y oscuro), con letra al 100 % y al 200 %, en 360 y 430 px de ancho. Hay capturas de referencia.
- TalkBack y VoiceOver leen el chip como «Estado: en revisión» y el botón de copiar con su nombre.
- `1284,5` se muestra «1.284,50 €»; 2026-11-02, «lun 2 nov»; la ronda, «2026–27».
- Con el teléfono en valenciano y un texto sin traducir, aparece el catalán y, si no existe, el castellano.
- Cambiar un color en `tokens-app.json` y regenerar lo cambia en Android e iOS; en `tokens.json`, en la web.
- Con el avión activado, una pantalla ya visitada muestra la última copia y lo indica.
- Un test recorre la web con teclado y otro comprueba el contraste de los pares de tokens.

## Fuera

Pantallas con funcionalidad, icono definitivo y fichas de las tiendas.
