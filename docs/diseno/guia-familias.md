# Guía anterior de la app de familias

> **El aspecto de esta guía ya no vale.** Colores, bordes, radios, tipografía, textos negros sobre violeta, teselas y movimiento los fija ahora [app/guia-app.md](app/guia-app.md). De aquí solo siguen vigentes los criterios de contenido: estados, textos, formatos y accesibilidad. Las pantallas de dentro (inicio, documentos, pagos) aún no tienen diseño nuevo: no las construyas con este aspecto sin preguntar.

Fuente: sistema de diseño «mikraal» y pantallas «Fase 0 · Estilo panel» (8 nov 2026). Valores exactos en [tokens.css](tokens.css) y [tokens.json](tokens.json).

**Logo:** el penacho del kraal (tres plumas en tres tonos), en [logos/](logos/README.md). Las imágenes de referencia llevan uno anterior: no lo copies de ahí.

**Diseñado:** [inicio](pantallas/familias-inicio.png) y [pago](pantallas/familias-pago.png). Son la referencia de aspecto. **El resto de pantallas de familias no está diseñado**: cada paquete describe su contenido y se construye con estos componentes, sin inventar estilos nuevos. Para la contraparte del kraal en web: [censo](pantallas/kraal-censo.png) y [ficha de educando](pantallas/kraal-ficha-educando.png).

Las imágenes son una referencia visual, no una especificación: los nombres, las secciones y las patrullas son ejemplos. Si contradicen un paquete, manda el paquete.

## Carácter

Seria y fiable (hay datos de menores y dinero), pero cercana. Plana: negro y blanco hacen casi todo, el violeta lleva la marca y también los avisos. El naranja no se usa en la interfaz de la app; en la web del kraal, solo para lo que pide atención (S389). Sin degradados, emojis, ilustración infantil ni motivos de naturaleza. Las teselas de marca no se usan dentro de la app.

## Estructura de pantalla

- Fondo `surface-muted` y tarjetas `surface-raised` con borde `border`, sin sombra.
- Margen lateral `space-4`. Una columna. Separación dentro de un grupo `space-2`; entre grupos, `space-5`.
- **Pantallas raíz:** símbolo de mikraal y nombre del grupo arriba, campana a la derecha, un solo `h1`, barra inferior de cinco destinos: Inicio, Calendario, Pagos, Avisos, Familia.
- **Pantallas de flujo:** botón de volver circular de 44 px, título corto, «Paso 2 de 3», barra de progreso por tramos con su etiqueta y la acción principal fija al pie. Sin barra inferior.
- La acción principal es una por pantalla. Debajo de la barra fija se reserva su altura para que no tape contenido.
- Todo lo pulsable mide al menos 44 px. Botones y campos, `control-lg` (48 px).

## Componentes

| Componente | Cómo es |
|---|---|
| Botón principal | Fondo `violeta`, texto `on-violeta` (negro), `radius-md`. Nunca texto blanco sobre violeta por debajo de 24 px |
| Botón secundario | Fondo `surface-raised` con borde `border-control` |
| Botón fuerte | Fondo `negro`, texto `blanco` |
| Enlace | Texto `ink` subrayado. El violeta no se usa como texto pequeño |
| Tarjeta | `surface-raised`, borde `border`, `radius-lg`, `space-4` de relleno |
| Tarjeta de pendiente | Icono en baldosa de 40 px, título `body-strong`, detalle `small` en `ink-muted` y botón principal a todo el ancho. Solo la primera lleva botón; las demás son filas con flecha |
| Tarjeta de importe | Fondo `negro`, rótulo `overline`, cifra `display` tabular, plazo en `small` |
| Fila para copiar | Etiqueta `caption`, valor `body-strong` y botón de copiar con nombre accesible («Copiar IBAN»). Al copiar se confirma con texto |
| Chip de estado | Punto más palabra, `radius-sm`, texto `caption` |
| Selector de hijo | Píldora de 44 px con iniciales y «Lucía · Tropa». Seleccionado: negro con iniciales sobre violeta. Con más de dos hijos, desplaza en horizontal |
| Campo | Etiqueta siempre visible encima, borde `border-control`, ayuda en `small` debajo |
| Archivo | Baldosa con icono, nombre, tamaño y estado («listo para enviar»), y botón de quitar |
| Hoja inferior | `radius-xl` arriba, `shadow-modal`, velo `overlay` |
| Fecha destacada | Bloque negro de 56 × 60 con día de la semana y número |

## Estados

Siempre con palabra. No hay verde ni rojo.

| Tipo | Ejemplos | Token |
|---|---|---|
| Hecho | Al día, firmado, admitida, pagado | `estado-hecho-*` |
| Pide acción de la familia | Falta, caducado, rechazado, sin firmar | `estado-aviso-*` |
| En manos del grupo o futuro | En revisión, en lista de espera, próximo, borrador | `estado-neutro-*` |
| Deshabilitado | Acción no disponible | `surface-muted` + `ink-disabled`, con el motivo a la vista |

Distinguir **«te toca a ti»** de **«lo está mirando el grupo»** es lo más importante de toda la app: nunca uses el estado de aviso para algo que la familia no puede resolver.

## Tipografía

Bricolage Grotesque para titulares y cifras grandes (nunca por debajo de 19 px). Inter para lo demás. Un solo `h1` por pantalla. Importes y fechas en columna, con cifras tabulares. Ambas admiten el tamaño de letra del sistema: usa `sp` y Dynamic Type, no píxeles fijos.

## Iconos

Lucide, trazo 1,75, sin relleno, 16/20/24. Siempre con palabra, salvo volver, cerrar y copiar, que llevan nombre accesible. Equivalencias: Inicio `house`, Calendario `calendar`, Pagos `wallet`, Avisos `megaphone`, Familia `users`, campana `bell`, firmar `pen-line`, campamento `tent`, documento `file`, subir `upload`.

## Textos

- Tú, frases cortas, verbo más objeto: «Enviar inscripción», «Firmar autorización». Nunca «Aceptar» ni «OK».
- Los errores dicen qué ha pasado y qué hacer: «No hemos podido subir la foto. Comprueba la conexión y vuelve a intentarlo».
- Estados vacíos: una frase y una acción.
- Para la familia se dice «tus hijos» y el nombre propio; «educando» queda para el kraal.
- A quien se gestiona a sí mismo se le habla de «tú» y «tu ficha», nunca de «tus hijos».
- Se elige una redacción que no dependa del género cuando no se conoce.
- Formatos: `1.284,50 €`, «lun 2 nov» en listas, «2 de noviembre de 2026» en documentos, 24 h, ronda «2026–27».
- Deja sitio para textos un 30 % más largos (euskera, catalán).

## Accesibilidad

- Texto 4,5:1; bordes de control, iconos con significado y foco, 3:1.
- Foco visible: anillo `focus` de 2 px con 2 px de separación.
- Un error se anuncia al lector de pantalla, lleva el foco al primer campo con problema y no depende del color: icono, texto en `ink` y borde de 2 px en `ink`. No se usa violeta en el borde, porque ya es el color del foco.
- Ninguna acción depende solo de un gesto (mantener pulsado, deslizar) ni de un límite de tiempo.
- El correo, el teléfono y el nombre declaran su tipo para el autocompletado.

## Movimiento

120 ms para cambios de estado, 200 ms para lo que aparece, 280 ms como máximo entre pantallas. Sin rebotes. Con «reducir movimiento», un fundido breve o nada.
