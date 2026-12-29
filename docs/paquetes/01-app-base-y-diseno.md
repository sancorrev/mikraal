# 01 · App base, web base y sistema de diseño

**Objetivo:** la app de familias y la web del kraal arrancan con el aspecto de mikraal, y los paquetes siguientes solo componen pantallas.

**Depende de:** 00 · **Sesiones:** 2 (family · kraal)

## Alcance

**App de familias (`web/family`, PWA)**

- Next.js y TypeScript. Cliente de la API a partir de `family.yaml`, con reintentos, tiempos de espera y conversión de `codigo` de error a texto.
- Instalable: manifiesto, iconos de `docs/diseno/app/iconos/` y pantalla de arranque. La instalación se ofrece cuando aporta algo (después de enviar una solicitud), nunca al entrar, con las instrucciones propias del iPhone.
- *Service worker*: guarda el armazón y los recursos estáticos. **Ninguna respuesta con datos personales.** Al haber versión nueva, se avisa y se recarga sin perder lo escrito.
- Borradores en `IndexedDB`, sin campos de salud; se vacían al enviar, al cerrar sesión y al cambiar de cuenta.
- Tokens generados desde `docs/diseno/app/tokens-app.json`, solo en claro. Se regeneran, no se editan a mano.
- Fuentes servidas por la propia app, sin llamar a Google.
- Componentes con el aspecto de `docs/diseno/app/guia-app.md`: botones, tarjeta, pendiente, importe, fila para copiar, chip de estado, selector de hijo, campo con error, archivo, hoja inferior, progreso por pasos, aviso, vacío y error.
- Navegación: pantallas raíz con barra inferior y flujos sin ella. El botón de volver del navegador funciona como el de la pantalla. Se enseñan solo los destinos construidos.
- Direcciones estables, que usarán las invitaciones, los QR y las notificaciones. Sin datos personales en la dirección.
- Modelo común de pantalla: cargando, contenido, vacío, error, sin conexión.
- Una galería de componentes en desarrollo.

**Común (`web/common`)**

- Formatos de importe, fecha y ronda de la guía, probados.
- Catálogo de textos y regla de caída: valenciano → catalán → castellano.

**Web del kraal**

- Next.js, TypeScript y shadcn/ui con los tokens de mikraal. Cliente de la API a partir de `kraal.yaml`.
- Marco de `docs/diseno/guia-web-kraal.md`: navegación según permisos, ruta, acción principal y versión estrecha.
- Componentes: tabla, chip, bandeja con detalle, comparador de cambios y diálogo con motivo.

## Detalles que importan

- Los colores de estado salen de `estado-*`, nunca de `violeta` directamente. El naranja no se usa en la app; en la web del kraal, solo para lo que pide atención (S389).
- El oscuro sigue al sistema en la web. La app va solo en claro: su oscuro no está diseñado.
- Nada de datos de salud en la caché ni en el almacenamiento del navegador. Las pantallas sensibles van con `Cache-Control: no-store` y se ocultan al pasar a segundo plano, hasta donde el navegador lo permite.

## Criterios de aceptación

- La galería se ve correcta (la web, en claro y oscuro), con letra al 100 % y al 200 %, en 360 y 430 px de ancho. Hay capturas de referencia.
- TalkBack y VoiceOver leen el chip como «Estado: en revisión» y el botón de copiar con su nombre.
- `1284,5` se muestra «1.284,50 €»; 2026-11-02, «lun 2 nov»; la ronda, «2026–27».
- Con el teléfono en valenciano y un texto sin traducir, aparece el catalán y, si no existe, el castellano.
- Cambiar un color en `tokens-app.json` y regenerar lo cambia en la app; en `tokens.json`, en la web del kraal.
- Con el avión activado, la app abre y explica que no hay conexión. Lo ya cargado sigue a la vista mientras no se cierre, y lo escrito no se pierde.
- Un test recorre la web con teclado y otro comprueba el contraste de los pares de tokens.

## Fuera

Pantallas con funcionalidad e icono definitivo.
